import 'server-only';

import fs from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR } from '@/lib/auth/options';
import { ContentError } from './errors';

/**
 * Version history for pages.
 *
 * Every write snapshots the file *as it was* before being overwritten, so the
 * history is always "what you can go back to" rather than "what you have".
 * The current file is never duplicated into it, which keeps restore simple:
 * restoring writes a version back, and that write snapshots the current one
 * on the way past, so nothing is ever lost by going back.
 *
 * Snapshots live outside `content/docs`, under `.data/history/<page path>/`,
 * because they are not documentation: inside the content directory they would
 * be picked up by the source, the search index and the round-trip test.
 */

export const HISTORY_DIR = path.join(DATA_DIR, 'history');

/** How many versions to keep per page before the oldest are dropped. */
export const KEEP_VERSIONS = 50;

export interface Version {
  /** Milliseconds since the epoch, and the file name. */
  id: string;
  savedAt: number;
  bytes: number;
  /** What produced it: the edit that replaced this content. */
  reason: VersionReason;
}

export type VersionReason = 'save' | 'restore' | 'delete';

const REASONS: VersionReason[] = ['save', 'restore', 'delete'];

/**
 * `guides/intro.mdx` -> `<data>/history/guides/intro.mdx/`.
 *
 * The page path becomes a directory, so the history mirrors the content tree
 * and a folder of pages keeps its versions together.
 */
function versionsDir(relative: string): string {
  const segments = relative.split('/').filter((part) => part && part !== '.' && part !== '..');
  if (segments.length === 0) throw new ContentError('Not a page.', 400);

  return path.join(HISTORY_DIR, ...segments);
}

function parseName(name: string): Version | null {
  const match = /^(\d+)\.([a-z]+)\.mdx$/.exec(name);
  if (!match) return null;

  const savedAt = Number(match[1]);
  const reason = match[2] as VersionReason;
  if (!Number.isFinite(savedAt) || !REASONS.includes(reason)) return null;

  return { id: name, savedAt, bytes: 0, reason };
}

/**
 * Record `content` as the previous state of `relative`.
 *
 * Does nothing when the content is unchanged from the newest version: the
 * editor autosaves on a timer, and an unchanged save should not push fifty
 * identical entries and bury the version someone actually wants.
 */
export async function snapshot(
  relative: string,
  content: string,
  reason: VersionReason,
): Promise<void> {
  const dir = versionsDir(relative);
  const existing = await list(relative);
  const newest = existing[0];

  if (newest) {
    const previous = await read(relative, newest.id).catch(() => null);
    if (previous === content) return;
  }

  await fs.mkdir(dir, { recursive: true });
  // a second resolution would collide on a fast restore-then-save
  let stamp = Date.now();
  while (existing.some((version) => version.savedAt === stamp)) stamp += 1;

  await fs.writeFile(path.join(dir, `${stamp}.${reason}.mdx`), content, 'utf8');
  await prune(relative);
}

/** Newest first. */
export async function list(relative: string): Promise<Version[]> {
  const dir = versionsDir(relative);

  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => null);
  if (!entries) return [];

  const versions: Version[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const parsed = parseName(entry.name);
    if (!parsed) continue;

    const stats = await fs.stat(path.join(dir, entry.name)).catch(() => null);
    versions.push({ ...parsed, bytes: stats?.size ?? 0 });
  }

  return versions.sort((a, b) => b.savedAt - a.savedAt);
}

export async function read(relative: string, id: string): Promise<string> {
  if (!parseName(id)) throw new ContentError('Not a version.', 400);

  try {
    return await fs.readFile(path.join(versionsDir(relative), id), 'utf8');
  } catch {
    throw new ContentError('That version is no longer kept.', 404);
  }
}

async function prune(relative: string): Promise<void> {
  const versions = await list(relative);
  for (const version of versions.slice(KEEP_VERSIONS)) {
    await fs.rm(path.join(versionsDir(relative), version.id), { force: true });
  }
}

/** Follow a rename, so a page does not lose its past by being moved. */
export async function moveHistory(from: string, to: string): Promise<void> {
  const source = versionsDir(from);
  const target = versionsDir(to);

  if (!(await fs.stat(source).catch(() => null))) return;

  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.rename(source, target).catch(async () => {
    // across devices, or the target already has versions: merge instead
    const entries = await fs.readdir(source).catch(() => []);
    await fs.mkdir(target, { recursive: true });
    for (const entry of entries) {
      await fs.rename(path.join(source, entry), path.join(target, entry)).catch(() => {});
    }
    await fs.rm(source, { recursive: true, force: true });
  });
}
