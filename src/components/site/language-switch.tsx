'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Languages } from 'lucide-react';
import { cn } from '@/lib/cn';
import { localeFromPath } from '@/lib/shared';

/**
 * Switch language without leaving the page.
 *
 * The same page in another language is the same path under a different
 * prefix, so the switch rewrites the prefix rather than sending everyone back
 * to the home page. The default language owns the bare URLs, so switching to
 * it removes the prefix instead of adding one.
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
      className={cn(
        'inline-flex w-fit shrink-0 items-center gap-0.5 self-start rounded-full border border-fd-border p-0.5 md:me-1.5 md:self-auto',
        className,
      )}
    >
      <Languages className="ms-1.5 size-3.5 shrink-0 text-fd-muted-foreground" aria-hidden="true" />
      {locales.map((locale) => (
        <Link
          key={locale}
          href={hrefFor(locale)}
          hrefLang={locale}
          aria-current={locale === current ? 'true' : undefined}
          title={labels[locale] ?? locale}
          className={cn(
            // As tall as the bar's other controls -- the search field, the
            // theme toggle, the button links -- at every width: the compact
            // size it once had beside the navbar left it the odd one out.
            'rounded-full px-2.5 py-1 text-sm font-medium transition-colors',
            locale === current
              ? 'bg-fd-primary text-fd-primary-foreground'
              : 'text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground',
          )}
        >
          {locale.toUpperCase()}
        </Link>
      ))}
    </div>
  );
}
