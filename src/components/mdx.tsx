import { Accordion, Accordions } from 'fumadocs-ui/components/accordion';
import { Callout } from 'fumadocs-ui/components/callout';
import { File, Files, Folder } from 'fumadocs-ui/components/files';
import { ImageZoom } from 'fumadocs-ui/components/image-zoom';
import { Step, Steps } from 'fumadocs-ui/components/steps';
import { Tab, Tabs } from 'fumadocs-ui/components/tabs';
import { TypeTable } from 'fumadocs-ui/components/type-table';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import type { MDXComponents } from 'mdx/types';
import NextImage from 'next/image';
import type { ComponentProps, ReactNode } from 'react';
import { assetSize } from '@/lib/assets';
import { cn } from '@/lib/cn';
import { highlightBackground, isTextAlign, safeColor } from '@/lib/text-style';

/**
 * Components available to every MDX page without an import.
 *
 * This list is the published-side counterpart of the visual editor's registry
 * in `src/editor/mdx/registry.ts`: anything the editor can insert has to
 * render here, or a saved page would break. Fumadocs' defaults already cover
 * `Card`, `Cards` and `Callout`; the rest are registered below.
 */
/**
 * Pictures in a page.
 *
 * Fumadocs maps `img` onto `next/image`, which cannot serve the images this
 * site actually has. Two separate ways it fails, and they look nothing alike:
 *
 * - Markdown's `![alt](src)` carries no dimensions, and `next/image` requires
 *   `width` and `height` for any `src` that is a string. In development that
 *   is a thrown error, so the **whole page** 500s -- not a missing picture, a
 *   missing page.
 * - In a production build it renders, but points at `/_next/image?url=...`,
 *   and the optimizer answers 400 for any host not listed in
 *   `images.remotePatterns`. That is the broken-image icon on an otherwise
 *   fine page, which is what an imported wiki looks like: its pictures live
 *   on the host it came from.
 *
 * Listing hosts would fix the second and not the first, and would turn this
 * site into an image proxy for whatever got listed -- an open one, if the
 * list were widened to cover "wherever the next import comes from", which is
 * the only version of that list that stays true.
 *
 * A plain `<img>` fixes both and costs the optimizer, which was never doing
 * anything here: with no dimensions to resize against it was passing the
 * image through at full width anyway. It also has the property that matters
 * most in an editor -- it is exactly what the canvas draws, so a page looks
 * the same while it is being written as it does once it is published.
 *
 * The exception is a picture uploaded through the editor. That one is a file
 * on this server, so its dimensions can be read here, which removes the first
 * problem, and it is a local address, which removes the second. Those go
 * through the optimizer: a screenshot saved as a multi-megabyte PNG is sent
 * as a WebP a fraction of the size, no wider than the screen showing it, and
 * with its `width` and `height` in the markup the text below it no longer
 * jumps when it arrives. SVGs and GIFs are sent as they are -- one has no
 * pixels to resize, and the other would lose its animation.
 */
