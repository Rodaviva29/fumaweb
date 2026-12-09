import { HomeLayout } from 'fumadocs-ui/layouts/home';
import type { Metadata } from 'next';
import { CustomCss } from '@/components/site/custom-css';
import { MaintenanceGate } from '@/components/site/maintenance';
import { NotFoundScreen, type NotFoundSection } from '@/components/site/not-found-screen';
import { SiteFooter } from '@/components/site/site-footer';
import { siteStrings } from '@/lib/interface-text';
import { baseOptions } from '@/lib/layout.shared';
import { readSiteConfig } from '@/lib/site-config';
import { strings } from '@/lib/strings';
import { getWikiSections } from '@/lib/wiki';

/**
 * The site's 404.
 *
 * One file covers every way of arriving here: a URL that matches no route at
 * all, the `notFound()` a docs page throws when the slug has no file, and the
 * `/404` the proxy rewrites the internal `_` segment onto. Next renders the
 * nearest `not-found` above the failure, and this is the only one, so there is
 * no second copy of the page to keep in step.
 *
 * It renders inside the root layout but *not* inside `[lang]/(home)/layout`,
 * which is where the navbar and footer normally come from -- an unmatched URL
 * never reaches a layout under `[lang]`. So the chrome is restacked here, out
 * of the same `baseOptions` the rest of the site is built from. Without it
 * this page would be the one screen on the site with no way off it but the
 * back button.
 *
 * The number of sections is capped: this is a signpost, not a sitemap.
 */
export const dynamic = 'force-dynamic';

const MAX_SECTIONS = 6;

export function generateMetadata(): Metadata {
  const { i18n } = readSiteConfig();

  // Next injects `noindex` itself on a 404 response, so the only thing left
  // to set is the tab name -- which the root layout's template completes with
  // the site's own.
  return { title: strings(i18n.defaultLocale).notFound.title };
}

export default async function NotFound() {
  const config = readSiteConfig();
  const [base, wikiSections] = await Promise.all([baseOptions(), getWikiSections()]);

  const sections: NotFoundSection[] = wikiSections
    .filter((section) => section.url)
    .slice(0, MAX_SECTIONS)
    .map((section) => ({
      id: section.id,
      title: section.title,
      url: section.url as string,
    }));

  return (
    // The gate, as on every other page of the site: with maintenance on, a
    // mistyped address should show the notice rather than a 404 wearing the
    // navbar and footer -- which between them would list the section and page
    // titles the notice exists to withhold.
    <MaintenanceGate>
      <HomeLayout {...base} className="flex-1">
        {/* inside the gate: during maintenance the notice replaces this page,
            and its own CSS is the one that should apply */}
        <CustomCss css={config.notFound.css} />
        <NotFoundScreen
          defaultLocale={config.i18n.defaultLocale}
          sections={sections}
          // per language, with what Settings gives: the screen picks by URL
          searchLabels={Object.fromEntries(
            config.i18n.locales.map((code) => [code, siteStrings(code).home.searchPlaceholder]),
          )}
        />
      </HomeLayout>

      {/* The footer's own words stay in the main language: it is a server
          component reading the content tree, so it cannot be handed a
          language only the browser knows. The root layout settles for the
          same compromise on `<html lang>`, and for the same reason. */}
      <SiteFooter locale={config.i18n.defaultLocale} />
    </MaintenanceGate>
  );
}
