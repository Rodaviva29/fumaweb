import { ContentError, readPage, removeEntry, writePage } from '@/lib/editor/content';
import { handler, readBody, requireString } from '@/lib/editor/respond';

export const dynamic = 'force-dynamic';

function pathParam(request: Request): string {
  const value = new URL(request.url).searchParams.get('path');
  if (!value) throw new ContentError('A "path" query parameter is required.', 400);
  return value;
}

export const GET = handler(async (request) => readPage(pathParam(request)));

export const PUT = handler(async (request) => {
  const body = await readBody(request);
  return writePage(requireString(body, 'path'), requireString(body, 'mdx'));
});

export const DELETE = handler(async (request) => {
  await removeEntry(pathParam(request));
  return { ok: true };
});
