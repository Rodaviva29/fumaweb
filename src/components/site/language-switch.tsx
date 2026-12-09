'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Languages } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { localeFromPath } from '@/lib/shared';
import { useSlidingThumb } from '@/lib/use-sliding-thumb';

/**
 * Switch language without leaving the page.
 *
 * The same page in another language is the same path under a different
 * prefix, so the switch rewrites the prefix rather than sending everyone back
 * to the home page. The default language owns the bare URLs, so switching to
 * it removes the prefix instead of adding one.
 *
 * The highlight slides to the language clicked as soon as it is clicked,
 * rather than once the other page has arrived, so the switch answers at once
 * however long the page takes. The page in the other language brings a
 * navbar, and a switch, of its own; that one carries the slide on from where
 * this one's highlight had got to.
 */
export function LanguageSwitch({
  locales,
  defaultLocale,
  labels,
  className,
}: {
  locales: string[];
  defaultLocale: string;
  labels: Record<string, string>;
  className?: string;
}) {
  const pathname = usePathname() || '/';

  const current = localeFromPath(pathname, locales, defaultLocale);

  // The language clicked, for the page it was clicked on: once the address
  // changes it is the address that says which language this is.
  const [clicked, setClicked] = useState<{ locale: string; on: string } | null>(null);
  const shown = clicked?.on === pathname ? clicked.locale : current;

  const { ref, thumbRef, style, ready } = useSlidingThumb<HTMLDivElement>(shown, {
    handOff: 'language-switch',
  });

  /** The path with its locale prefix stripped, e.g. `/docs/intro`. */
  const bare =
    current === defaultLocale
      ? pathname.replace(new RegExp(`^/${defaultLocale}(?=/|$)`), '') || '/'
      : pathname.slice(`/${current}`.length) || '/';

  const hrefFor = (locale: string) =>
    locale === defaultLocale ? bare : `/${locale}${bare === '/' ? '' : bare}`;

  return (
    // Sized to its buttons. As a block it stretched across the mobile menu,
    // where the bar's items stack, and left its two buttons stranded at one
    // end of an outline as wide as the screen.
    <div
      ref={ref}
      className={cn(
        'relative isolate inline-flex w-fit shrink-0 items-center gap-0.5 self-start rounded-full border border-fd-border p-0.5 md:me-1.5 md:self-auto',
        className,
      )}
    >
      <span
        ref={thumbRef}
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-0 left-0 -z-10 rounded-full bg-fd-primary shadow-sm motion-reduce:transition-none',
          !ready && 'hidden',
        )}
        style={style}
      />
      <Languages className="ms-1.5 size-3.5 shrink-0 text-fd-muted-foreground" aria-hidden="true" />
      {locales.map((locale) => {
        const active = locale === shown;

        return (
          <Link
            key={locale}
            href={hrefFor(locale)}
            hrefLang={locale}
            data-thumb={locale}
            aria-current={locale === current ? 'true' : undefined}
            title={labels[locale] ?? locale}
            onClick={(event) => {
              // a click that opens a new tab leaves this page where it is
              const elsewhere =
                event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
              if (locale !== current && !elsewhere) setClicked({ locale, on: pathname });
            }}
            className={cn(
              // As tall as the bar's other controls -- the search field, the
              // theme toggle, the button links -- at every width: the compact
              // size it once had beside the navbar left it the odd one out.
              'rounded-full px-2.5 py-1 text-sm font-medium transition-colors duration-300',
              active
                ? // until the thumb is measured, the option paints it itself
                  cn('text-fd-primary-foreground', !ready && 'bg-fd-primary')
                : 'text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground',
            )}
          >
            {locale.toUpperCase()}
          </Link>
        );
      })}
    </div>
  );
}
