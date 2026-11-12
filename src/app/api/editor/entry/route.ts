import {
  ContentError,
  createFolder,
  createPage,
  duplicatePage,
  moveEntry,
  renameFolder,
} from '@/lib/editor/content';
import { handler, readBody, requireString } from '@/lib/editor/respond';

export const dynamic = 'force-dynamic';

/** Create a new page or folder, or duplicate an existing page. */
export const POST = handler(async (request) => {
  const body = await readBody(request);
  const kind = requireString(body, 'kind');

  if (kind === 'duplicate') {
    return duplicatePage(requireString(body, 'from'));
  }

  const dir = requireString(body, 'dir', { optional: true });
  const name = requireString(body, 'name');
  const title = requireString(body, 'title', { optional: true }) || name;

  if (kind === 'page') return createPage({ dir, name, title });
  if (kind === 'folder') return createFolder({ dir, name, title });

  throw new ContentError('"kind" must be "page", "folder" or "duplicate".', 400);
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
  if (title) return renameFolder(requireString(body, 'from'), title);

  return moveEntry(requireString(body, 'from'), requireString(body, 'to'));
});
