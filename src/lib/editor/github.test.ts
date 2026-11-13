import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * Publishing to GitHub, against a GitHub that lives in memory.
 *
 * The fake answers the handful of Git Data API calls the publisher makes --
 * refs, commits, trees, blobs -- the way GitHub does, so this is the real
 * comparison, commit and download, with only the network replaced. Its files
 * start as a copy of this project's, as a deployment's would.
 */

// A content tree of its own, so the pages other test files write meanwhile
// are not changes here.
const TMP = vi.hoisted(() => {
  const base = `${process.env.TEMP ?? process.env.TMPDIR ?? '/tmp'}/fumaweb-github-test-${process.pid}`;
  return { content: `${base}/content/docs`, public: `${base}/public`, base };
});
vi.mock('./content', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./content')>()),
  CONTENT_DIR: path.resolve(TMP.content),
  PUBLIC_DIR: path.resolve(TMP.public),
}));

const CONFIG = path.join(process.cwd(), '.data', 'github-test-config.json');
const SYNC = path.join(process.cwd(), '.data', 'github-sync.json');
const DIR = '__github_test__';

await fs.mkdir(path.resolve(TMP.content), { recursive: true });
await fs.writeFile(path.join(path.resolve(TMP.content), 'index.mdx'), '---\ntitle: Home\n---\n');
await fs.writeFile(path.join(path.resolve(TMP.content), 'meta.json'), '{ "pages": ["..."] }\n');

await fs.mkdir(path.dirname(CONFIG), { recursive: true });
await fs.writeFile(
  CONFIG,
  JSON.stringify({
    publishing: { mode: 'github', repository: { owner: 'acme', name: 'wiki', branch: 'main' } },
  }),
);
process.env.FUMAWEB_CONFIG_FILE = CONFIG;
process.env.GITHUB_TOKEN = 'test-token';

const { githubStatus, publishToGithub, pullFromGithub } = await import('./github');
const { CONTENT_DIR, PUBLIC_DIR, ASSET_DIRNAME } = await import('./content');

const ROOT = path.join(CONTENT_DIR, DIR);
const PAGE = `content/docs/${DIR}/page.mdx`;

/**
 * The changes in this test's own folder. Other test files run alongside and
 * write pages of their own under `content/docs`, which this copy rightly
 * counts as changes too.
 */
function mine<T extends { path: string } | string>(items: T[]): T[] {
  return items.filter((item) => (typeof item === 'string' ? item : item.path).startsWith(`content/docs/${DIR}/`));
}

/* -------------------------------------------------------------------------- */
/*  A GitHub in memory                                                        */
/* -------------------------------------------------------------------------- */

interface Entry {
  path: string;
  type: 'blob';
  mode: string;
  sha: string;
}

const blobs = new Map<string, Buffer>();
const trees = new Map<string, Entry[]>();
const commits = new Map<string, { tree: string; parents: string[] }>();
let head = '';

function blobSha(bytes: Buffer): string {
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

function putBlob(bytes: Buffer): string {
  const sha = blobSha(bytes);
  blobs.set(sha, bytes);
  return sha;
}

function commitFiles(files: Record<string, Buffer>, parent?: string): string {
  const tree = randomUUID();
  trees.set(
    tree,
    Object.entries(files).map(([file, bytes]) => ({ path: file, type: 'blob', mode: '100644', sha: putBlob(bytes) })),
  );
  const sha = randomUUID().replace(/-/g, '');
  commits.set(sha, { tree, parents: parent ? [parent] : [] });
  return sha;
}

/** What the branch holds now, as files. */
function remoteFiles(): Record<string, Buffer> {
  const entries = trees.get(commits.get(head)!.tree)!;
  return Object.fromEntries(entries.map((entry) => [entry.path, blobs.get(entry.sha)!]));
}

/** Somebody else commits on GitHub. */
function commitOnGithub(change: (files: Record<string, Buffer>) => void) {
  const files = remoteFiles();
  change(files);
  head = commitFiles(files, head);
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

async function fakeGithub(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input));
  const route = url.pathname.replace('/repos/acme/wiki', '');
  const method = init?.method ?? 'GET';
  const body = init?.body ? JSON.parse(String(init.body)) : null;

  if (method === 'GET' && route === '/git/ref/heads/main') return json({ object: { sha: head } });

  const commit = /^\/git\/commits\/(\w+)$/.exec(route);
  if (method === 'GET' && commit) return json({ tree: { sha: commits.get(commit[1])!.tree } });

  const tree = /^\/git\/trees\/([\w-]+)$/.exec(route);
  if (method === 'GET' && tree) return json({ tree: trees.get(tree[1]), truncated: false });

  const blob = /^\/git\/blobs\/(\w+)$/.exec(route);
  if (method === 'GET' && blob) {
    return json({ content: blobs.get(blob[1])!.toString('base64'), encoding: 'base64' });
  }

  if (method === 'POST' && route === '/git/blobs') {
    return json({ sha: putBlob(Buffer.from(body.content, 'base64')) }, 201);
  }

  if (method === 'POST' && route === '/git/trees') {
    const entries = new Map(trees.get(body.base_tree)!.map((entry) => [entry.path, entry]));
    for (const change of body.tree as Entry[]) {
      if (change.sha === null) entries.delete(change.path);
      else entries.set(change.path, change);
    }
    const sha = randomUUID();
    trees.set(sha, [...entries.values()]);
    return json({ sha }, 201);
  }

  if (method === 'POST' && route === '/git/commits') {
    const sha = randomUUID().replace(/-/g, '');
    commits.set(sha, { tree: body.tree, parents: body.parents });
    return json({ sha }, 201);
  }

  if (method === 'PATCH' && route === '/git/refs/heads/main') {
    // GitHub refuses anything that is not a fast forward
    if (!commits.get(body.sha)!.parents.includes(head)) return json({ message: 'Update is not a fast forward' }, 422);
    head = body.sha;
    return json({ object: { sha: head } });
  }

  return json({ message: `unexpected ${method} ${route}` }, 500);
}

