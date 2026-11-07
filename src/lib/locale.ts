import { LOCALE_CODES, MAIN_LOCALE_SEGMENT, type Locale } from './shared';
import { readSiteConfig } from './site-config';

/**
 * Turn a `[lang]` segment into a configured locale, or nothing.
 *
 * `_` is the proxy's stand-in for "the main language", which only the server
 * can resolve -- see `MAIN_LOCALE_SEGMENT`. Anything else must be a language
 * that is actually published: a dynamic segment matches any word, and without
 * this check `/nonsense/docs` would render the site under a language that
 * does not exist. Returning `null` lets the route 404 instead.
 */
export function resolveLocale(segment: string | undefined): Locale | null {
  const { locales, defaultLocale } = readSiteConfig().i18n;
  if (!segment || segment === MAIN_LOCALE_SEGMENT) return defaultLocale;

  const known = (LOCALE_CODES as string[]).includes(segment);
  return known && locales.includes(segment as Locale) ? (segment as Locale) : null;
}

/**
 * The locale to pass to the source, or `undefined`.
 *
 * With one language the loader is built without i18n, and asking it for a
 * page *in a language* finds nothing -- the pages are not indexed by one.
 * Routes always carry the segment, so they go through here instead of
 * forwarding it blindly.
 */
export function sourceLocale(lang: string | null): string | undefined {
  return readSiteConfig().i18n.enabled && lang ? lang : undefined;
}
