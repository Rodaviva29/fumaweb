import { ContentError, readMetaFile, writeMetaFile } from '@/lib/editor/content';
import { handler, readBody, requireString } from '@/lib/editor/respond';

export const dynamic = 'force-dynamic';

export const GET = handler(async (request) => {
  const params = new URL(request.url).searchParams;
  const dir = params.get('dir') ?? '';
  // a language's own meta file (`meta.en.json`); the main one without
  const locale = params.get('locale') || undefined;
  return { dir, meta: await readMetaFile(dir, locale) };
});

/**
 * Persist sidebar order and folder titles. `pages` is the Fumadocs ordering
 * list, so its entries are kept as plain strings (including `...` and
 * separators) rather than being reshaped here.
 */
export const PUT = handler(async (request) => {
  const body = await readBody(request);
  const dir = requireString(body, 'dir', { optional: true });
  const meta = body.meta;

  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
    throw new ContentError('Expected "meta" to be an object.', 400);
  }

  const { pages } = meta as { pages?: unknown };
  if (pages !== undefined && (!Array.isArray(pages) || pages.some((p) => typeof p !== 'string'))) {
    throw new ContentError('Expected "meta.pages" to be an array of strings.', 400);
  }

  const locale = requireString(body, 'locale', { optional: true }) || undefined;
  await writeMetaFile(dir, meta as Record<string, unknown>, locale);
  return { ok: true };
});
