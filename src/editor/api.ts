import type { TreeEntry } from '@/lib/editor/content';
import type { BackupImportResult } from '@/lib/editor/backup';
import type { ImportOptions, ImportPlan, ImportResult } from '@/lib/editor/import';
import type { PublishResult } from '@/lib/editor/publish';
import type { McpPermission } from '@/lib/mcp/permissions';
import type { SiteConfig } from '@/lib/site-config';

export type { BackupImportResult };

/** One API key for the MCP endpoint, and what it may do. */
export interface McpKey {
  id: string;
  name: string;
  token: string;
  permissions: McpPermission[];
  /** Folders under content/docs its page tools are confined to; empty for the whole site. */
  folders: string[];
  createdAt: number;
  lastUsedAt: number | null;
}

export interface McpStatus {
  enabled: boolean;
  /** FUMAWEB_MCP_TOKEN is set: one more key, with full access, managed on the server and not shown. */
  env: boolean;
  keys: McpKey[];
  /** Every tool and the permissions that offer it. */
  tools: { name: string; needs: McpPermission[] }[];
  /** After `mcpCreate`: the new key's id. */
  created?: string;
}

/** What a key is made or changed with. */
export interface McpKeyInput {
  name: string;
  permissions: McpPermission[];
  folders: string[];
}

export interface GithubChange {
  path: string;
  kind: 'added' | 'modified' | 'deleted';
}

export type GithubStatusResponse =
  | { configured: false; missing: 'mode' | 'token' | 'repository' }
  | {
      configured: true;
      repository: string;
      branch: string;
      syncedCommit: string | null;
      headCommit: string;
      changes: GithubChange[];
      incoming: GithubChange[];
      conflicts: string[];
    };
export type { ImportOptions, ImportPlan, ImportResult, PublishResult, SiteConfig, TreeEntry };

/** One saved state of a page; `api.versions` returns these newest first. */
export interface Version {
  id: string;
  savedAt: number;
  bytes: number;
  reason: 'save' | 'restore' | 'delete';
}

export interface MetaFile {
  title?: string;
  pages?: string[];
  root?: boolean;
  [key: string]: unknown;
}

/** A failed editor request, carrying the server's status and error code. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** `unauthenticated`, `forbidden`, `disabled`, or undefined. */
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function send<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers:
      init?.body instanceof FormData
        ? init?.headers
        : { 'content-type': 'application/json', ...init?.headers },
  });

  const payload = await response.json().catch(() => null);
  const body = (payload ?? {}) as { error?: unknown; code?: unknown };

  if (!response.ok) {
    throw new ApiError(
      typeof body.error === 'string'
        ? body.error
        : `Request failed with status ${response.status}`,
      response.status,
      typeof body.code === 'string' ? body.code : undefined,
    );
  }

  return payload as T;
}

