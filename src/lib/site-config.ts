import 'server-only';

import {
  DEFAULT_FAVICON,
  FALLBACK_LOCALE,
  LOCALE_CODES,
  isDarkPreset,
  type DarkPreset,
  type Locale,
} from './shared';

export {
  DARK_PRESETS,
  DEFAULT_FAVICON,
  LOCALES,
  LOCALE_CODES,
  localeLabel,
  type DarkPreset,
  type Locale,
} from './shared';

import fs from 'node:fs';
import path from 'node:path';

/**
 * Publication settings for the docs site, stored in `docs.config.json` at the
 * project root and edited from the editor's Settings panel.
 *
 * Only presentation and publishing live here. Routes stay in `src/lib/shared.ts`
 * as constants, because the proxy reads them in the Edge runtime where this
 * module cannot run.
 */

/** The copy committed to the repository, and baked into the image. */
export const SEED_CONFIG_FILE = path.join(process.cwd(), 'docs.config.json');

/**
 * Where settings are read from and written to.
 *
 * Overridable because the alternative -- bind-mounting `docs.config.json`
 * itself -- is a trap. Docker creates a missing host path as a *directory*,
 * and a platform that pre-creates volume paths (Coolify does) makes that the
 * normal case, so the container dies on start with "not a directory". Point
 * this at a file inside a mounted directory and the problem cannot arise.
 *
 * Until that file exists the seed is read instead, so a fresh volume serves
 * the committed settings rather than the generic defaults. The first save in
 * the editor writes the real one.
 */
export const CONFIG_FILE = process.env.FUMAWEB_CONFIG_FILE
  ? path.resolve(process.env.FUMAWEB_CONFIG_FILE)
  : SEED_CONFIG_FILE;

export interface SiteConfig {
  site: {
    name: string;
    description: string;
    /**
     * Browser tab title, and the suffix a page title is appended to. Empty
     * falls back to `name`, which is what the navbar and footer always show:
     * the two can differ, so a short wordmark need not become a bad tab.
     */
    title: string;
    /** Canonical origin, used for metadata and Open Graph image URLs. */
    url: string;
    /**
     * Path or URL of the browser icon, usually uploaded from the editor and
     * served out of `public/`. Empty falls back to the bundled `/icon.svg`.
     */
    favicon: string;
  };
  theme: {
    /** CSS colour applied as the Fumadocs accent, or '' to keep the preset. */
    accentColor: string;
    /**
     * Which dark palette the site draws.
     *
     * Only the dark side: the light one is the same either way, so turning
     * this on cannot change how the site looks to a reader who never leaves
     * light mode. The colours are in `global.css`; this names which block of
     * them applies -- see `darkPresetAttribute`.
     */
    darkPreset: DarkPreset;
  };
  navigation: {
    githubUrl: string;
    links: { text: string; url: string }[];
    /** Add a navbar link per top-level folder in `content/docs`. */
    showSectionLinks: boolean;
    /** Every link to `/editor`: the navbar pencil and both footer links. */
    showEditorLink: boolean;
    showSearch: boolean;
    showThemeToggle: boolean;
  };
  footer: {
    enabled: boolean;
    /** Blurb under the logo. Empty falls back to the site description. */
    tagline: string;
    /** A link column per docs section. */
    showSectionColumns: boolean;
    /** The llms.txt / editor column. */
    showResources: boolean;
    /** Extra column, shown under `linksTitle`. */
    linksTitle: string;
    links: { text: string; url: string }[];
    /** Bottom line. Empty falls back to "© <year> <site name>". */
    copyright: string;
  };
  /** The buttons under a page title. */
  pageActions: {
    copyMarkdown: boolean;
    /** The "Open" popover: view as Markdown, open in an AI chat, edit on GitHub. */
    viewOptions: boolean;
  };
  i18n: {
    /** Serve the site in more than one language. */
    enabled: boolean;
    /** The language served without a URL prefix. */
    defaultLocale: Locale;
    /** Which languages exist, always including the default. */
    locales: Locale[];
  };
  maintenance: {
    /** Replace the site with a notice. Anyone who may edit still sees it. */
    enabled: boolean;
    title: string;
    message: string;
  };
  publishing: {
    /** Show pages with `draft: true` on the published site. */
    includeDrafts: boolean;
    /** Powers the "Edit on GitHub" link on each page. */
    repository: { owner: string; name: string; branch: string };
  };
}