/** The project's own files, as the repository would hold them. */
async function projectFiles(): Promise<Record<string, Buffer>> {
  const out: Record<string, Buffer> = {};
  const roots = [
    { local: CONTENT_DIR, repo: 'content/docs' },
    { local: path.join(PUBLIC_DIR, ASSET_DIRNAME), repo: `public/${ASSET_DIRNAME}` },
  ];

  async function walk(dir: string, repo: string) {
    for (const entry of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
      if (entry.name.startsWith('.')) continue;
      const absolute = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(absolute, `${repo}/${entry.name}`);
      else {
        const bytes = await fs.readFile(absolute);
        out[`${repo}/${entry.name}`] = /\.(mdx?|json|txt|svg|css)$/i.test(entry.name)
          ? Buffer.from(bytes.toString('utf8').replace(/\r\n?/g, '\n'))
          : bytes;
      }
    }
  }

  for (const root of roots) await walk(root.local, root.repo);
  out['docs.config.json'] = await fs.readFile(CONFIG);
  return out;
}

let previousSync: string | null = null;

beforeAll(async () => {
  previousSync = await fs.readFile(SYNC, 'utf8').catch(() => null);
  await fs.rm(SYNC, { force: true });
  await fs.rm(ROOT, { recursive: true, force: true });

  vi.stubGlobal('fetch', fakeGithub);
  head = commitFiles(await projectFiles());
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await fs.rm(ROOT, { recursive: true, force: true });
  await fs.rm(CONFIG, { force: true });
  await fs.rm(path.resolve(TMP.base), { recursive: true, force: true });
  if (previousSync === null) await fs.rm(SYNC, { force: true });
  else await fs.writeFile(SYNC, previousSync);
});

/* -------------------------------------------------------------------------- */

describe('publishing to GitHub', () => {
  it('starts with nothing to publish when this copy is the repository', async () => {
    const status = await githubStatus();

    expect(mine(status.changes)).toEqual([]);
    expect(mine(status.incoming)).toEqual([]);
    expect(status.syncedCommit).toBeNull();
  });

  it('publishes a page made here, in one commit on top of the branch', async () => {
    await fs.mkdir(ROOT, { recursive: true });
    await fs.writeFile(path.join(ROOT, 'page.mdx'), '---\ntitle: Test\n---\n\nHello.\n');

    expect(mine((await githubStatus()).changes)).toEqual([{ path: PAGE, kind: 'added' }]);

    const before = head;
    const result = await publishToGithub({ message: 'Add a page' });

    expect(result.commit).toBe(head);
    expect(commits.get(head)!.parents).toEqual([before]);
    expect(remoteFiles()[PAGE].toString()).toContain('Hello.');
    expect(mine((await githubStatus()).changes)).toEqual([]);
  });

  it('brings down a change made on GitHub, and keeps it on the next publish', async () => {
    commitOnGithub((files) => {
      files[PAGE] = Buffer.from('---\ntitle: Test\n---\n\nEdited on GitHub.\n');
    });

    expect(mine((await githubStatus()).incoming)).toEqual([{ path: PAGE, kind: 'modified' }]);

    const result = await pullFromGithub();

    expect(mine(result.pulled)).toEqual([{ path: PAGE, kind: 'modified' }]);
    expect(await fs.readFile(path.join(ROOT, 'page.mdx'), 'utf8')).toContain('Edited on GitHub.');
    expect(mine((await githubStatus()).incoming)).toEqual([]);
  });

  it('stops on a file changed on both sides, until told whose version wins', async () => {
    commitOnGithub((files) => {
      files[PAGE] = Buffer.from('---\ntitle: Test\n---\n\nTheirs.\n');
    });
    await fs.writeFile(path.join(ROOT, 'page.mdx'), '---\ntitle: Test\n---\n\nMine.\n');

    expect(mine((await githubStatus()).conflicts)).toEqual([PAGE]);
    await expect(publishToGithub({ message: 'x' })).rejects.toThrow(/both here and on GitHub/);

    await publishToGithub({ message: 'Keep mine', overwrite: true });

    expect(remoteFiles()[PAGE].toString()).toContain('Mine.');
    expect(mine((await githubStatus()).conflicts)).toEqual([]);
  });

  it('publishes a page deleted here as deleted', async () => {
    await fs.rm(path.join(ROOT, 'page.mdx'));

    expect(mine((await githubStatus()).changes)).toEqual([{ path: PAGE, kind: 'deleted' }]);

    await publishToGithub({ message: 'Remove the page' });

    expect(remoteFiles()[PAGE]).toBeUndefined();
  });

  it('says so when the branch moved while it was publishing', async () => {
    await fs.mkdir(ROOT, { recursive: true });
    await fs.writeFile(path.join(ROOT, 'other.mdx'), '---\ntitle: Other\n---\n');

    // the branch moves between the read and the write
    const original = fakeGithub;
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        commitOnGithub((files) => {
          files['content/docs/elsewhere.mdx'] = Buffer.from('x');
        });
      }
      return original(input, init);
    });

    await expect(publishToGithub({ message: 'Race' })).rejects.toThrow(/moved on GitHub/);
    vi.stubGlobal('fetch', fakeGithub);
  });
});
