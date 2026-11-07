import { readPage, writePage } from '@/lib/editor/content';
import { ContentError } from '@/lib/editor/errors';
import { list, read } from '@/lib/editor/history';
import { handler, readBody, requireString } from '@/lib/editor/respond';

export const dynamic = 'force-dynamic';

/**
 * Versions of a page.
 *
 * `GET ?path=` lists them, `GET ?path=&id=` returns one version's content
 * alongside the current content so the editor can diff the two, and `POST`
 * restores one.
 */
export const GET = handler(async (request) => {
  const params = new URL(request.url).searchParams;
  const path = params.get('path');
  if (!path) throw new ContentError('A path is required.', 400);

  const id = params.get('id');
  if (!id) return { path, versions: await list(path) };

  const [content, current] = await Promise.all([
    read(path, id),
    // a version of a page that has since been deleted still reads back
    readPage(path).then(
      (page) => page.mdx,
      () => null,
    ),
  ]);

  return { path, id, content, current };
});

/**
 * Restore a version.
 *
 * The write snapshots what is there now on its way past, so restoring is
 * itself undoable -- going back never costs you the state you went back from.
 */
export const POST = handler(async (request) => {
  const body = await readBody(request);
  const path = requireString(body, 'path');
  const id = requireString(body, 'id');

  const content = await read(path, id);
  await writePage(path, content, { reason: 'restore' });

  return { path, restored: id };
});
