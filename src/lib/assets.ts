import 'server-only';

import fs from 'node:fs';
import path from 'node:path';
import { imageSize } from 'next/dist/compiled/image-size';

/**
 * The pictures uploaded through the editor, as the site serves them.
 *
 * They are written to `public/docs-assets` while the server is running, and
 * Next's own static serving is the wrong fit for that twice over: it lists
 * `public/` once at start-up, so an upload answered 404 until the next
 * restart, and what it did serve went out as `max-age=0`, so every page view
 * asked for every picture again. `src/app/api/asset` serves them instead, and
 * the proxy points `/docs-assets/...` at it.
 */

export const ASSET_ROUTE = '/docs-assets';
// `turbopackIgnore`: the files under here are named by a request, and without
// it the bundler, unable to tell which will be read, traces the whole project
// into the server output.
export const ASSET_DIR = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  'public',
  'docs-assets',
);

const TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

export function assetType(file: string): string | null {
  return TYPES[path.extname(file).toLowerCase()] ?? null;
}

/**
 * The file behind `/docs-assets/<segments>`, or `null` when the address
 * points anywhere but at a picture inside that directory.
 */
export function resolveAsset(segments: readonly string[]): string | null {
  if (segments.length === 0) return null;
  if (segments.some((part) => part === '' || part === '.' || part === '..' || /[\\/\0]/.test(part))) {
    return null;
  }

  const file = path.resolve(ASSET_DIR, ...segments);
  if (!file.startsWith(ASSET_DIR + path.sep)) return null;

  return assetType(file) ? file : null;
}

/**
 * Whether the name can never be reused for a different picture.
 *
 * The editor's uploads end in eight random hex digits, so the address is the
 * identity of the bytes and a browser may keep it for good. A file put there
 * by hand has no such promise.
 */
export function isFingerprinted(file: string): boolean {
  return /-[0-9a-f]{8}\.[a-z0-9]+$/i.test(path.basename(file));
}

export interface AssetSize {
  width: number;
  height: number;
}

const sizes = new Map<string, { mtimeMs: number; size: AssetSize | null }>();

/**
 * The pixel dimensions of an uploaded picture, from its `src`.
 *
 * `null` for anything that is not one of ours, is missing, or cannot be
 * measured -- the caller falls back to a plain image.
 */
export function assetSize(src: string): AssetSize | null {
  if (!src.startsWith(`${ASSET_ROUTE}/`)) return null;

  let segments: string[];
  try {
    segments = src
      .slice(ASSET_ROUTE.length + 1)
      .split(/[?#]/)[0]
      .split('/')
      .map(decodeURIComponent);
  } catch {
    return null;
  }

  const file = resolveAsset(segments);
  if (!file) return null;

  try {
    const { mtimeMs } = fs.statSync(/*turbopackIgnore: true*/ file);
    const cached = sizes.get(file);
    if (cached && cached.mtimeMs === mtimeMs) return cached.size;

    // the header is enough; a picture is never read whole just to be measured
    const head = Buffer.alloc(256 * 1024);
    const handle = fs.openSync(/*turbopackIgnore: true*/ file, 'r');
    let read = 0;
    try {
      read = fs.readSync(handle, head, 0, head.length, 0);
    } finally {
      fs.closeSync(handle);
    }

    let size: AssetSize | null = null;
    try {
      const { width, height } = imageSize(head.subarray(0, read));
      if (width && height) size = { width, height };
    } catch {
      size = null;
    }

    sizes.set(file, { mtimeMs, size });
    return size;
  } catch {
    return null;
  }
}
