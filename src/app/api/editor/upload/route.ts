import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ASSET_DIRNAME, ContentError, PUBLIC_DIR, slugify } from '@/lib/editor/content';
import { handler } from '@/lib/editor/respond';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 8 * 1024 * 1024;

/** Only these land in `public/` -- the extension comes from this map, never from the upload. */
const ALLOWED: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'image/svg+xml': '.svg',
  // favicons: some browsers still send the legacy type for the same file
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico',
};

export const POST = handler(async (request) => {
  const form = await request.formData().catch(() => null);
  if (!form) throw new ContentError('Expected a multipart form upload.', 400);

  const file = form.get('file');
  if (!(file instanceof File)) throw new ContentError('No file was uploaded.', 400);

  const extension = ALLOWED[file.type];
  if (!extension) {
    throw new ContentError(`Unsupported image type: ${file.type || 'unknown'}.`, 415);
  }
  if (file.size > MAX_BYTES) {
    throw new ContentError('That image is larger than 8 MB.', 413);
  }

  const base = slugify(path.parse(file.name || 'image').name) || 'image';
  const filename = `${base}-${randomUUID().slice(0, 8)}${extension}`;

  const directory = path.join(PUBLIC_DIR, ASSET_DIRNAME);
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, filename), Buffer.from(await file.arrayBuffer()));

  // the URL the MDX will reference
  return { src: `/${ASSET_DIRNAME}/${filename}` };
});
