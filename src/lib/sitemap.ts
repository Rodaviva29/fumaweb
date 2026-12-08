import path from 'node:path';
import type { MetadataRoute } from 'next';

/**
 * The entries of `/sitemap.xml`, from the pages the public may read.
 *
 * No imports beyond `path` and a type, so a test can call it without a server
 * or a content directory: the route in `src/app/sitemap.ts` reads the source
 * and the settings and hands them in.
 */

/** A page as the source gives it, reduced to what an entry needs. */
export interface SitemapPage {
  /** Its address on the site, as the source built it: `/docs/guides/intro`, `/en/guides/intro`. */
  url: string;
  slugs: string[];
  /** The key it is stored under, the same in every language: `guides/intro.mdx`. */
  path: string;
  /** The file it was read from: `.../guides/intro.en.mdx` for a translation. */
  absolutePath?: string;
  locale?: string;
}

export interface SitemapOptions {
  /** The site's address; every entry is made absolute against it. */
  origin: URL;
  pages: SitemapPage[];
  i18n: { enabled: boolean; defaultLocale: string; locales: string[] };
  /**
   * Whether `/` shows the home page. Not when Settings sends it elsewhere,
   * and not when the docs are served at the root without keeping the home
   * page: then `/` is the docs index, which is among `pages` already.
   */
  hasHome: boolean;
  /** When a page was last changed, in milliseconds; `null` leaves it undated. */
  updatedAt: (page: SitemapPage) => number | null;
}

/**
 * Whether the page was written in its own language, rather than standing in
 * for an untranslated one.
 *
 * An untranslated page still answers in every language -- the main one's file
 * is laid under each of them -- but listed there it is the same text under a
 * second address, which a search engine reads as duplicate content. The
 * source stores a translation under its main page's key, so a file whose name
 * differs from the key (`intro.en.mdx` under `intro.mdx`) is one.
 */
function isTranslation(page: SitemapPage): boolean {
  if (!page.absolutePath) return false;

  return path.basename(page.absolutePath) !== path.posix.basename(page.path);
}

export function sitemapEntries(options: SitemapOptions): MetadataRoute.Sitemap {
  const { origin, i18n, hasHome, updatedAt } = options;
  const absolute = (url: string) => new URL(url, origin).toString();

  // With one language the pages carry no locale worth reading, and nothing
  // has an alternate.
  const localeOf = (page: SitemapPage) => (i18n.enabled ? (page.locale ?? i18n.defaultLocale) : '');
  const isMain = (locale: string) => !i18n.enabled || locale === i18n.defaultLocale;

  // One page per address. Two can share one: while the home page keeps `/`
  // and the index address names a page (`informations/faq`), the index file
  // answers there too -- but it is that page the route shows, so it wins.
  const byUrl = new Map<string, SitemapPage>();
  for (const page of options.pages) {
    if (!isMain(localeOf(page)) && !isTranslation(page)) continue;

    const taken = byUrl.get(page.url);
    if (taken && taken.slugs.length > 0) continue;
    byUrl.set(page.url, page);
  }

  // Each page's versions, by language: what its `hreflang` alternates are.
  const versions = new Map<string, Map<string, string>>();
  for (const page of byUrl.values()) {
    const key = page.slugs.join('/');
    let languages = versions.get(key);
    if (!languages) versions.set(key, (languages = new Map()));
    languages.set(localeOf(page), absolute(page.url));
  }

  /**
   * Every version of the page, itself included, and the main language's as
   * the one for a reader whose language is none of them. Nothing for a page
   * that exists in one language only.
   */
  const alternatesOf = (
    languages: Map<string, string> | undefined,
  ): MetadataRoute.Sitemap[number]['alternates'] => {
    if (!languages || languages.size < 2) return undefined;

    const links: Record<string, string> = Object.fromEntries(languages);
    const main = languages.get(i18n.defaultLocale);
    if (main) links['x-default'] = main;

    return { languages: links };
  };

  const entries: MetadataRoute.Sitemap = [];

  if (hasHome) {
    // the main language keeps the bare `/`; every other one has its prefix
    const locales = i18n.enabled ? i18n.locales : [''];
    const homes = new Map(
      locales.map((locale) => [locale, absolute(isMain(locale) ? '/' : `/${locale}`)]),
    );

    for (const url of homes.values()) {
      entries.push({ url, alternates: alternatesOf(homes) });
    }
  }

  for (const page of byUrl.values()) {
    const changed = updatedAt(page);

    entries.push({
      url: absolute(page.url),
      ...(changed !== null ? { lastModified: new Date(changed) } : {}),
      alternates: alternatesOf(versions.get(page.slugs.join('/'))),
    });
  }

  return entries;
}
