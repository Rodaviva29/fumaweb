import { cn } from '@/lib/cn';

/**
 * The brand mark.
 *
 * Filled from `--color-fd-primary` rather than fixed hex values, so the accent
 * colour set in the editor's Settings panel drives the logo too.
 */
export function Logomark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn('size-7 shrink-0', className)}
    >
      <rect width="32" height="32" rx="9" style={{ fill: 'var(--color-fd-primary)' }} />
      {/* a hairline so the mark keeps its edge on a dark background */}
      <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" stroke="#fff" strokeOpacity="0.2" />
      <path
        d="M8.5 10.2c1.9-.9 3.9-1.3 6-1.1.7.1 1.2.6 1.2 1.3v11c0 .5-.5.8-.9.6-1.8-.7-3.7-1-5.7-.8-.6 0-1.1-.4-1.1-1V11c0-.3.2-.6.5-.8Z"
        fill="#fff"
      />
      <path
        d="M23.5 10.2c-1.9-.9-3.9-1.3-6-1.1-.7.1-1.2.6-1.2 1.3v11c0 .5.5.8.9.6 1.8-.7 3.7-1 5.7-.8.6 0 1.1-.4 1.1-1V11c0-.3-.2-.6-.5-.8Z"
        fill="#fff"
        fillOpacity="0.55"
      />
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
