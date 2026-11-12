import type { TreeEntry } from '@/lib/editor/content';
import type { BackupImportResult } from '@/lib/editor/backup';
import type { ImportOptions, ImportPlan, ImportResult } from '@/lib/editor/import';
import type { PublishResult } from '@/lib/editor/publish';
import type { SiteConfig } from '@/lib/site-config';

export type { BackupImportResult };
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

  create: (input: { kind: 'page' | 'folder'; dir: string; name: string; title?: string }) =>
    send<{ path: string }>('/api/editor/entry', {
      method: 'POST',
      body: JSON.stringify(input),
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

  /** Give a folder a new title; its directory follows when it was derived from the old one. */
  renameFolder: (from: string, title: string) =>
    send<{ path: string }>('/api/editor/entry', {
      method: 'PATCH',
      body: JSON.stringify({ from, title }),
    }),

  readMeta: (dir: string) =>
    send<{ dir: string; meta: MetaFile }>(`/api/editor/meta?dir=${encodeURIComponent(dir)}`),

  writeMeta: (dir: string, meta: MetaFile) =>
    send<{ ok: true }>('/api/editor/meta', {
      method: 'PUT',
      body: JSON.stringify({ dir, meta }),
    }),

  /** Publish or unpublish many pages in one request. */
  publish: (paths: string[], published: boolean) =>
    send<PublishResult>('/api/editor/publish', {
      method: 'PATCH',
      body: JSON.stringify({ paths, published }),
    }),

  readConfig: () => send<{ config: SiteConfig }>('/api/editor/config'),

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
