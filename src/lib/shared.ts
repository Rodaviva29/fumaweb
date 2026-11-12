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

/**
 * The dark palettes Settings can choose between.
 *
 * Only the identifiers live here -- the colours themselves are CSS custom
 * properties in `src/app/global.css`, keyed off `data-dark-theme` on the
 * `<html>` element, and the labels are translated in `strings.ts`. Same
 * reason as `DEFAULT_FAVICON`: the Settings panel is a client component and
 * `site-config` is `server-only`.
 *
 * `default` is the palette the site has always had, and is deliberately the
 * empty-ish case: it sets no attribute, so the stylesheet's own `.dark`
 * block applies untouched.
 */
export const DARK_PRESETS = ['default', 'pokelx'] as const;

export type DarkPreset = (typeof DARK_PRESETS)[number];

export function isDarkPreset(value: unknown): value is DarkPreset {
  return typeof value === 'string' && (DARK_PRESETS as readonly string[]).includes(value);
}

/**
 * How a custom navbar link is drawn: as plain text beside the section links,
 * or as a button at the end of the bar -- outlined, or filled.
 */
export const NAV_LINK_STYLES = ['link', 'outline', 'solid'] as const;

export type NavLinkStyle = (typeof NAV_LINK_STYLES)[number];

export function isNavLinkStyle(value: unknown): value is NavLinkStyle {
  return typeof value === 'string' && (NAV_LINK_STYLES as readonly string[]).includes(value);
}

/**
 * Whether a link leaves the site: anything with a scheme (`https:`, `mailto:`)
 * or a protocol-relative `//host`. Those open in a new tab and skip the
 * router; `/docs` and `#anchor` do not.
 */
export function isExternalUrl(url: string): boolean {
  return /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url);
}

/**
 * Written in the footer's credit text where a heart should be drawn:
 * `Desenhado com muito {heart} por Drop Studios`.
 *
 * A token rather than the emoji, because the heart is an icon the site
 * colours -- grey at rest, the accent while the line is hovered -- and an
 * emoji is a picture that takes no colour at all.
 */
export const HEART_TOKEN = '{heart}';

/**
 * Wikis the Magic Import offers as one click, so the common case is not a
 * URL somebody has to remember.
 *
 * Nothing is special-cased about them: each is read through `/llms.txt` like
 * any other address typed into the field. They are here because they are the
 * two this site is assembled from.
 */
export const WIKI_PRESETS = [
  { id: 'dropmc', url: 'https://wiki.dropmc.gg' },
  { id: 'pokelx', url: 'https://wiki.pokelx.com' },
] as const;

export type WikiPresetId = (typeof WIKI_PRESETS)[number]['id'];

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