export const DEFAULT_CONFIG: SiteConfig = {
  site: {
    name: 'My Docs',
    description: 'Documentation built with Fumadocs.',
    title: '',
    url: 'http://localhost:3000',
    favicon: '',
  },
  theme: { accentColor: '', darkPreset: 'default' },
  navigation: {
    githubUrl: '',
    links: [],
    showSectionLinks: true,
    showEditorLink: true,
    showSearch: true,
    showThemeToggle: true,
  },
  footer: {
    enabled: true,
    tagline: '',
    showSectionColumns: true,
    showResources: true,
    linksTitle: 'Links',
    links: [],
    copyright: '',
  },
  pageActions: { copyMarkdown: true, viewOptions: true },
  i18n: { enabled: false, defaultLocale: 'en', locales: ['en'] },
  maintenance: {
    enabled: false,
    title: 'We will be right back',
    message: 'The documentation is briefly offline for maintenance. Please check back shortly.',
  },
  publishing: {
    includeDrafts: false,
    repository: { owner: '', name: '', branch: 'main' },
  },
};

/* -------------------------------------------------------------------------- */
/*  Reading                                                                   */
/* -------------------------------------------------------------------------- */

let cache: { file: string; mtimeMs: number; value: SiteConfig } | null = null;

/** The settings file in use: the writable one, or the seed until it is written. */
function resolveConfigFile(): { file: string; stats: fs.Stats } | null {
  const candidates =
    CONFIG_FILE === SEED_CONFIG_FILE ? [CONFIG_FILE] : [CONFIG_FILE, SEED_CONFIG_FILE];

  for (const file of candidates) {
    try {
      return { file, stats: fs.statSync(file) };
    } catch {
      // not there yet: fall through to the seed
    }
  }

  return null;
}

export function readSiteConfig(): SiteConfig {
  const resolved = resolveConfigFile();
  if (!resolved) return DEFAULT_CONFIG;

  const { file, stats } = resolved;

  // A build renders many pages; re-parse only when the file actually changed.
  if (cache && cache.file === file && cache.mtimeMs === stats.mtimeMs) return cache.value;

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    console.warn(`[site-config] ${file} is not valid JSON, using defaults.`, error);
    return DEFAULT_CONFIG;
  }

  const value = normalise(parsed);
  cache = { file, mtimeMs: stats.mtimeMs, value };
  return value;
}

