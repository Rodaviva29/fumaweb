import 'server-only';

import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { CONFIG_FILE, readSiteConfig } from '../site-config';
import { invalidateContent } from '../source';
import { ASSET_DIRNAME, CONTENT_DIR, PUBLIC_DIR } from './content';
import { ContentError } from './errors';

/**
 * Publishing to GitHub: the repository is where the site lives, and the
 * editor's copy on this server is a working copy of it.
 *
 * Saving still writes here, so the editor and its preview see every change
 * at once. "Publish" then sends everything that changed since the last sync
 * to the repository as one commit, and the site the readers see is built
 * from there.
 *
 * What was last synced is kept in `.data/github-sync.json`: the commit and
 * the blob of every file at that point. It is what tells "changed here" from
 * "changed on GitHub": a file edited here is sent; a file edited on GitHub
 * and untouched here is brought down instead of being overwritten; a file
 * edited on both sides is a conflict, and nothing is sent until it is
 * settled.
 *
 * The token is `GITHUB_TOKEN` in the environment -- a fine-grained token with
 * read and write access to Contents on that one repository. It is never
 * written to the settings, and never reaches the browser.
 */

/** Directories on this server and where they live in the repository. */
const TRACKED = [
  { local: CONTENT_DIR, repo: 'content/docs' },
  { local: path.join(PUBLIC_DIR, ASSET_DIRNAME), repo: `public/${ASSET_DIRNAME}` },
];

/** The settings file, which may live elsewhere on the server, is `docs.config.json` in the repository. */
const CONFIG_PATH = 'docs.config.json';

const SYNC_FILE = path.join(process.cwd(), '.data', 'github-sync.json');

/** Files written as text: line endings are made `\n`, so a Windows checkout does not look changed. */
const TEXT = /\.(?:mdx?|json|txt|svg|css)$/i;

export type ChangeKind = 'added' | 'modified' | 'deleted';

export interface Change {
  path: string;
  kind: ChangeKind;
}

export interface GithubStatus {
  /** `GITHUB_TOKEN` is set and the settings name a repository. */
  configured: boolean;
  repository: string;
  branch: string;
  /** The commit the editor's copy was last synced with, if it ever was. */
  syncedCommit: string | null;
  /** The branch's commit on GitHub right now. */
  headCommit: string;
  /** Made here and not yet on GitHub. */
  changes: Change[];
  /** Made on GitHub and not yet here. */
  incoming: Change[];
  /** Made on both sides, differently. */
  conflicts: string[];
}

interface SyncState {
  repository: string;
  commit: string;
  files: Record<string, string>;
}

/* -------------------------------------------------------------------------- */
/*  Configuration                                                             */
/* -------------------------------------------------------------------------- */

function target(): { owner: string; name: string; branch: string; token: string } {
  const { owner, name, branch } = readSiteConfig().publishing.repository;
  const token = process.env.GITHUB_TOKEN?.trim() ?? '';

  if (!token) {
    throw new ContentError('Set GITHUB_TOKEN on the server to publish to GitHub.', 400);
  }
  if (!owner || !name) {
    throw new ContentError('Name the repository in Settings > Publishing first.', 400);
  }

  return { owner, name, branch: branch || 'main', token };
}

export function githubConfigured(): boolean {
  const { owner, name } = readSiteConfig().publishing.repository;
  return Boolean(process.env.GITHUB_TOKEN?.trim() && owner && name);
}

/* -------------------------------------------------------------------------- */
/*  GitHub API                                                                */
/* -------------------------------------------------------------------------- */

