import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ArrowRight, ArrowUpRight, BookOpen, FileText, LifeBuoy } from 'lucide-react';
import { CustomCss } from '@/components/site/custom-css';
import { HeroSearch } from '@/components/site/hero-search';
import { maintenanceHidesContent } from '@/components/site/maintenance';
import { siteStrings } from '@/lib/interface-text';
import { resolveLocale } from '@/lib/locale';
import { cn } from '@/lib/cn';
import {
  isSectionHidden,
  readSiteConfig,
  startUrlFor,
  textFor,
  type SiteConfig,
} from '@/lib/site-config';
import { formatUpdatedAt } from '@/lib/page-meta';
import type { Strings } from '@/lib/strings';
import { MAIN_LOCALE_SEGMENT, isExternalUrl } from '@/lib/shared';
import {
  getPopularPages,
  getRecentPages,
  getWikiFolders,
  getWikiSections,
  type WikiCard,
  type WikiSection,
} from '@/lib/wiki';

// Built from the same files the editor writes, so it is rendered per request
// like the docs pages rather than frozen at build time.
export const dynamic = 'force-dynamic';

export default async function HomePage(props: PageProps<'/[lang]'>) {
  // during maintenance the layout shows a notice instead; returning nothing
  // keeps this page's content out of the payload as well as off the screen
  if (await maintenanceHidesContent()) return null;

  // kept, not just handed to `strings`: the dates below are formatted in it
  const lang = resolveLocale((await props.params).lang);
  // `[lang]` is a top-level dynamic segment, so it matches any single word:
  // without this, `/nonsense` would answer 200 with the home page, and so
  // would the `/404` the proxy rewrites its internal segment onto. An
  // unresolved segment is not a language; see `resolveLocale`.
  if (!lang) notFound();
  // with what Settings gives for this language over the built-in words
  const t = siteStrings(lang);
  const config = readSiteConfig();

  // `/` can be pointed somewhere else in Settings -- a site that is only its
  // docs has no use for a front page. A path keeps the language it was asked
  // in, so `/en` lands on `/en/docs` rather than on the main language's.
  if (config.home.redirect) {
    redirect(inLanguage(config.home.redirect, lang, config));
  }

  const startUrl = inLanguage(startUrlFor(config), lang, config);
  const { home } = config;
  const startLabel = textFor(home.startLabel, lang) || t.home.ctaStart;
  // one await, not three: they each read the same loader output
  const [sections, folders, recent, popular] = await Promise.all([
    getWikiSections(lang),
    getWikiFolders(lang),
    getRecentPages(5, lang),
    getPopularPages(4, lang),
  ]);

  // Which parts appear is a setting (Settings > Home page). The sections are
  // filtered here, after the tree is read, so a folder switched off stays in
  // the navbar and the docs -- it only leaves this page.
  //
  // With "top-level folders only" the bands collapse into one: a card per
  // folder, minus the hidden ones, and no band at all once none are left.
  const folderCards = folders.cards.filter(
    (_, index) => !isSectionHidden(config, folders.ids[index]),
  );
  const visibleSections = !home.showSections
    ? []
    : !home.foldersOnly
      ? sections.filter((section) => !isSectionHidden(config, section.id))
      : folderCards.length > 0
        ? [{ ...folders, cards: folderCards }]
        : [];

  return (
    // The wrapper gives the home page's custom CSS something to aim at. It
    // is an ordinary block, not `display: contents`: that was tried, and after
    // a switch from dark to light the headings and the hero's rule kept the
    // dark theme's colours -- what the box-less element passes down was not
    // being recomputed. The layout's column stretches a block to full width
    // just as it did the two children, so nothing else changes.
    <div id="home">
      <CustomCss css={home.css} />

      <Hero
        name={config.site.name}
        description={config.site.description}
        popular={home.showPopular ? popular : []}
        startUrl={startUrl}
        startLabel={startLabel}
        t={t}
      />

      <div className="mx-auto w-full max-w-6xl px-6">
        {visibleSections.map((section) => (
          <Section key={section.id} section={section} t={t} />
        ))}

        {home.showRecent && recent.length > 0 ? (
          <section id="home-recent" className="py-14">
            <h2 className="text-[1.75rem] font-bold tracking-[-0.03em]">{t.home.recentHeading}</h2>
            <p className="mt-2 text-fd-muted-foreground">
              {t.home.recentHint}
            </p>

            <ul className="mt-8 overflow-hidden rounded-xl border border-fd-border bg-fd-card">
              {recent.map((page) => (
                <li
                  key={page.url}
                  className="border-b border-fd-border last:border-b-0"
                >
                  <Link
                    href={page.url}
                    className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-fd-accent/40"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-fd-primary/10 text-fd-primary">
                      <FileText className="size-4" />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{page.title}</span>
                      <span className="block truncate text-sm text-fd-muted-foreground">
                        {page.section}
                      </span>
                    </span>

                    {page.updatedAt ? (
                      <time
                        dateTime={new Date(page.updatedAt).toISOString()}
                        className="hidden shrink-0 text-sm text-fd-muted-foreground sm:block"
                      >
                        {formatUpdatedAt(page.updatedAt, lang)}
                      </time>
                    ) : null}

                    <ArrowRight className="size-4 shrink-0 text-fd-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {home.showHelp ? (
          <HelpCta
            heading={textFor(home.helpHeading, lang) || t.home.ctaHeading}
            body={textFor(home.helpBody, lang) || t.home.ctaBody}
            helpUrl={inLanguage(home.helpUrl || config.navigation.githubUrl, lang, config)}
            helpLabel={textFor(home.helpLabel, lang) || t.home.ctaIssue}
            startUrl={home.helpActionUrl ? inLanguage(home.helpActionUrl, lang, config) : startUrl}
            startLabel={textFor(home.helpActionLabel, lang) || startLabel}
          />
        ) : null}
      </div>
    </div>
  );
}

/**
 * A path on this site as a reader of `lang` should follow it.
 *
 * Settings hold one address, written the way the main language reaches it --
 * `/docs`. Followed as-is from the English home page it lands on the main
 * language's docs, so every other language gets its prefix. Full URLs, and
 * paths already carrying a language, are left alone.
 */
function inLanguage(url: string, lang: string, config: SiteConfig): string {
  if (!url.startsWith('/') || isExternalUrl(url) || lang === config.i18n.defaultLocale) return url;

  const first = url.split('/')[1] ?? '';
  if ((config.i18n.locales as string[]).includes(first)) return url;

  return `/${lang}${url === '/' ? '' : url}`;
}

function Hero({
  name,
  description,
  popular,
  startUrl,
  startLabel,
  t,
}: {
  name: string;
  description: string;
  popular: { title: React.ReactNode; url: string }[];
  startUrl: string;
  startLabel: string;
  t: Strings;
}) {
  return (
    // The title page of a manual: the site's own name, the one line it uses
    // to describe itself, and the instrument for finding a page. The name is
    // the heading rather than a stock question, so the largest words on the
    // page are always this site's and never a line that would fit any other.
    <section id="home-hero" className="wiki-hero relative border-b border-fd-border">
      {/* The ruled column. Two hairlines at the content's own edges, running
          the full height behind everything, so the page reads as drawn on a
          sheet rather than floating in white. Decoration that measures
          something is still structure; it marks where the column is. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex justify-center">
        <div className="h-full w-full max-w-6xl border-x border-fd-border" />
      </div>

      <div className="relative mx-auto w-full max-w-6xl px-6 py-16 text-center lg:py-24">
        <h1 className="mx-auto max-w-3xl text-4xl leading-[1.08] font-semibold tracking-[-0.03em] text-balance sm:text-5xl lg:text-[3.5rem]">
          {name}
        </h1>

        <p className="mx-auto mt-5 max-w-lg leading-7 text-fd-muted-foreground text-balance">
          {description}
        </p>

        {/* One primary action and one secondary, which is all a hero gets. */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={startUrl}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-fd-foreground px-5 text-sm font-medium text-fd-background transition-opacity hover:opacity-90"
          >
            {startLabel}
            <ArrowRight className="size-4" />
          </Link>

          <HeroSearch placeholder={t.home.searchPlaceholder} />
        </div>

        {popular.length > 0 ? (
          <nav
            aria-label={t.home.popular}
            className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm"
          >
            {popular.map((page) => (
              <Link
                key={page.url}
                href={page.url}
                className="text-fd-muted-foreground underline-offset-4 hover:text-fd-foreground hover:underline"
              >
                {page.title}
              </Link>
            ))}
          </nav>
        ) : null}
      </div>
    </section>
  );
}

function Section({ section, t }: { section: WikiSection; t: Strings }) {
  return (
    <section
      data-section={section.id}
      className="home-section border-b border-fd-border py-14 last-of-type:border-b-0"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-[1.75rem] font-bold tracking-[-0.03em]">{section.title}</h2>
          {section.description ? (
            <p className="mt-2 max-w-2xl text-fd-muted-foreground">{section.description}</p>
          ) : null}
        </div>

        {section.url ? (
          <Link
            href={section.url}
            className="group inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-fd-primary"
          >
            {t.home.browseAll}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        ) : null}
      </div>

      {/* a section with one or two cards should not leave a third of the row
          empty, so the third column only appears once there is content for it */}
      <div
        className={cn(
          'mt-8 grid gap-4 sm:grid-cols-2',
          section.cards.length >= 3 && 'lg:grid-cols-3',
        )}
      >
        {section.cards.map((card) => (
          <Card key={card.url} card={card} t={t} />
        ))}
      </div>
    </section>
  );
}

function Card({ card, t }: { card: WikiCard; t: Strings }) {
  return (
    <Link
      href={card.url}
      className="group flex flex-col rounded-xl border border-fd-border bg-fd-card p-6 transition-colors hover:border-fd-primary/40 hover:bg-fd-accent/30"
    >
      <div className="flex items-start justify-between">
        <span className="grid size-10 place-items-center rounded-xl bg-fd-primary/10 text-fd-primary [&_svg]:size-5">
          {card.icon ?? <BookOpen className="size-5" />}
        </span>
        <ArrowUpRight className="size-4 text-fd-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </div>

      <h3 className="mt-5 text-lg font-semibold tracking-[-0.01em]">{card.title}</h3>
      {card.description ? (
        <p className="mt-2 text-sm leading-6 text-fd-muted-foreground">{card.description}</p>
      ) : null}

      <span className="mt-5 inline-flex items-center gap-2 text-sm text-fd-muted-foreground">
        <FileText className="size-4" />
        {t.home.articles(card.articles)}
      </span>
    </Link>
  );
}

function HelpCta({
  heading,
  body,
  helpUrl,
  helpLabel,
  startUrl,
  startLabel,
}: {
  heading: string;
  body: string;
  /** The first button: the configured link, or the repository. May be empty. */
  helpUrl: string;
  helpLabel: string;
  /** The second button: the panel's own action, or the hero's main button. */
  startUrl: string;
  startLabel: string;
}) {
  return (
    <section id="home-help" className="py-14">
      <div className="wiki-cta flex flex-col gap-6 rounded-2xl border border-fd-border p-8 md:flex-row md:items-center md:gap-8">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-fd-primary/10 text-fd-primary">
          <LifeBuoy className="size-5" />
        </span>

        <div className="flex-1">
          <h2 className="text-xl font-bold tracking-[-0.02em]">{heading}</h2>
          <p className="mt-1.5 text-fd-muted-foreground">
            {body}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-3">
          {helpUrl ? (
            <a
              href={helpUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-fd-primary px-4 py-2.5 text-sm font-medium text-fd-primary-foreground transition-opacity hover:opacity-90"
            >
              {helpLabel}
              <ArrowUpRight className="size-4" />
            </a>
          ) : null}

          {/* The editor is a tool for whoever maintains the wiki, not an
              action to offer a reader, so it is reached from the navbar and
              the footer rather than from here. With no repository set this
              is the panel's only button, so it takes the filled treatment
              instead of leaving the panel without a primary action. */}
          <Link
            href={startUrl}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-medium',
              helpUrl
                ? 'border border-fd-border bg-fd-card transition-colors hover:bg-fd-accent'
                : 'bg-fd-primary text-fd-primary-foreground transition-opacity hover:opacity-90',
            )}
          >
            {startLabel}
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/**
 * No metadata of its own -- the root layout already describes the site, and
 * this page *is* its front page, so an empty object leaves that in place.
 *
 * It exists for the `notFound()`: metadata is resolved separately from the
 * page, and whichever of the two rejects the request first is what decides
 * the tab name. Without the check here, `/nonsense` would 404 under the home
 * page's title instead of the 404 page's. The docs route pairs the same two.
 */
export async function generateMetadata(props: PageProps<'/[lang]'>): Promise<Metadata> {
  if (!resolveLocale((await props.params).lang)) notFound();

  return {};
}

export function generateStaticParams() {
  // plus the stand-in segment the proxy rewrites `/` onto
  return [
    { lang: MAIN_LOCALE_SEGMENT },
    ...readSiteConfig().i18n.locales.map((lang) => ({ lang })),
  ];
}
