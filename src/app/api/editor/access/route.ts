import { setAccess } from '@/lib/editor/content';
import { handler, readBody, requireString, requireStringArray } from '@/lib/editor/respond';

export const dynamic = 'force-dynamic';

/**
 * Who may read a page or a folder: the Discord roles it is restricted to,
 * or none to open it to everyone.
 */
export const PUT = handler(async (request) => {
  const body = await readBody(request);
  return setAccess(requireString(body, 'path'), requireStringArray(body, 'roles'));
});
