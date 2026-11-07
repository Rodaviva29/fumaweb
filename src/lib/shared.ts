import { createGetUrl } from 'fumadocs-core/source';

/**
 * Route constants.
 *
 * These are deliberately static: `src/proxy.ts` imports them and runs in the
 * Edge runtime, where the filesystem-backed `site-config` module cannot. Names,
 * links and repository settings are configurable and live there instead.
 */

/**
 * The `[lang]` segment that means "whichever language is configured as the
 * main one".
 *
 * The proxy rewrites unprefixed paths onto it -- `/docs/intro` becomes
 * `/_/docs/intro` internally -- and the route resolves it against the config.
 * The indirection exists because the proxy runs in the Edge runtime, where
 * the filesystem-backed config cannot be read: with a constant here, the main
 * language is free to change without the proxy ever needing to know it.
 *
 * It never appears in a URL: the rewrite is internal, not a redirect.
 */
export const MAIN_LOCALE_SEGMENT = '_';

/** The language used when none is configured, and the initial setting. */
export const FALLBACK_LOCALE = 'en';

/**
 * Every language the editor can publish.
 *
 * A fixed catalogue rather than free text: each needs a label for the
 * switcher and a `lang` attribute, and an unknown code would silently
 * produce pages nothing can read. It lives here so the Edge proxy and the
 * editor's client components can both see it.
 */
export const LOCALES = [
  { code: 'en', label: 'English' },
  { code: 'pt-br', label: 'Português (Brasil)' },
] as const;

export type Locale = (typeof LOCALES)[number]['code'];

export const LOCALE_CODES = LOCALES.map((locale) => locale.code) as Locale[];

export const LOCALE_PREFIXES = LOCALE_CODES;

export function localeLabel(code: string): string {
  return LOCALES.find((locale) => locale.code === code)?.label ?? code;
}

/**
 * The language a URL is written in, read from its first segment.
 *
 * The main language owns the bare URLs, so a path with no known prefix is in
 * it. Client components use this where the server would read `params.lang`:
 * the language switcher, and the search dialog, which Fumadocs renders beside
 * the page rather than inside it and so has no params of its own.
 */
export function localeFromPath(
  pathname: string,
  locales: readonly string[],
  defaultLocale: string,
): string {
  const segment = pathname.split('/')[1] ?? '';

  return locales.includes(segment) ? segment : defaultLocale;
}

/**
 * The bundled browser icon, used when none is configured.
 *
 * Here rather than in `site-config`, which is `server-only`: the editor's
 * Settings panel is a client component and needs it to preview the default.
 */
export const DEFAULT_FAVICON = '/icon.svg';

export const docsRoute = '/docs';
export const docsImageRoute = '/og/docs';

/** The link preview image for every page that is not a docs page. */
export const siteImageRoute = '/og/site.png';
export const docsContentRoute = '/llms.mdx/docs';

const getContentUrl = createGetUrl(docsContentRoute);

export function getPageMarkdownUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, 'content.md'];

  return { segments, url: getContentUrl(segments, page.locale) };
}

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, 'image.png'];

  return { segments, url: getImageUrl(segments, page.locale) };
}