function Image({ className, alt, ...props }: ComponentProps<'img'>) {
  const src = typeof props.src === 'string' ? props.src : '';
  const size = assetSize(src);

  if (size) {
    return (
      <NextImage
        src={src}
        alt={alt ?? ''}
        title={props.title}
        width={size.width}
        height={size.height}
        // the article column is at most about this wide
        sizes="(min-width: 1024px) 860px, 100vw"
        // not lazy, for the reason given below
        loading="eager"
        unoptimized={/\.(?:svg|gif|ico)(?:[?#]|$)/i.test(src)}
        className={cn('rounded-lg', className)}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      // Markdown always supplies the alt text, even when empty; an image with
      // none at all is a decoration a screen reader should skip rather than
      // read a filename for.
      alt={alt ?? ''}
      // Not lazy. A lazy image is not requested until the page has been laid
      // out and the browser knows it is near the viewport, so the pictures
      // arrived visibly after everything else -- the text settled, then they
      // popped in. Left to the default, the request goes out as the HTML is
      // parsed, alongside the stylesheet.
      // `rounded-lg` is what Fumadocs' own image component applies, kept so
      // replacing it changes which element renders and nothing else.
      className={cn('rounded-lg', className)}
      {...props}
    />
  );
}

/**
 * Coloured text, a coloured underline, and aligned paragraphs: what the
 * editor's toolbar writes for the three things Markdown cannot say. See
 * `src/lib/text-style.ts` for why they are components. A value that is not a
 * colour, or not an alignment, is ignored and the content drawn plainly --
 * a page must never fail to render over a typo in one of these.
 */
function Color({ value, children }: { value?: string; children?: ReactNode }) {
  const color = safeColor(value);
  return <span style={color ? { color } : undefined}>{children}</span>;
}

function Underline({ color, children }: { color?: string; children?: ReactNode }) {
  const safe = safeColor(color);
  return (
    <u style={safe ? { textDecorationColor: safe, textDecorationThickness: '2px' } : undefined}>
      {children}
    </u>
  );
}

function Highlight({ color, children }: { color?: string; children?: ReactNode }) {
  const safe = safeColor(color);
  return (
    <mark
      className={safe ? 'rounded-sm px-0.5 text-inherit' : undefined}
      style={safe ? { backgroundColor: highlightBackground(safe) } : undefined}
    >
      {children}
    </mark>
  );
}

/**
 * GitBook's coloured `<mark>`: `color` is coloured text, `background` a
 * coloured highlight. Written as `<mark style="...">` in the file and turned
 * into this at compile time -- see `remarkMarkStyle` -- because React
 * refuses the string style the file has.
 */
function Mark({
  color,
  background,
  children,
}: {
  color?: string;
  background?: string;
  children?: ReactNode;
}) {
  const text = safeColor(color);
  const fill = safeColor(background);

  return (
    <mark
      className={cn('rounded-sm', fill && 'px-0.5')}
      style={{
        // without a background it is coloured text, not a highlight
        backgroundColor: fill ? highlightBackground(fill) : 'transparent',
        color: text ?? 'inherit',
      }}
    >
      {children}
    </mark>
  );
}

function Align({ to, children }: { to?: string; children?: ReactNode }) {
  return (
    <div
      // A paragraph's own spacing. MDX drops the `<p>` around a line that is
      // nothing but a component -- which a coloured line is -- so without
      // this an aligned, coloured paragraph sat flush against its neighbours.
      // Where the `<p>` is there, its margin collapses into this one.
      className="my-[1.25em]"
      style={isTextAlign(to) ? { textAlign: to } : undefined}
    >
      {children}
    </div>
  );
}

/**
 * A picture that opens in the image viewer on a click: zoom, its caption, and
 * the page's other pictures beside it (see `Lightbox` around the page body).
 *
 * The viewer is given the picture this file already draws rather than
 * drawing its own: Fumadocs' would be `next/image`, with every problem the
 * comment on `Image` describes. A picture inside a link, marked by
 * `remarkLinkedImages`, is left as it is: it is the link's button.
 */
export function ZoomableImage(props: ComponentProps<'img'> & { 'data-linked'?: unknown }) {
  const { 'data-linked': linked, ...rest } = props;
  const picture = <Image {...rest} />;
  if (linked) return picture;

  const src = typeof rest.src === 'string' ? rest.src : '';
  if (!src) return picture;

  // the full size, where it is known, so the viewer opens at the right shape
  const size = assetSize(src);

  return (
    <ImageZoom
      src={src}
      alt={rest.alt ?? ''}
      title={rest.title}
      width={size?.width}
      height={size?.height}
    >
      {picture}
    </ImageZoom>
  );
}

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    img: Image,
    Callout,
    Tabs,
    Tab,
    Steps,
    Step,
    Accordions,
    Accordion,
    Files,
    Folder,
    File,
    TypeTable,
    Color,
    Underline,
    Highlight,
    Mark,
    Align,
    ...components,
  } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
