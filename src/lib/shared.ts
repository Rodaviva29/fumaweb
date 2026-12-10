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
 * The languages the site's own interface is written in -- "Search", "On
 * this page", the editor -- and their names.
 *
 * Not the limit on what can be published: Settings can add any other
 * language (`i18n.labels` holds its name), whose pages are its own and whose
 * interface falls back to English. It lives here so the editor's client
 * components can see it too.
 */
export const LOCALES = [
  { code: 'en', label: 'English' },
  { code: 'pt-br', label: 'Português (Brasil)' },
] as const;

/** A language code: one of `LOCALES`, or one added in Settings. */
export type Locale = string;

/** The languages with interface text of their own. */
export const LOCALE_CODES: string[] = LOCALES.map((locale) => locale.code);

/**
 * First path segments a language may not take, because a route already has
 * them: `/api/...` and `/og/...` would stop answering.
 */
const RESERVED_SEGMENTS = new Set(['api', 'og', 'docs', MAIN_LOCALE_SEGMENT]);

/**
 * Whether `value` can name a language: `es`, `fr`, `pt-pt`, `zh-hans` --
 * lower case, because it becomes a URL prefix and a file suffix
 * (`intro.es.mdx`), and both are matched as written.
 */
export function isLocaleCode(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(value) &&
    !RESERVED_SEGMENTS.has(value)
  );
}

/**
 * A language's name: the one given in Settings, the built-in one, or the
 * code itself.
 */
export function localeLabel(code: string, labels?: Record<string, string>): string {
  return labels?.[code] || LOCALES.find((locale) => locale.code === code)?.label || code;
}

/**
 * A page file's name split into what its translations share and the language
 * it is written in -- the same reading Fumadocs' `dot` parser makes:
 * `essencial.en` is the English `essencial`, and a name with no language
 * suffix is in `defaultLocale`.
 *
 * `locales` is the languages being published; with none (one language, i18n
 * off) every name is its own key and nothing is treated as a suffix.
 */
export function splitLocale(
  stem: string,
  locales: readonly string[],
  defaultLocale: string,
): { key: string; locale: string } {
  for (const locale of locales) {
    if (stem.endsWith(`.${locale}`)) return { key: stem.slice(0, -(locale.length + 1)), locale };
  }

  return { key: stem, locale: defaultLocale };
}

/**
 * What Fumadocs calls a page or a folder that has no title of its own: its
 * name without extension or language suffix, the first letter a capital and
 * dashes as spaces -- `getting-started` is "Getting started".
 *
 * The same rule as `pathToName` in fumadocs-core, which is not exported, so
 * the editor names an untitled page as the published site will.
 */
export function fileTitle(name: string): string {
  const [first = '', ...rest] = name;
  return first.toLocaleUpperCase() + rest.join('').replaceAll('-', ' ');
}

/*
 * Third-party services the site can load (Settings > Integrations). The
 * checks are shared by the panel, which flags a value that will not be kept,
 * and the settings file's reader, which drops it: an ID that is not one
 * would only load a script that fails, or one that is somebody else's.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Umami and Crisp both name a site by a UUID. */
export function isServiceUuid(value: string): boolean {
  return UUID.test(value.trim());
}

/** A Google Analytics 4 measurement ID, `G-XXXXXXXXXX`. */
export function isMeasurementId(value: string): boolean {
  return /^G-[A-Z0-9]{4,20}$/i.test(value.trim());
}

/** An Intercom workspace's app ID, a short run of letters and digits. */
export function isIntercomAppId(value: string): boolean {
  return /^[a-z0-9]{4,16}$/i.test(value.trim());
}

/**
 * A script address: `https://`, or a path on this site for a self-hosted
 * copy. Nothing else, `javascript:` and plain `http:` among it.
 */
export function isScriptUrl(value: string): boolean {
  const url = value.trim();
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Where an Intercom workspace is hosted, which decides the address it talks to. */
export const INTERCOM_REGIONS = ['us', 'eu', 'au'] as const;

export type IntercomRegion = (typeof INTERCOM_REGIONS)[number];

export function isIntercomRegion(value: unknown): value is IntercomRegion {
  return typeof value === 'string' && (INTERCOM_REGIONS as readonly string[]).includes(value);
}

/** How long custom code may be: a few snippets, not a bundle. */
export const MAX_CUSTOM_CODE = 20_000;

/** The suffix a page in `locale` carries before its extension: none for the main language. */
export function localeSuffix(locale: string, defaultLocale: string): string {
  return locale === defaultLocale ? '' : `.${locale}`;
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
export const DARK_PRESETS = ['default', 'graphite'] as const;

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
 * Where the navbar's button links sit: beside the site name, at the start of
 * the bar, or at its end with the search and the theme toggle.
 */
export const NAV_BUTTON_SIDES = ['start', 'end'] as const;

export type NavButtonSide = (typeof NAV_BUTTON_SIDES)[number];

export function isNavButtonSide(value: unknown): value is NavButtonSide {
  return typeof value === 'string' && (NAV_BUTTON_SIDES as readonly string[]).includes(value);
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
 * `Made with {heart} by Acme`.
 *
 * A token rather than the emoji, because the heart is an icon the site
 * colours -- grey at rest, the accent while the line is hovered -- and an
 * emoji is a picture that takes no colour at all.
 */
export const HEART_TOKEN = '{heart}';

export interface WikiPreset {
  id: string;
  url: string;
}

/**
 * Wikis the Magic Import offers as one click, so the common case is not a
 * URL somebody has to remember.
 *
 * Nothing is special-cased about them: each is read through `/llms.txt` like
 * any other address typed into the field. Empty out of the box -- a
 * deployment that imports from the same sites again and again lists them
 * here, `{ id: 'acme', url: 'https://wiki.acme.example' }`, and the row of
 * buttons appears under the address field.
 */
export const WIKI_PRESETS: readonly WikiPreset[] = [];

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
