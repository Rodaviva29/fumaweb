import 'server-only';

import fs from 'node:fs/promises';
import path from 'node:path';
import { ASSET_DIR, resolveAsset } from '../assets';
import { readSiteConfig, writeSiteConfig } from '../site-config';
import { invalidateContent } from '../source';
import { ZipError, unzip, zip, type ZipEntry } from '../zip';
import { CONTENT_DIR, resolveContentPath } from './content';
import { ContentError } from './errors';

/**
 * The whole site as one file, and that file read back in.
 *
 * An export is a zip of the three things that make a site what it is and
 * that live outside the code: the pages, the uploaded pictures, and the
 * settings. Laid out the way they are on disk, so the archive is readable
 * without this program:
 *
 *     content/docs/...       pages and `meta.json` files
 *     docs-assets/...        uploads
 *     docs.config.json       settings
 *     fumaweb-export.json    what wrote it, and when
 *
 * Importing is the same thing in reverse, which makes it both a backup to
 * restore and the way to move a wiki from one deployment to another.
 */

const CONTENT_PREFIX = 'content/docs/';
const ASSET_PREFIX = 'docs-assets/';
const CONFIG_NAME = 'docs.config.json';
const MANIFEST_NAME = 'fumaweb-export.json';

/** What an upload may be: a site's pictures add up, so this is generous. */
export const MAX_IMPORT_BYTES = 250 * 1024 * 1024;

const LIMITS = { maxEntries: 20_000, maxBytes: 1024 * 1024 * 1024 };

/** Pages, and the JSON beside them (`meta.json`, `meta.pt-br.json`). */
const CONTENT_FILE = /\.(?:mdx?|json)$/i;

async function walk(root: string, prefix: string): Promise<ZipEntry[]> {
  const entries: ZipEntry[] = [];

  let dirents;
  try {
    dirents = await fs.readdir(root, { withFileTypes: true });
  } catch {
    // nothing there yet: a site with no uploads has no assets directory
    return entries;
  }

  for (const dirent of dirents.sort((a, b) => a.name.localeCompare(b.name))) {
    const absolute = path.join(root, dirent.name);

    if (dirent.isDirectory()) {
      entries.push(...(await walk(absolute, `${prefix}${dirent.name}/`)));
    } else if (dirent.isFile()) {
      entries.push({ name: `${prefix}${dirent.name}`, data: await fs.readFile(absolute) });
    }
  }

  return entries;
}

export async function exportSite(): Promise<Buffer> {
  const pages = (await walk(CONTENT_DIR, CONTENT_PREFIX)).filter((entry) =>
    CONTENT_FILE.test(entry.name),
  );
  const assets = (await walk(ASSET_DIR, ASSET_PREFIX)).filter(
    (entry) => resolveAsset(entry.name.slice(ASSET_PREFIX.length).split('/')) !== null,
  );

  const manifest = {
    format: 1,
    exportedAt: new Date().toISOString(),
    pages: pages.length,
    assets: assets.length,
  };

  return zip([
    { name: MANIFEST_NAME, data: Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8') },
    {
      name: CONFIG_NAME,
      data: Buffer.from(`${JSON.stringify(readSiteConfig(), null, 2)}\n`, 'utf8'),
    },
    ...pages,
    ...assets,
  ]);
}

export interface BackupImportOptions {
  /** Replace a page or picture that is already here. Off: it is left alone. */
  overwrite: boolean;
  /** Also take the settings from the archive. */
  settings: boolean;
}

export interface BackupImportResult {
  /** Pages and `meta.json` files written. */
  pages: number;
  /** Pictures written. */
  assets: number;
  /** Already here, and left as they were. */
  skipped: number;
  /** In the archive but not something a site is made of. */
  ignored: number;
  /** Whether the settings were replaced. */
  settings: boolean;
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

export async function importSite(
  archive: Buffer,
  options: BackupImportOptions,
): Promise<BackupImportResult> {
  let entries: ZipEntry[];
  try {
    entries = unzip(archive, LIMITS);
  } catch (error) {
    if (error instanceof ZipError) throw new ContentError(error.message, 400);
    throw error;
  }

  // Every destination is worked out before anything is written, so an
  // archive that is not one of ours is refused whole rather than half-applied.
  const writes: { file: string; data: Buffer; kind: 'page' | 'asset' }[] = [];
  let config: unknown;
  let ignored = 0;

  for (const entry of entries) {
    if (entry.name === MANIFEST_NAME) continue;

    if (entry.name === CONFIG_NAME) {
      try {
        config = JSON.parse(entry.data.toString('utf8'));
      } catch {
        throw new ContentError('The settings file in the archive is not valid JSON.', 400);
      }
      continue;
    }

    if (entry.name.startsWith(CONTENT_PREFIX) && CONTENT_FILE.test(entry.name)) {
      let file: string;
      try {
        // the same check every other write to the content directory goes through
        file = resolveContentPath(entry.name.slice(CONTENT_PREFIX.length));
      } catch {
        ignored++;
        continue;
      }
      writes.push({ file, data: entry.data, kind: 'page' });
      continue;
    }

    if (entry.name.startsWith(ASSET_PREFIX)) {
      const file = resolveAsset(entry.name.slice(ASSET_PREFIX.length).split('/'));
      if (file) {
        writes.push({ file, data: entry.data, kind: 'asset' });
        continue;
      }
    }

    ignored++;
  }

  if (writes.length === 0 && config === undefined) {
    throw new ContentError('This archive is not an export of a site: it has no pages in it.', 400);
  }

  const result: BackupImportResult = { pages: 0, assets: 0, skipped: 0, ignored, settings: false };

  for (const write of writes) {
    if (!options.overwrite && (await exists(write.file))) {
      result.skipped++;
      continue;
    }

    await fs.mkdir(path.dirname(write.file), { recursive: true });
    await fs.writeFile(write.file, write.data);

    if (write.kind === 'page') result.pages++;
    else result.assets++;
  }

  if (options.settings && config !== undefined) {
    // normalised on the way in, like a save from the settings panel
    writeSiteConfig(config);
    result.settings = true;
  }

  await invalidateContent();

  return result;
}
