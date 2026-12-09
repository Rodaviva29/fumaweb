import { useId } from 'react';
import { cn } from '@/lib/cn';

/*
 * The pencil, drawn lying flat -- tip on the left, cap on the right, its axis
 * on y = 0 -- and turned 45 degrees onto a 256 square. A 60 degree point,
 * a body as long as 3.4 of its widths, a half-disc cap across a gap, and the
 * lead as a smaller copy of the point. The masters, with their flat and
 * outline versions, are in `.github/assets/brand/`.
 */
const TURN = 'translate(128 128) scale(1.24) translate(-89.69 89.69) rotate(-45)';
const BODY =
  'M10.5 -6.06L66.5 -38.39A12 12 0 0 1 72.5 -40L171 -40A8 8 0 0 1 179 -32L179 32A8 8 0 0 1 171 40L72.5 40A12 12 0 0 1 66.5 38.39L10.5 6.06A7 7 0 0 1 10.5 -6.06Z';
const LEAD =
  'M26.5 -2.6L54.5 -18.76A3 3 0 0 1 59 -16.17L59 16.17A3 3 0 0 1 54.5 18.76L26.5 2.6A3 3 0 0 1 26.5 -2.6Z';
const CAP =
  'M193 34.64L193 -34.64A5 5 0 0 1 198.71 -39.59A40 40 0 0 1 198.71 39.59A5 5 0 0 1 193 34.64Z';

/**
 * The brand mark: the pencil, filled.
 *
 * Drawn in `currentColor`, so it is the text's colour: dark on the light
 * theme, light on the dark one, where a fixed black would vanish. The sheen
 * on the body is the same colour, thinned.
 */
export function Logomark({ className }: { className?: string }) {
  // the navbar and the footer each draw one; a shared id would tie both to
  // whichever came first, and to nothing once that one is hidden
  const sheen = useId();

  return (
    <svg
      viewBox="0 0 256 256"
      aria-hidden="true"
      className={cn('size-7 shrink-0', className)}
    >
      <defs>
        <radialGradient id={sheen} gradientUnits="userSpaceOnUse" cx="84" cy="58" r="118">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.4" />
          <stop offset="0.7" stopColor="currentColor" />
        </radialGradient>
      </defs>
      <g transform={TURN}>
        <path fill={`url(#${sheen})`} fillRule="evenodd" d={BODY + LEAD} />
        <path fill="currentColor" d={CAP} />
      </g>
    </svg>
  );
}

/**
 * The pencil as an outline, for the editor's own chrome, where every other
 * icon is a line drawing. Cut for small sizes: a heavier line and a smaller
 * lead than the outline master, so it still reads at 20px.
 */
export function LogomarkOutline({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 256 256" aria-hidden="true" className={cn('size-5 shrink-0', className)}>
      <g transform="translate(128 128) scale(1.14) translate(-89.69 89.69) rotate(-45)">
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="17"
          strokeLinejoin="round"
          d="M10.5 -6.06L66.5 -38.39A12 12 0 0 1 72.5 -40L193 -40A40 40 0 0 1 193 40L72.5 40A12 12 0 0 1 66.5 38.39L10.5 6.06A7 7 0 0 1 10.5 -6.06ZM186 -40L186 40"
        />
        <path
          fill="currentColor"
          d="M32.91 -2.6L51.29 -13.21A3 3 0 0 1 55.79 -10.61L55.79 10.61A3 3 0 0 1 51.29 13.21L32.91 2.6A3 3 0 0 1 32.91 -2.6Z"
        />
      </g>
    </svg>
  );
}

/**
 * Mark plus wordmark, used in the navbar and the footer.
 *
 * `src` is the logo uploaded in Settings, which replaces the bundled mark. It
 * is sized by height alone, so a square icon and a wide wordmark both sit on
 * the bar's baseline without either being squashed into the other's shape --
 * and a wordmark can drop the name written beside it with `showName`.
 */
export function Logo({
  name,
  src,
  showName = true,
  className,
}: {
  name: string;
  src?: string;
  showName?: boolean;
  className?: string;
}) {
  // the name is the only thing left to show when there is no image
  const withName = showName || !src;

  return (
    <span className={cn('site-logo inline-flex items-center gap-2.5', className)}>
      {src ? (
        // a plain <img>: the file is whatever was uploaded, often an SVG
        <img
          src={src}
          // beside the written name the image is decoration; alone it is the name
          alt={withName ? '' : name}
          className="h-7 w-auto max-w-48 shrink-0 object-contain"
        />
      ) : (
        <Logomark />
      )}
      {withName ? (
        <span className="text-[1.05rem] font-bold tracking-[-0.03em]">{name}</span>
      ) : null}
    </span>
  );
}

/** The `Logo` props that come from the settings, for its three call sites. */
export function logoProps(site: { name: string; logo: string; showName: boolean }) {
  return { name: site.name, src: site.logo || undefined, showName: site.showName };
}
