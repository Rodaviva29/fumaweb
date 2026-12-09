'use client';

import type { ImageProps } from 'fumadocs-core/framework';
import NextImage from 'next/image';

/**
 * The image Fumadocs draws with wherever it draws one itself -- the image
 * viewer's enlarged picture, above all.
 *
 * Its own is `next/image`, which fails on the pictures this site has: a
 * string `src` without both sizes is a thrown error in development (the page
 * goes with it), and the optimizer answers 400 for any host it was not told
 * about. `Image` in `src/components/mdx.tsx` has the long version. So a
 * picture without its sizes, or from another site, is a plain `<img>`; one
 * of this site's own with its sizes goes through the optimizer, except the
 * formats it would spoil.
 */
export function FrameworkImage({ src, width, height, priority, ...props }: ImageProps) {
  const sized = Boolean(width && height);
  const local = typeof src !== 'string' || src.startsWith('/');

  if (typeof src === 'string' && (!sized || !local)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
      <img
        src={src}
        width={width}
        height={height}
        loading={priority ? 'eager' : props.loading}
        {...props}
      />
    );
  }

  return (
    <NextImage
      src={src ?? ''}
      alt={props.alt ?? ''}
      width={Number(width) || undefined}
      height={Number(height) || undefined}
      priority={priority}
      unoptimized={typeof src === 'string' && /\.(?:svg|gif|ico)(?:[?#]|$)/i.test(src)}
      {...props}
    />
  );
}
