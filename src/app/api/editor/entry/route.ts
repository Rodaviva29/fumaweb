import {
  ContentError,
  createFolder,
  createPage,
  duplicatePage,
  moveEntry,
  renameFolder,
  translatePage,
} from '@/lib/editor/content';
import { handler, readBody, requireString } from '@/lib/editor/respond';

export const dynamic = 'force-dynamic';

/** Create a new page or folder, duplicate an existing page, or start its translation. */
export const POST = handler(async (request) => {
  const body = await readBody(request);
  const kind = requireString(body, 'kind');

  if (kind === 'duplicate') {
    return duplicatePage(requireString(body, 'from'));
  }

  if (kind === 'translate') {
    return translatePage(requireString(body, 'from'), requireString(body, 'locale'));
  }

  const dir = requireString(body, 'dir', { optional: true });
  const name = requireString(body, 'name');
  const title = requireString(body, 'title', { optional: true }) || name;
  const locale = requireString(body, 'locale', { optional: true }) || undefined;

  if (kind === 'page') return createPage({ dir, name, title, locale });
  if (kind === 'folder') return createFolder({ dir, name, title });

  throw new ContentError('"kind" must be "page", "folder", "duplicate" or "translate".', 400);
});

/**
 * Rename or move an existing page or folder.
 *
 * With `title`, a folder is being renamed by what it is called rather than
 * moved to a path -- see `renameFolder`.
 */
export const PATCH = handler(async (request) => {
  const body = await readBody(request);
  const title = requireString(body, 'title', { optional: true });
  if (title) {
    const locale = requireString(body, 'locale', { optional: true }) || undefined;
    return renameFolder(requireString(body, 'from'), title, locale);
  }

  return moveEntry(requireString(body, 'from'), requireString(body, 'to'));
});
