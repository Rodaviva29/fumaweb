import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import { Readable } from 'node:stream';
import { assetType, isFingerprinted, resolveAsset } from '@/lib/assets';

export const dynamic = 'force-dynamic';

/**
 * An uploaded picture, read from disk as it is asked for.
 *
 * Reached through the proxy as `/docs-assets/...` -- see `src/lib/assets.ts`
 * for why Next's own static serving is not used for these.
 */
export async function GET(request: Request, { params }: RouteContext<'/api/asset/[...path]'>) {
  const file = resolveAsset((await params).path);
  if (!file) return new Response('Not found', { status: 404 });

  let stats;
  try {
    stats = await fs.stat(file);
  } catch {
    return new Response('Not found', { status: 404 });
  }
  if (!stats.isFile()) return new Response('Not found', { status: 404 });

  const etag = `W/"${stats.size.toString(16)}-${Math.floor(stats.mtimeMs).toString(16)}"`;
  const type = assetType(file) ?? 'application/octet-stream';

  const headers = new Headers({
    'Content-Type': type,
    ETag: etag,
    'Last-Modified': stats.mtime.toUTCString(),
    'Cache-Control': isFingerprinted(file)
      ? // an upload's name is unique to its bytes, so it never needs asking for twice
        'public, max-age=31536000, immutable'
      : // a hand-placed file can be replaced under the same name
        'public, max-age=3600, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
  });

  // An SVG is a document, and opened on its own it would run whatever script
  // it carries on this origin. As an `<img>` it never does; this covers the
  // direct visit.
  if (type === 'image/svg+xml') {
    headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  }

  if (request.headers.get('if-none-match') === etag) {
    return new Response(null, { status: 304, headers });
  }

  headers.set('Content-Length', String(stats.size));

  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, { headers });
}