export function writeSiteConfig(input: unknown): SiteConfig {
  const value = normalise(input);
  // the first save on a fresh volume creates the file, and may be creating
  // the directory that holds it
  fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
  fs.writeFileSync(CONFIG_FILE, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  cache = null;
  return value;
}

/* -------------------------------------------------------------------------- */
/*  Validation                                                                */
/* -------------------------------------------------------------------------- */

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/**
 * Languages, kept self-consistent: unknown codes are dropped, the default is
 * always one of the locales, and the list is never empty. A config that said
 * "serve pt-br" while listing only English would build a site with no pages.
 */
function normaliseI18n(raw: Record<string, unknown>): SiteConfig['i18n'] {
  const known = (value: unknown): value is Locale =>
    typeof value === 'string' && (LOCALE_CODES as string[]).includes(value);

  const locales = Array.isArray(raw.locales) ? raw.locales.filter(known) : [];
  const defaultLocale: Locale = known(raw.defaultLocale) ? raw.defaultLocale : FALLBACK_LOCALE;

  const unique = [...new Set<Locale>([defaultLocale, ...locales])];

  return {
    enabled: flag(raw.enabled, false) && unique.length > 1,
    defaultLocale,
    locales: unique,
  };
}

/**
 * Coerce anything into a complete, well-formed config. Unknown keys are
 * dropped rather than carried along, so a typo cannot quietly do nothing.
 */
export function normalise(input: unknown): SiteConfig {
  const root = record(input);
  const site = record(root.site);
  const theme = record(root.theme);
  const navigation = record(root.navigation);
  const footer = record(root.footer);
  const pageActions = record(root.pageActions);
  const i18nRaw = record(root.i18n);
  const maintenance = record(root.maintenance);
  const publishing = record(root.publishing);
  const repository = record(publishing.repository);

  /** A link needs both halves to be worth rendering; drop the rest. */
  const linkList = (value: unknown, fallback: { text: string; url: string }[]) =>
    Array.isArray(value)
      ? value
          .map((entry) => {
            const link = record(entry);
            return { text: text(link.text, ''), url: text(link.url, '') };
          })
          .filter((link) => link.text !== '' && link.url !== '')
      : fallback;

  const links = linkList(navigation.links, DEFAULT_CONFIG.navigation.links);

  return {
    site: {
      name: text(site.name, DEFAULT_CONFIG.site.name) || DEFAULT_CONFIG.site.name,
      description: text(site.description, DEFAULT_CONFIG.site.description),
      title: text(site.title, ''),
      url: text(site.url, DEFAULT_CONFIG.site.url) || DEFAULT_CONFIG.site.url,
      favicon: text(site.favicon, ''),
    },
    theme: {
      accentColor: text(theme.accentColor, DEFAULT_CONFIG.theme.accentColor),
      darkPreset: isDarkPreset(theme.darkPreset) ? theme.darkPreset : 'default',
    },
    navigation: {
      githubUrl: text(navigation.githubUrl, DEFAULT_CONFIG.navigation.githubUrl),
      links,
      showSectionLinks: flag(navigation.showSectionLinks, true),
      showEditorLink: flag(navigation.showEditorLink, true),
      showSearch: flag(navigation.showSearch, true),
      showThemeToggle: flag(navigation.showThemeToggle, true),
    },
    footer: {
      enabled: flag(footer.enabled, true),
      tagline: text(footer.tagline, ''),
      showSectionColumns: flag(footer.showSectionColumns, true),
      showResources: flag(footer.showResources, true),
      linksTitle: text(footer.linksTitle, DEFAULT_CONFIG.footer.linksTitle),
      links: linkList(footer.links, DEFAULT_CONFIG.footer.links),
      copyright: text(footer.copyright, ''),
    },
    pageActions: {
      copyMarkdown: flag(pageActions.copyMarkdown, true),
      viewOptions: flag(pageActions.viewOptions, true),
    },
    i18n: normaliseI18n(i18nRaw),
    maintenance: {
      enabled: flag(maintenance.enabled, false),
      title: text(maintenance.title, DEFAULT_CONFIG.maintenance.title),
      message: text(maintenance.message, DEFAULT_CONFIG.maintenance.message),
    },
    publishing: {
      includeDrafts: flag(publishing.includeDrafts, DEFAULT_CONFIG.publishing.includeDrafts),
      repository: {
        owner: text(repository.owner, ''),
        name: text(repository.name, ''),
        branch: text(repository.branch, 'main') || 'main',
      },
    },
  };
}

/* -------------------------------------------------------------------------- */
/*  Derived values                                                            */
/* -------------------------------------------------------------------------- */

/** What the browser tab shows. The navbar and footer keep using `site.name`. */
export function browserTitleFor(config: SiteConfig): string {
  return config.site.title || config.site.name;
}

export function faviconFor(config: SiteConfig): string {
  return config.site.favicon || DEFAULT_FAVICON;
}

/**
 * The `data-dark-theme` value for the `<html>` element, or `undefined`.
 *
 * `undefined` for the default palette rather than `"default"`, so that
 * configuration leaves no attribute on the document at all and the
 * stylesheet's own `.dark` block is what applies. The alternative -- always
 * stamping the attribute and writing a `[data-dark-theme='default']` block to
 * match -- would mean the site's own colours were only ever reached through
 * an override of themselves, and every future palette would have to restate
 * them to avoid inheriting whatever the previous one set.
 */
export function darkPresetAttribute(config: SiteConfig): string | undefined {
  return config.theme.darkPreset === 'default' ? undefined : config.theme.darkPreset;
}

/** `https://github.com/owner/name/blob/branch/content/docs/<path>`, or null. */
export function editUrlFor(config: SiteConfig, pagePath: string): string | null {
  const { owner, name, branch } = config.publishing.repository;
  if (!owner || !name) return null;

  return `https://github.com/${owner}/${name}/blob/${branch}/content/docs/${pagePath}`;
}

export function metadataBaseFor(config: SiteConfig): URL | undefined {
  try {
    return new URL(config.site.url);
  } catch {
    return undefined;
  }
}

/**
 * Black or white, whichever is readable on `color`.
 *
 * The accent is a fill: buttons, the active sidebar item and the logo all put
 * `--color-fd-primary-foreground` on top of it. The preset's foreground is
 * near-white, which sits at about 2:1 on a light accent such as amber -- the
 * label is simply not there. Pairing the two keeps a label readable whatever
 * accent is configured, instead of only for dark ones.
 */
export function readableOn(color: string): string {
  const LIGHT = '#fafafa';
  const DARK = '#1c1917';

  const hex = color.trim().replace(/^#/, '');
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  // a named colour or a gradient: leave the preset's pairing alone
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return LIGHT;

  // WCAG relative luminance
  const channel = (index: number) => {
    const value = parseInt(full.slice(index * 2, index * 2 + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);

  const onLight = (luminance + 0.05) / 0.05;
  const onDark = 1.05 / (luminance + 0.05);

  return onDark >= onLight ? LIGHT : DARK;
}