export const api = {
  tree: () => send<{ tree: TreeEntry[] }>('/api/editor/tree'),

  read: (path: string) =>
    send<{ path: string; mdx: string }>(`/api/editor/file?path=${encodeURIComponent(path)}`),

  write: (path: string, mdx: string) =>
    send<{ path: string }>('/api/editor/file', {
      method: 'PUT',
      body: JSON.stringify({ path, mdx }),
    }),

  remove: (path: string) =>
    send<{ ok: true }>(`/api/editor/file?path=${encodeURIComponent(path)}`, { method: 'DELETE' }),

  create: (input: {
    kind: 'page' | 'folder';
    dir: string;
    name: string;
    title?: string;
    /** A page's language; its suffix is added on the server. */
    locale?: string;
  }) =>
    send<{ path: string }>('/api/editor/entry', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  /** Start a page's translation: its sibling in `locale`, seeded with the page's content. */
  translate: (from: string, locale: string) =>
    send<{ path: string }>('/api/editor/entry', {
      method: 'POST',
      body: JSON.stringify({ kind: 'translate', from, locale }),
    }),

  versions: (path: string) =>
    send<{ path: string; versions: Version[] }>(
      `/api/editor/history?path=${encodeURIComponent(path)}`,
    ),

  version: (path: string, id: string) =>
    send<{ path: string; id: string; content: string; current: string | null }>(
      `/api/editor/history?path=${encodeURIComponent(path)}&id=${encodeURIComponent(id)}`,
    ),

  restore: (path: string, id: string) =>
    send<{ path: string; restored: string }>('/api/editor/history', {
      method: 'POST',
      body: JSON.stringify({ path, id }),
    }),

  duplicate: (from: string) =>
    send<{ path: string }>('/api/editor/entry', {
      method: 'POST',
      body: JSON.stringify({ kind: 'duplicate', from }),
    }),

  move: (from: string, to: string) =>
    send<{ path: string }>('/api/editor/entry', {
      method: 'PATCH',
      body: JSON.stringify({ from, to }),
    }),

  /**
   * Give a folder a new title; its directory follows when it was derived from
   * the old one. With another language's `locale`, only that language's title
   * changes, and the directory stays.
   */
  renameFolder: (from: string, title: string, locale?: string) =>
    send<{ path: string }>('/api/editor/entry', {
      method: 'PATCH',
      body: JSON.stringify({ from, title, locale }),
    }),

  /** A folder's meta file; with `locale`, that language's own (`meta.en.json`). */
  readMeta: (dir: string, locale?: string) =>
    send<{ dir: string; meta: MetaFile }>(
      `/api/editor/meta?dir=${encodeURIComponent(dir)}${locale ? `&locale=${encodeURIComponent(locale)}` : ''}`,
    ),

  writeMeta: (dir: string, meta: MetaFile, locale?: string) =>
    send<{ ok: true }>('/api/editor/meta', {
      method: 'PUT',
      body: JSON.stringify({ dir, meta, locale }),
    }),

  /** The MCP API keys, and whether the endpoint answers anyone. */
  mcpStatus: () => send<McpStatus>('/api/editor/mcp'),

  /** A new MCP API key; `created` in the answer is its id. */
  mcpCreate: (input: McpKeyInput) =>
    send<McpStatus>('/api/editor/mcp', { method: 'POST', body: JSON.stringify({ action: 'create', ...input }) }),

  /** A key's new name, permissions or folders. Clients using it keep their token. */
  mcpUpdate: (id: string, input: McpKeyInput) =>
    send<McpStatus>('/api/editor/mcp', { method: 'POST', body: JSON.stringify({ action: 'update', id, ...input }) }),

  /** A new token for a key; the previous one stops working at once. */
  mcpRegenerate: (id: string) =>
    send<McpStatus>('/api/editor/mcp', { method: 'POST', body: JSON.stringify({ action: 'regenerate', id }) }),

  /** Delete a key; clients using it are refused from then on. */
  mcpDelete: (id: string) =>
    send<McpStatus>('/api/editor/mcp', { method: 'POST', body: JSON.stringify({ action: 'delete', id }) }),

  /** What publishing to GitHub would send and bring back, or which setting is missing. */
  githubStatus: () => send<GithubStatusResponse>('/api/editor/github'),

  /** Commit every change made here to GitHub, in one commit. */
  githubPublish: (message: string, overwrite = false) =>
    send<{ commit: string | null; published: GithubChange[]; pulled: GithubChange[] }>(
      '/api/editor/github',
      { method: 'POST', body: JSON.stringify({ action: 'publish', message, overwrite }) },
    ),

  /** Bring down what changed on GitHub and was left alone here. */
  githubPull: (takeTheirs = false) =>
    send<{ pulled: GithubChange[]; conflicts: string[] }>('/api/editor/github', {
      method: 'POST',
      body: JSON.stringify({ action: 'pull', takeTheirs }),
    }),

  /** Publish or unpublish many pages in one request. */
  publish: (paths: string[], published: boolean) =>
    send<PublishResult>('/api/editor/publish', {
      method: 'PATCH',
      body: JSON.stringify({ paths, published }),
    }),

  readConfig: () =>
    send<{ config: SiteConfig; discordRoles: boolean }>('/api/editor/config'),

  /** Restrict a page or a folder to Discord roles; none opens it to everyone. */
  setAccess: (path: string, roles: string[]) =>
    send<{ path: string; roles: string[] }>('/api/editor/access', {
      method: 'PUT',
      body: JSON.stringify({ path, roles }),
    }),

  writeConfig: (config: SiteConfig) =>
    send<{ config: SiteConfig }>('/api/editor/config', {
      method: 'PUT',
      body: JSON.stringify({ config }),
    }),

  /** Folders an import can be written into. */
  importDestinations: () => send<{ destinations: string[] }>('/api/editor/import'),

  /** What this address would import. Reads the wiki; writes nothing. */
  importPlan: (options: ImportOptions) =>
    send<{ plan: ImportPlan }>('/api/editor/import', {
      method: 'POST',
      body: JSON.stringify(options),
    }),

  /** Import the given pages, or everything in the plan when `pages` is empty. */
  importRun: (options: ImportOptions & { pages?: string[] }) =>
    send<{ result: ImportResult }>('/api/editor/import', {
      method: 'PUT',
      body: JSON.stringify(options),
    }),

  /** Where the browser downloads the whole site from, as a zip. */
  exportUrl: '/api/editor/backup',

  /** Read an exported zip back in. */
  importBackup: (file: File, options: { overwrite: boolean; settings: boolean }) => {
    const body = new FormData();
    body.set('file', file);
    body.set('overwrite', String(options.overwrite));
    body.set('settings', String(options.settings));
    return send<{ result: BackupImportResult }>('/api/editor/backup', { method: 'POST', body });
  },

  upload: (file: File) => {
    const body = new FormData();
    body.set('file', file);
    return send<{ src: string }>('/api/editor/upload', { method: 'POST', body });
  },
};

/**
 * Rewrite a folder's `pages` order after a drag.
 *
 * Non-file tokens -- `...`, `---Separators---`, `[Links](/url)`, `!exclusions`
 * -- are kept in place so a manual reorder does not quietly discard whatever
 * the author arranged by hand.
 */
export async function reorderFolder(dir: string, orderedNames: string[]): Promise<void> {
  const { meta } = await api.readMeta(dir);
  const previous = meta.pages ?? ['...'];

  const queue = [...orderedNames];
  const pages: string[] = [];
  let restIndex = -1;

  for (const token of previous) {
    if (token === '...') {
      restIndex = pages.length;
      pages.push(token);
      continue;
    }

    // separators, external links and exclusions keep their place
    if (token.startsWith('---') || token.startsWith('[') || token.startsWith('!')) {
      pages.push(token);
      continue;
    }

    // a file slot gets refilled from the new order
    const next = queue.shift();
    if (next !== undefined) pages.push(next);
  }

  // names the old list had no slot for belong before the rest marker, since
  // everything ahead of `...` is the explicitly ordered part
  if (queue.length > 0) {
    if (restIndex >= 0) pages.splice(restIndex, 0, ...queue);
    else pages.push(...queue);
  }

  await api.writeMeta(dir, { ...meta, pages });
}
