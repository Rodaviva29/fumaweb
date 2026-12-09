'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, House, SearchX } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { LOCALE_CODES } from '@/lib/shared';
import { strings } from '@/lib/strings';
import { HeroSearch } from './hero-search';

export interface NotFoundSection {
  id: string;
  title: ReactNode;
  url: string;
}

/**
 * The 404 screen.
 *
 * A client component for one reason: the language. `not-found.tsx` sits above
 * `[lang]` -- it has to, because it also answers URLs that match no route at
 * all -- and a not-found file is given no params, so the server cannot tell
 * whether `/pt-br/docs/gone` was asked for in Portuguese. This reads the
 * prefix off the URL instead, the same way the search dialog does and for the
 * same reason; see `components/site/search-dialog.tsx`.
 *
 * The site's own chrome, its sections and its settings all stay on the
 * server; what crosses the boundary is the main language and a handful of
 * links.
 */
export function NotFoundScreen({
  defaultLocale,
  sections,
  searchLabels,
}: {
  defaultLocale: string;
  sections: NotFoundSection[];
  /** "Search" in each of the site's languages, as Settings has it. */
  searchLabels: Record<string, string>;
}) {
  const prefix = (usePathname() || '/').split('/')[1] ?? '';
  const locale = (LOCALE_CODES as readonly string[]).includes(prefix) ? prefix : defaultLocale;
  const t = strings(locale);

  return (
    // The hero's shape, because that is what this page is: a title page for a
    // dead end. Same ruled column, same background, same scale of type -- so
    // a visitor who lands here is plainly still on this site rather than on
    // the browser's own error page.
    // the id is for the 404's custom CSS
    <section id="not-found" className="wiki-hero relative flex-1 border-b border-fd-border">
      {/* The ruled column, as on the home page: two hairlines at the
          content's own edges, marking where the column is. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex justify-center">
        <div className="h-full w-full max-w-6xl border-x border-fd-border" />
      </div>

      <div className="relative mx-auto w-full max-w-6xl px-6 py-16 text-center lg:py-24">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-fd-primary/10 text-fd-primary">
          <SearchX className="size-6" />
        </span>

        {/* The status code, set as the display type and hidden from readers
            who are not looking at it: the heading below already says what
            happened, and the response itself carries the real 404. A number
            nobody has to read is free to be this large. */}
        <p
          aria-hidden="true"
          className="mt-8 text-6xl leading-none font-bold tracking-[-0.05em] tabular-nums text-fd-muted-foreground/25 sm:text-7xl lg:text-8xl"
        >
          404
        </p>

        <h1 className="mx-auto mt-6 max-w-2xl text-3xl leading-[1.1] font-semibold tracking-[-0.03em] text-balance sm:text-4xl">
          {t.notFound.heading}
        </h1>

        <p className="mx-auto mt-4 max-w-lg leading-7 text-fd-muted-foreground text-balance">
          {t.notFound.body}
        </p>

        <RequestedPath label={t.notFound.requested} />

        {/* One primary action and the search, which is the same pair the hero
            offers -- and search is the better of the two here, since the
            reader arrived with a page in mind. */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-fd-foreground px-5 text-sm font-medium text-fd-background transition-opacity hover:opacity-90"
          >
            <House className="size-4" />
            {t.notFound.ctaHome}
          </Link>

          <HeroSearch placeholder={searchLabels[prefix] ?? searchLabels[defaultLocale] ?? t.home.searchPlaceholder} />
        </div>

        {sections.length > 0 ? (
          <nav aria-label={t.notFound.sections} className="mt-14 border-t border-fd-border pt-10">
            <p className="text-sm font-semibold text-fd-muted-foreground">
              {t.notFound.sections}
            </p>

            <div
              className={cn(
                'mx-auto mt-5 grid max-w-3xl gap-3 sm:grid-cols-2',
                sections.length >= 3 && 'lg:grid-cols-3',
              )}
            >
              {sections.map((section) => (
                <Link
                  key={section.id}
                  href={section.url}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-fd-border bg-fd-card px-4 py-3 text-start text-sm font-medium transition-colors hover:border-fd-primary/40 hover:bg-fd-accent/30"
                >
                  <span className="truncate">{section.title}</span>
                  <ArrowRight className="size-4 shrink-0 text-fd-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </Link>
              ))}
            </div>
          </nav>
        ) : null}
      </div>
    </section>
  );
}

/**
 * The address that was actually asked for, quoted back.
 *
 * Read after mounting rather than from `usePathname`, because on the server
 * that hook can see the *rewritten* path: the proxy maps `/docs/x` onto the
 * internal `/_/docs/x`, and `_` is a segment no visitor ever typed and should
 * never be shown one. `window.location` is the URL in the address bar, which
 * is the only version worth quoting -- and reading it after hydration keeps
 * the two renders from disagreeing.
 */
function RequestedPath({ label }: { label: string }) {
  const [path, setPath] = useState<string | null>(null);

  useEffect(() => {
    setPath(window.location.pathname + window.location.search);
  }, []);

  if (!path) return null;

  return (
    <p className="mx-auto mt-6 flex max-w-xl flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-fd-muted-foreground">
      {label}
      <code className="max-w-full rounded-md border border-fd-border bg-fd-muted px-2 py-1 font-mono text-xs break-all">
        {path}
      </code>
    </p>
  );
}