async function github<T>(method: string, route: string, body?: unknown): Promise<T> {
  const { owner, name, token } = target();

  let response: Response;
  try {
    response = await fetch(`https://api.github.com/repos/${owner}/${name}${route}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'fumaweb-editor',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ContentError('GitHub could not be reached from the server.', 502);
  }

  if (response.ok) return (await response.json()) as T;

  const detail = await response
    .json()
    .then((data: { message?: string }) => data.message ?? '')
    .catch(() => '');

  if (response.status === 401) throw new ContentError('GitHub refused GITHUB_TOKEN.', 502);
  if (response.status === 403) {
    throw new ContentError(`GitHub refused the request: ${detail || 'the token cannot write here'}.`, 502);
  }
  if (response.status === 404) {
    throw new ContentError(
      `${owner}/${name} or its branch was not found -- or GITHUB_TOKEN cannot see it.`,
      404,
    );
  }
  // 422 on a ref update is "not a fast forward": the branch moved meanwhile
  if (response.status === 409 || response.status === 422) {
    throw new ContentError(detail || 'GitHub refused the change.', 409);
  }
  throw new ContentError(`GitHub answered ${response.status}${detail ? `: ${detail}` : ''}.`, 502);
}

interface Remote {
  commit: string;
  tree: string;
  files: Record<string, string>;
}

async function readRemote(): Promise<Remote> {
  const { branch } = target();
  const ref = await github<{ object: { sha: string } }>('GET', `/git/ref/heads/${encodeURIComponent(branch)}`);
  const commit = await github<{ tree: { sha: string } }>('GET', `/git/commits/${ref.object.sha}`);
  const tree = await github<{ tree: { path: string; type: string; sha: string }[]; truncated: boolean }>(
    'GET',
    `/git/trees/${commit.tree.sha}?recursive=1`,
  );

  if (tree.truncated) {
    throw new ContentError('The repository is too large for GitHub to list in one go.', 502);
  }

  const files: Record<string, string> = {};
  for (const entry of tree.tree) {
    if (entry.type === 'blob' && isTracked(entry.path)) files[entry.path] = entry.sha;
  }

  return { commit: ref.object.sha, tree: commit.tree.sha, files };
}

function isTracked(repoPath: string): boolean {
  return (
    repoPath === CONFIG_PATH ||
    TRACKED.some((root) => repoPath.startsWith(`${root.repo}/`) && !hidden(repoPath))
  );
}

function hidden(repoPath: string): boolean {
  return repoPath.split('/').some((segment) => segment.startsWith('.'));
}

/* -------------------------------------------------------------------------- */
/*  The copy on this server                                                   */
/* -------------------------------------------------------------------------- */

/** Where a repository path is on this server. */
function localPath(repoPath: string): string {
  if (repoPath === CONFIG_PATH) return CONFIG_FILE;

  const root = TRACKED.find((candidate) => repoPath.startsWith(`${candidate.repo}/`));
  if (!root) throw new ContentError(`${repoPath} is not something the editor publishes.`, 400);

  const absolute = path.resolve(root.local, repoPath.slice(root.repo.length + 1));
  if (!absolute.startsWith(root.local + path.sep)) {
    throw new ContentError(`${repoPath} escapes the folder it belongs to.`, 400);
  }
  return absolute;
}

async function readLocalFile(absolute: string, repoPath: string): Promise<Buffer> {
  const bytes = await fs.readFile(absolute);
  return TEXT.test(repoPath) ? Buffer.from(bytes.toString('utf8').replace(/\r\n?/g, '\n'), 'utf8') : bytes;
}

/** Git's own name for some content, so a file can be compared with the repository without sending it. */
function blobSha(bytes: Buffer): string {
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

async function walk(directory: string): Promise<string[]> {
  const entries = await fs.readdir(directory, { withFileTypes: true }).catch(() => []);
  const out: string[] = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(absolute)));
    else if (entry.isFile()) out.push(absolute);
  }

  return out;
}

async function readLocal(): Promise<Record<string, string>> {
  const files: Record<string, string> = {};

  for (const root of TRACKED) {
    for (const absolute of await walk(root.local)) {
      const repoPath = `${root.repo}/${path.relative(root.local, absolute).split(path.sep).join('/')}`;
      files[repoPath] = blobSha(await readLocalFile(absolute, repoPath));
    }
  }

  const config = await readLocalFile(CONFIG_FILE, CONFIG_PATH).catch(() => null);
  if (config) files[CONFIG_PATH] = blobSha(config);

  return files;
}

/* -------------------------------------------------------------------------- */
/*  Sync state                                                                */
/* -------------------------------------------------------------------------- */

function repositoryKey(): string {
  const { owner, name, branch } = target();
  return `${owner}/${name}@${branch}`;
}

async function readSync(): Promise<SyncState | null> {
  try {
    const state = JSON.parse(await fs.readFile(SYNC_FILE, 'utf8')) as SyncState;
    // a sync with another repository or branch says nothing about this one
    return state.repository === repositoryKey() ? state : null;
  } catch {
    return null;
  }
}

async function writeSync(state: SyncState): Promise<void> {
  await fs.mkdir(path.dirname(SYNC_FILE), { recursive: true });
  await fs.writeFile(SYNC_FILE, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

/* -------------------------------------------------------------------------- */
/*  Comparing                                                                 */
/* -------------------------------------------------------------------------- */

interface Comparison {
  remote: Remote;
  local: Record<string, string>;
  base: Record<string, string>;
  synced: SyncState | null;
  changes: Change[];
  incoming: Change[];
  conflicts: string[];
}

function kindOf(from: string | undefined, to: string | undefined): ChangeKind {
  if (from === undefined) return 'added';
  if (to === undefined) return 'deleted';
  return 'modified';
}

/**
 * Three ways of the same files: as last synced, here, and on GitHub.
 *
 * Never synced, the repository is taken as the starting point -- this copy
 * came from it, the way a deployment does -- so what differs from it counts
 * as an edit made here, and is listed for review before anything is sent.
 */
async function compare(): Promise<Comparison> {
  const [remote, local, synced] = await Promise.all([readRemote(), readLocal(), readSync()]);
  const base = synced?.files ?? remote.files;

  const changes: Change[] = [];
  const incoming: Change[] = [];
  const conflicts: string[] = [];

  const paths = [...new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote.files)])].sort();

  for (const repoPath of paths) {
    const was = base[repoPath];
    const here = local[repoPath];
    const there = remote.files[repoPath];

    const changedHere = here !== was;
    const changedThere = there !== was;

    if (changedHere && changedThere && here !== there) conflicts.push(repoPath);
    else if (changedHere && here !== there) changes.push({ path: repoPath, kind: kindOf(was, here) });
    else if (changedThere && !changedHere) incoming.push({ path: repoPath, kind: kindOf(was, there) });
  }

  return { remote, local, base, synced, changes, incoming, conflicts };
}

export async function githubStatus(): Promise<GithubStatus> {
  const { owner, name, branch } = target();
  const { remote, synced, changes, incoming, conflicts } = await compare();

  return {
    configured: true,
    repository: `${owner}/${name}`,
    branch,
    syncedCommit: synced?.commit ?? null,
    headCommit: remote.commit,
    changes,
    incoming,
    conflicts,
  };
}

/* -------------------------------------------------------------------------- */
/*  Bringing GitHub's changes here                                            */
/* -------------------------------------------------------------------------- */

async function download(changes: Change[], remote: Remote): Promise<void> {
  for (const change of changes) {
    const absolute = localPath(change.path);

    if (change.kind === 'deleted') {
      await fs.rm(absolute, { force: true });
      continue;
    }

    const blob = await github<{ content: string; encoding: string }>(
      'GET',
      `/git/blobs/${remote.files[change.path]}`,
    );
    await fs.mkdir(path.dirname(absolute), { recursive: true });
    await fs.writeFile(absolute, Buffer.from(blob.content, blob.encoding === 'base64' ? 'base64' : 'utf8'));
  }
}

/**
 * Bring down what changed on GitHub and was left alone here. A file changed
 * on both sides is not touched, and is reported; `takeTheirs` replaces this
 * copy's version with GitHub's instead.
 */
export async function pullFromGithub(
  options: { takeTheirs?: boolean } = {},
): Promise<{ pulled: Change[]; conflicts: string[] }> {
  const { remote, base, incoming, conflicts } = await compare();

  const taken: Change[] = options.takeTheirs
    ? conflicts.map((repoPath) => ({
        path: repoPath,
        kind: remote.files[repoPath] === undefined ? 'deleted' : 'modified',
      }))
    : [];
  const pulled = [...incoming, ...taken];

  await download(pulled, remote);

  // the files brought down are now as GitHub has them; everything else keeps
  // the starting point it had, so an edit made here is still an edit
  const files = { ...base };
  for (const change of pulled) {
    if (change.kind === 'deleted') delete files[change.path];
    else files[change.path] = remote.files[change.path];
  }
  await writeSync({ repository: repositoryKey(), commit: remote.commit, files });

  if (pulled.length > 0) await invalidateContent();
  return { pulled, conflicts: options.takeTheirs ? [] : conflicts };
}

/* -------------------------------------------------------------------------- */
/*  Sending this copy's changes to GitHub                                     */
/* -------------------------------------------------------------------------- */

/**
 * Commit every change made here, in one commit, on top of the branch as it
 * is now on GitHub -- so a commit made there in the meantime is kept, not
 * replaced. Then bring down whatever GitHub had that this copy did not.
 *
 * A file changed on both sides stops it, unless `overwrite` says to send this
 * copy's version over GitHub's.
 */
export async function publishToGithub(options: {
  message: string;
  overwrite?: boolean;
}): Promise<{ commit: string | null; published: Change[]; pulled: Change[] }> {
  const message = options.message.trim() || 'Update the documentation from the editor';
  const { branch } = target();
  const { remote, local, changes, incoming, conflicts } = await compare();

  if (conflicts.length > 0 && !options.overwrite) {
    throw new ContentError(
      `Changed both here and on GitHub: ${conflicts.join(', ')}. Bring GitHub's version here, or publish yours over it.`,
      409,
    );
  }

  const published: Change[] = [
    ...changes,
    ...(options.overwrite
      ? conflicts.map((repoPath) => ({
          path: repoPath,
          kind: kindOf(remote.files[repoPath], local[repoPath]),
        }))
      : []),
  ];

  let commit: string | null = null;
  // what was actually sent, which may be newer than what was compared
  const sent: Record<string, string> = {};
  const tree: { path: string; mode: string; type: string; sha: string | null }[] = [];

  if (published.length > 0) {
    for (const change of published) {
      // deleted since it was compared -- the editor is still open -- is deleted
      const bytes =
        change.kind === 'deleted'
          ? null
          : await readLocalFile(localPath(change.path), change.path).catch(() => null);

      if (!bytes) {
        change.kind = 'deleted';
        // nothing to delete if GitHub never had it
        if (remote.files[change.path] !== undefined) {
          tree.push({ path: change.path, mode: '100644', type: 'blob', sha: null });
        }
        continue;
      }

      const blob = await github<{ sha: string }>('POST', '/git/blobs', {
        content: bytes.toString('base64'),
        encoding: 'base64',
      });
      tree.push({ path: change.path, mode: '100644', type: 'blob', sha: blob.sha });
      sent[change.path] = blob.sha;
    }
  }

  if (tree.length > 0) {
    const newTree = await github<{ sha: string }>('POST', '/git/trees', { base_tree: remote.tree, tree });
    const created = await github<{ sha: string }>('POST', '/git/commits', {
      message,
      tree: newTree.sha,
      parents: [remote.commit],
    });

    try {
      await github('PATCH', `/git/refs/heads/${encodeURIComponent(branch)}`, {
        sha: created.sha,
        force: false,
      });
    } catch (error) {
      // somebody pushed between the read and the write; nothing was changed
      if (error instanceof ContentError && error.status === 409) {
        throw new ContentError('The branch moved on GitHub while publishing. Try again.', 409);
      }
      throw error;
    }

    commit = created.sha;
  }

  await download(incoming, remote);

  // after this, both sides hold the same: GitHub's files with this copy's
  // changes on top
  const files = { ...remote.files };
  for (const change of published) {
    if (change.kind === 'deleted') delete files[change.path];
    else files[change.path] = sent[change.path] ?? local[change.path];
  }

  await writeSync({ repository: repositoryKey(), commit: commit ?? remote.commit, files });

  if (incoming.length > 0) await invalidateContent();
  return { commit, published, pulled: incoming };
}
