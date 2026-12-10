import 'server-only';

import {
  DEFAULT_FAVICON,
  FALLBACK_LOCALE,
  MAX_CUSTOM_CODE,
  docsRoute,
  isIntercomAppId,
  isIntercomRegion,
  isLocaleCode,
  isMeasurementId,
  isDarkPreset,
  isNavButtonSide,
  isNavLinkStyle,
  isScriptUrl,
  isServiceUuid,
  type DarkPreset,
  type IntercomRegion,
  type Locale,
  type NavButtonSide,
  type NavLinkStyle,
} from './shared';

export {
  DARK_PRESETS,
  DEFAULT_FAVICON,
  LOCALES,
  LOCALE_CODES,
  localeLabel,
  type DarkPreset,
  type Locale,
  type NavButtonSide,
  type NavLinkStyle,
} from './shared';

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { isRoleId } from './access-rules';
import { slugifyPath } from './slug';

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

/**
 * Words a reader sees, written once per language. A language left out falls
 * back to the built-in wording for that language, never to another
 * language's text: an English page showing a Portuguese button is worse than
 * one showing the default.
 */
export type LocalizedText = Partial<Record<Locale, string>>;

/** The text for `locale`, or `''` when that language has none. */
export function textFor(value: LocalizedText, locale: string): string {
  return value[locale as Locale] ?? '';
}

/** A custom navbar link: any URL, drawn as text or as a button. */
export interface NavLink {
  text: string;
  /** A path on this site, or a full URL to another one. */
  url: string;
  style: NavLinkStyle;
  /** The button's colour, for the two button styles. Empty uses the accent. */
  color: string;
}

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
    /**
     * Path or URL of the image drawn in the navbar and the footer in place of
     * the bundled mark. Empty keeps the mark.
     */
    logo: string;
    /**
     * Write the site name beside the logo. Only consulted when `logo` is set:
     * an uploaded wordmark already says the name, the bundled mark does not.
     */
    showName: boolean;
  };
  /**
   * The preview a pasted link gets -- in Discord, Slack, a search result --
   * for the home page and every other page that is not a docs page. Docs
   * pages draw a card of their own, from their title and folder.
   */
  social: {
    /**
     * Path or URL of a picture used as the preview, usually uploaded from the
     * editor. Empty draws a card from the title and description below.
     */
    image: string;
    /** The preview's heading. Empty falls back to the browser tab title. */
    title: string;
    /** The preview's text. Empty falls back to the site description. */
    description: string;
  };
  /** What the address `/` does. */
  home: {
    /**
     * Send `/` somewhere else instead of showing the home page: a path such
     * as `/docs/intro`, or a full URL. Empty shows the home page.
     */
    redirect: string;
    /** Where the home page's "start" buttons lead. Empty means `/docs`. */
    startUrl: string;
    /**
     * Serve the documentation without the `/docs` prefix: `/guides/intro`
     * rather than `/docs/guides/intro`, with the docs index as the front
     * page. The old addresses redirect. See `docs-path.ts`.
     */
    docsAtRoot: boolean;
    /**
     * With `docsAtRoot`, leave `/` to the home page instead of giving it to
     * the docs index, which then answers at `indexSlug`.
     */
    keepHome: boolean;
    /**
     * The address of the docs index while the home page keeps `/`: `index` by
     * default, so `/index`. It used to stay on `/docs`, which left the one
     * address the setting exists to remove as the first thing every "start
     * here" button led to.
     *
     * It can be a page's own path, `informations/faq`: that page is then the
     * index, which is how a wiki with no index page of its own picks the one
     * it opens on.
     */
    indexSlug: string;
    /** The hero's main button. A missing language uses the built-in "Start here". */
    startLabel: LocalizedText;
    /**
     * The closing panel's first button. Empty falls back to the GitHub
     * repository, and with neither the button is not drawn.
     */
    helpUrl: string;
    /** Its label. A missing language uses the built-in "Open an issue". */
    helpLabel: LocalizedText;
    /** The closing panel's heading. A missing language uses the built-in "Can't find what you need?". */
    helpHeading: LocalizedText;
    /** Its body text. A missing language uses the built-in "Start from the documentation index...". */
    helpBody: LocalizedText;
    /** The closing panel's second button. Empty reuses the hero's main button, `startUrl`. */
    helpActionUrl: string;
    /** Its label. A missing language reuses `startLabel`. */
    helpActionLabel: LocalizedText;
    // The words the home page draws around the content, for a language with
    // no built-in interface text of its own -- one added in Settings, which
    // otherwise reads them in English. A missing language uses the built-in
    // wording in that language.
    /** The link at the end of a band's heading: "Browse all". */
    browseAllLabel: LocalizedText;
    /** Under a card, after the count, for one page: "article". */
    articleLabel: LocalizedText;
    /** The same for any other count: "articles". */
    articlesLabel: LocalizedText;
    /** The heading over the recent pages: "Recently updated". */
    recentHeading: LocalizedText;
    /** The line under it: "The latest changes across every section." */
    recentHint: LocalizedText;
    /** The shortcut links under the hero. */
    showPopular: boolean;
    /** The cards, one band per top-level folder. */
    showSections: boolean;
    /**
     * Draw one card per top-level folder, in a single band, instead of a band
     * per folder holding a card for each thing inside it. For a wiki with many
     * folders, where the full listing makes the home page a sitemap.
     */
    foldersOnly: boolean;
    /**
     * Sections left out of the home page, by folder name -- `root` is the
     * band of loose pages. A list of what is hidden rather than what is
     * shown, so a folder created later appears without anyone listing it.
     */
    hiddenSections: string[];
    /** The "recently updated" list. */
    showRecent: boolean;
    /** The closing "can't find what you need?" panel. */
    showHelp: boolean;
    /** CSS added after the site's own, on the home page only. */
    css: string;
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
    links: NavLink[];
    /** Where the button links sit: beside the site name, or at the end of the bar. */
    buttonSide: NavButtonSide;
    /** Add a navbar link per top-level folder in `content/docs`. */
    showSectionLinks: boolean;
    /** Every link to `/editor`: the navbar pencil and both footer links. */
    showEditorLink: boolean;
    showSearch: boolean;
    /**
     * "Search", on the navbar's button, in the dialog's field and on the
     * home page's and the 404's search buttons. A missing language uses the
     * built-in word in that language.
     */
    searchLabel: LocalizedText;
    /** What the search dialog says when nothing matches: "No results found". */
    searchEmpty: LocalizedText;
    showThemeToggle: boolean;
    /** CSS added after the site's own, for restyling the navbar. */
    css: string;
  };
  footer: {
    enabled: boolean;
    /**
     * Draw the footer under docs pages too. Off leaves it on the home page
     * and the 404, where there is no sidebar for it to sit awkwardly beneath.
     */
    showOnDocs: boolean;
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
    /** The line opposite the copyright. */
    showCredit: boolean;
    /** Its text. Empty falls back to "Built with Fumadocs". */
    credit: string;
    /** Where a custom credit links to. Empty leaves it as plain text. */
    creditUrl: string;
    /** CSS added after the site's own, for restyling the footer. */
    css: string;
  };
  /** The buttons under a page title. */
  pageActions: {
    copyMarkdown: boolean;
    /** The "Open" popover: view as Markdown, open in an AI chat, edit on GitHub. */
    viewOptions: boolean;
  };
  /** The docs pages' sidebar. */
  sidebar: {
    /**
     * Every folder starts open, so the whole tree is in view. Off, only the
     * folder holding the page being read opens. A folder's own `defaultOpen`
     * in `meta.json` still decides for that folder.
     */
    openFolders: boolean;
  };
  /**
   * Third-party services loaded on the published site, never in the editor.
   * Each is off until its ID is filled in; a value that is not a valid ID is
   * dropped rather than loaded.
   */
  integrations: {
    /** Umami analytics: the tracker script and the website's ID. */
    umami: { scriptUrl: string; websiteId: string };
    /** Google Analytics 4: the measurement ID, `G-...`. */
    googleAnalytics: { measurementId: string };
    /** Intercom's messenger: the workspace's app ID and where it is hosted. */
    intercom: { appId: string; region: IntercomRegion };
    /** Crisp's chat box: the website ID. */
    crisp: { websiteId: string };
    /**
     * Page views of restricted pages and drafts go to the analytics too.
     * Off, they are left out, and their addresses stay on this site.
     */
    trackPrivatePages: boolean;
    /** HTML added to `<head>` on every published page, scripts included. */
    customHead: string;
    /** HTML added at the end of `<body>` on every published page. */
    customBody: string;
  };
  /** Pictures in a docs page. */
  images: {
    /**
     * A click opens the picture in a viewer, with zoom and the other
     * pictures of the page beside it. A picture inside a link stays a link.
     */
    zoom: boolean;
  };
  i18n: {
    /** Serve the site in more than one language. */
    enabled: boolean;
    /** The language served without a URL prefix. */
    defaultLocale: Locale;
    /** Which languages exist, always including the default. */
    locales: Locale[];
    /**
     * The name of each language added in Settings, by code: `{ "es":
     * "Español" }`. A built-in language needs none, and any name given
     * here replaces its built-in one.
     */
    labels: Record<string, string>;
  };
  maintenance: {
    /** Replace the site with a notice. Anyone who may edit still sees it. */
    enabled: boolean;
    /** The notice's heading. A missing language uses the built-in "We will be right back". */
    title: LocalizedText;
    /** Its message. A missing language uses the built-in one. */
    message: LocalizedText;
    /** CSS added after the site's own, for restyling the notice. */
    css: string;
  };
  /** Pages and folders that only some Discord roles may read. */
  access: {
    /**
     * The roles a page or a folder can be restricted to, for the editor to
     * offer by name. Only a list to choose from: what restricts a page is the
     * `roles` in its own frontmatter (a folder's, in its `meta.json`), which
     * hold the ids -- so renaming a role here, or removing it, changes who
     * can read nothing.
     */
    roles: AccessRole[];
  };
  /** The 404 page. */
  notFound: {
    /** CSS added after the site's own, for restyling the 404 page. */
    css: string;
  };
  publishing: {
    /** Show pages with `draft: true` on the published site. */
    includeDrafts: boolean;
    /**
     * Where the editor's work goes. `local`: saving is publishing, as the site
     * is served from these files. `github`: the repository below is where the
     * site lives, and the editor's Publish button commits to it -- see
     * `src/lib/editor/github.ts`.
     */
    mode: PublishingMode;
    /** Powers the "Edit on GitHub" link on each page, and is what `github` mode commits to. */
    repository: { owner: string; name: string; branch: string };
  };
}

/** A Discord role, by the id Discord checks and the name people know it by. */
export interface AccessRole {
  id: string;
  name: string;
}

export const PUBLISHING_MODES = ['local', 'github'] as const;

export type PublishingMode = (typeof PUBLISHING_MODES)[number];

export const DEFAULT_CONFIG: SiteConfig = {
  site: {
    name: 'My Docs',
    description: 'Documentation built with Fumadocs.',
    title: '',
    url: 'http://localhost:3000',
    favicon: '',
    logo: '',
    showName: true,
  },
  social: { image: '', title: '', description: '' },
  home: {
    redirect: '',
    startUrl: '',
    docsAtRoot: false,
    keepHome: false,
    indexSlug: 'index',
    startLabel: {},
    helpUrl: '',
    helpLabel: {},
    helpHeading: {},
    helpBody: {},
    helpActionUrl: '',
    helpActionLabel: {},
    browseAllLabel: {},
    articleLabel: {},
    articlesLabel: {},
    recentHeading: {},
    recentHint: {},
    showPopular: true,
    showSections: true,
    foldersOnly: false,
    hiddenSections: [],
    showRecent: true,
    showHelp: true,
    css: '',
  },
  theme: { accentColor: '', darkPreset: 'default' },
  navigation: {
    githubUrl: '',
    links: [],
    buttonSide: 'start',
    showSectionLinks: true,
    showEditorLink: true,
    showSearch: true,
    searchLabel: {},
    searchEmpty: {},
    showThemeToggle: true,
    css: '',
  },
  footer: {
    enabled: true,
    showOnDocs: true,
    tagline: '',
    showSectionColumns: true,
    showResources: true,
    linksTitle: 'Links',
    links: [],
    copyright: '',
    showCredit: true,
    credit: '',
    creditUrl: '',
    css: '',
  },
  pageActions: { copyMarkdown: true, viewOptions: true },
  sidebar: { openFolders: true },
  images: { zoom: true },
  integrations: {
    umami: { scriptUrl: 'https://cloud.umami.is/script.js', websiteId: '' },
    googleAnalytics: { measurementId: '' },
    intercom: { appId: '', region: 'us' },
    crisp: { websiteId: '' },
    trackPrivatePages: false,
    customHead: '',
    customBody: '',
  },
  i18n: { enabled: false, defaultLocale: 'en', locales: ['en'], labels: {} },
  maintenance: {
    enabled: false,
    title: {},
    message: {},
    css: '',
  },
  access: { roles: [] },
  notFound: { css: '' },
  publishing: {
    includeDrafts: false,
    mode: 'local',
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

/**
 * A link target as somebody would type it.
 *
 * `discord.gg/abc` is how an address gets pasted, and left alone it is a
 * *relative* path -- the browser would look for it under the current page.
 * Something shaped like a host and nothing else gets the scheme it was
 * missing; paths, anchors and anything that already has one are untouched.
 */
function linkUrl(value: unknown): string {
  const url = text(value, '');
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(?:[/?#:]|$)/i.test(url) ? `https://${url}` : url;
}

/**
 * Where `/` redirects to. `/` itself is dropped: it would send the home page
 * to the home page until the browser gave up.
 */
function homeRedirect(value: unknown): string {
  const url = linkUrl(value);
  return url === '/' ? '' : url;
}

/** CSS is kept as typed -- only the outer whitespace goes. */
function css(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : '';
}

/** A value that passes `valid`, trimmed, or `''`. */
function checked(value: unknown, valid: (value: string) => boolean): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed && valid(trimmed) ? trimmed : '';
}

/** Custom HTML, with its line endings settled and a ceiling on its size. */
function customCode(value: unknown): string {
  if (typeof value !== 'string') return '';
  const code = value.replace(/\r\n/g, '\n').trim();
  return code.length > MAX_CUSTOM_CODE ? '' : code;
}

function normaliseIntegrations(raw: Record<string, unknown>): SiteConfig['integrations'] {
  const defaults = DEFAULT_CONFIG.integrations;
  const umami = record(raw.umami);
  const intercom = record(raw.intercom);

  return {
    umami: {
      // the hosted tracker unless a self-hosted one is named
      scriptUrl: checked(umami.scriptUrl, isScriptUrl) || defaults.umami.scriptUrl,
      websiteId: checked(umami.websiteId, isServiceUuid),
    },
    googleAnalytics: {
      measurementId: checked(record(raw.googleAnalytics).measurementId, isMeasurementId).toUpperCase(),
    },
    intercom: {
      appId: checked(intercom.appId, isIntercomAppId),
      region: isIntercomRegion(intercom.region) ? intercom.region : defaults.intercom.region,
    },
    crisp: { websiteId: checked(record(raw.crisp).websiteId, isServiceUuid) },
    trackPrivatePages: flag(raw.trackPrivatePages, defaults.trackPrivatePages),
    customHead: customCode(raw.customHead),
    customBody: customCode(raw.customBody),
  };
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/**
 * Per-language text. A plain string is what a config saved before these
 * fields had languages holds; it was written for the main language, so it is
 * kept as that language's text rather than spread to all of them.
 */
function localizedText(value: unknown, i18n: SiteConfig['i18n']): LocalizedText {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? { [i18n.defaultLocale]: trimmed } : {};
  }

  const raw = record(value);
  const out: LocalizedText = {};
  for (const code of i18n.locales) {
    const entry = raw[code];
    if (typeof entry === 'string' && entry.trim()) out[code] = entry.trim();
  }
  return out;
}

/**
 * The notice's text as configs saved before it had languages hold it: the
 * English default, written into every config whether or not anyone chose it.
 * Kept, it would be read as the main language's text and put English on a
 * Portuguese site; dropped, each language gets the built-in wording in it.
 */
const OLD_MAINTENANCE_DEFAULTS = new Set([
  'We will be right back',
  'The documentation is briefly offline for maintenance. Please check back shortly.',
]);

function withoutOldDefault(value: unknown): unknown {
  return typeof value === 'string' && OLD_MAINTENANCE_DEFAULTS.has(value.trim()) ? '' : value;
}

/**
 * Languages, kept self-consistent: codes that cannot be a URL prefix are
 * dropped, the default is always one of the locales, and the list is never
 * empty. A config that said "serve pt-br" while listing only English would
 * build a site with no pages.
 */
function normaliseI18n(raw: Record<string, unknown>): SiteConfig['i18n'] {
  const locales = Array.isArray(raw.locales) ? raw.locales.filter(isLocaleCode) : [];
  const defaultLocale: Locale = isLocaleCode(raw.defaultLocale) ? raw.defaultLocale : FALLBACK_LOCALE;

  const unique = [...new Set<Locale>([defaultLocale, ...locales])];

  // a name is kept for a language that is still there
  const labels: Record<string, string> = {};
  for (const [code, label] of Object.entries(record(raw.labels))) {
    if (isLocaleCode(code) && unique.includes(code) && typeof label === 'string' && label.trim()) {
      labels[code] = label.trim();
    }
  }

  return {
    enabled: flag(raw.enabled, false) && unique.length > 1,
    defaultLocale,
    locales: unique,
    labels,
  };
}

/**
 * The roles on offer: an entry without a Discord id is dropped -- there is
 * nothing to check it against -- and one without a name goes by its id.
 */
function accessRoles(value: unknown): AccessRole[] {
  if (!Array.isArray(value)) return [];

  const roles = new Map<string, AccessRole>();
  for (const entry of value) {
    const role = record(entry);
    const id = text(role.id, '');
    if (isRoleId(id) && !roles.has(id)) roles.set(id, { id, name: text(role.name, '') || id });
  }

  return [...roles.values()];
}

/**
 * Coerce anything into a complete, well-formed config. Unknown keys are
 * dropped rather than carried along, so a typo cannot quietly do nothing.
 */
export function normalise(input: unknown): SiteConfig {
  const root = record(input);
  const site = record(root.site);
  const social = record(root.social);
  const home = record(root.home);
  const theme = record(root.theme);
  const navigation = record(root.navigation);
  const footer = record(root.footer);
  const pageActions = record(root.pageActions);
  const i18nRaw = record(root.i18n);
  const maintenance = record(root.maintenance);
  const notFound = record(root.notFound);
  const publishing = record(root.publishing);
  const repository = record(publishing.repository);
  const i18n = normaliseI18n(i18nRaw);

  /** A link needs both halves to be worth rendering; drop the rest. */
  const linkList = (value: unknown, fallback: { text: string; url: string }[]) =>
    Array.isArray(value)
      ? value
          .map((entry) => {
            const link = record(entry);
            return { text: text(link.text, ''), url: linkUrl(link.url) };
          })
          .filter((link) => link.text !== '' && link.url !== '')
      : fallback;

  // The navbar's links carry how they are drawn as well. A link saved before
  // that existed has neither field, and reads as the plain link it was.
  const links: NavLink[] = Array.isArray(navigation.links)
    ? navigation.links
        .map((entry) => {
          const link = record(entry);
          return {
            text: text(link.text, ''),
            url: linkUrl(link.url),
            style: isNavLinkStyle(link.style) ? link.style : ('link' as const),
            color: text(link.color, ''),
          };
        })
        .filter((link) => link.text !== '' && link.url !== '')
    : DEFAULT_CONFIG.navigation.links;

  return {
    site: {
      name: text(site.name, DEFAULT_CONFIG.site.name) || DEFAULT_CONFIG.site.name,
      description: text(site.description, DEFAULT_CONFIG.site.description),
      title: text(site.title, ''),
      url: text(site.url, DEFAULT_CONFIG.site.url) || DEFAULT_CONFIG.site.url,
      favicon: text(site.favicon, ''),
      logo: text(site.logo, ''),
      showName: flag(site.showName, true),
    },
    social: {
      image: text(social.image, ''),
      title: text(social.title, ''),
      description: text(social.description, ''),
    },
    home: {
      redirect: homeRedirect(home.redirect),
      startUrl: linkUrl(home.startUrl),
      docsAtRoot: flag(home.docsAtRoot, false),
      keepHome: flag(home.keepHome, false),
      indexSlug: slugifyPath(text(home.indexSlug, '')) || DEFAULT_CONFIG.home.indexSlug,
      startLabel: localizedText(home.startLabel, i18n),
      helpUrl: linkUrl(home.helpUrl),
      helpLabel: localizedText(home.helpLabel, i18n),
      helpHeading: localizedText(home.helpHeading, i18n),
      helpBody: localizedText(home.helpBody, i18n),
      helpActionUrl: linkUrl(home.helpActionUrl),
      helpActionLabel: localizedText(home.helpActionLabel, i18n),
      browseAllLabel: localizedText(home.browseAllLabel, i18n),
      articleLabel: localizedText(home.articleLabel, i18n),
      articlesLabel: localizedText(home.articlesLabel, i18n),
      recentHeading: localizedText(home.recentHeading, i18n),
      recentHint: localizedText(home.recentHint, i18n),
      showPopular: flag(home.showPopular, true),
      showSections: flag(home.showSections, true),
      foldersOnly: flag(home.foldersOnly, false),
      hiddenSections: Array.isArray(home.hiddenSections)
        ? [...new Set(home.hiddenSections.filter((id): id is string => typeof id === 'string'))]
        : [],
      showRecent: flag(home.showRecent, true),
      showHelp: flag(home.showHelp, true),
      css: css(home.css),
    },
    theme: {
      accentColor: text(theme.accentColor, DEFAULT_CONFIG.theme.accentColor),
      darkPreset: isDarkPreset(theme.darkPreset) ? theme.darkPreset : 'default',
    },
    navigation: {
      githubUrl: text(navigation.githubUrl, DEFAULT_CONFIG.navigation.githubUrl),
      links,
      buttonSide: isNavButtonSide(navigation.buttonSide)
        ? navigation.buttonSide
        : DEFAULT_CONFIG.navigation.buttonSide,
      showSectionLinks: flag(navigation.showSectionLinks, true),
      showEditorLink: flag(navigation.showEditorLink, true),
      showSearch: flag(navigation.showSearch, true),
      searchLabel: localizedText(navigation.searchLabel, i18n),
      searchEmpty: localizedText(navigation.searchEmpty, i18n),
      showThemeToggle: flag(navigation.showThemeToggle, true),
      css: css(navigation.css),
    },
    footer: {
      enabled: flag(footer.enabled, true),
      showOnDocs: flag(footer.showOnDocs, true),
      tagline: text(footer.tagline, ''),
      showSectionColumns: flag(footer.showSectionColumns, true),
      showResources: flag(footer.showResources, true),
      linksTitle: text(footer.linksTitle, DEFAULT_CONFIG.footer.linksTitle),
      links: linkList(footer.links, DEFAULT_CONFIG.footer.links),
      copyright: text(footer.copyright, ''),
      showCredit: flag(footer.showCredit, true),
      credit: text(footer.credit, ''),
      creditUrl: linkUrl(footer.creditUrl),
      css: css(footer.css),
    },
    pageActions: {
      copyMarkdown: flag(pageActions.copyMarkdown, true),
      viewOptions: flag(pageActions.viewOptions, true),
    },
    sidebar: {
      openFolders: flag(record(root.sidebar).openFolders, DEFAULT_CONFIG.sidebar.openFolders),
    },
    images: {
      zoom: flag(record(root.images).zoom, DEFAULT_CONFIG.images.zoom),
    },
    integrations: normaliseIntegrations(record(root.integrations)),
    i18n,
    maintenance: {
      enabled: flag(maintenance.enabled, false),
      title: localizedText(withoutOldDefault(maintenance.title), i18n),
      message: localizedText(withoutOldDefault(maintenance.message), i18n),
      css: css(maintenance.css),
    },
    access: { roles: accessRoles(record(root.access).roles) },
    notFound: { css: css(notFound.css) },
    publishing: {
      includeDrafts: flag(publishing.includeDrafts, DEFAULT_CONFIG.publishing.includeDrafts),
      mode: (PUBLISHING_MODES as readonly unknown[]).includes(publishing.mode)
        ? (publishing.mode as PublishingMode)
        : 'local',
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

/** The heading of the link preview, on every page that is not a docs page. */
export function socialTitleFor(config: SiteConfig): string {
  return config.social.title || browserTitleFor(config);
}

export function socialDescriptionFor(config: SiteConfig): string {
  return config.social.description || config.site.description;
}

/**
 * The address of the link preview picture: the uploaded one, or the card
 * drawn at `route`.
 *
 * The card's address carries a fingerprint of what is drawn on it. Discord
 * and the rest keep a picture by its address, for days: without it a renamed
 * site went on being previewed under its old name, and nothing on this side
 * could make them look again.
 */
export function socialImageFor(config: SiteConfig, route: string): string {
  if (config.social.image) return config.social.image;

  const drawn = [
    socialTitleFor(config),
    socialDescriptionFor(config),
    config.site.url,
    config.theme.accentColor,
  ].join('\n');

  return `${route}?v=${createHash('sha1').update(drawn).digest('hex').slice(0, 8)}`;
}

export function faviconFor(config: SiteConfig): string {
  return config.site.favicon || DEFAULT_FAVICON;
}

/**
 * The address the documentation starts at: `/docs`, or `/` with the prefix
 * turned off. Every page URL is built on it.
 */
export function docsBaseFor(config: SiteConfig): string {
  return config.home.docsAtRoot ? '/' : docsRoute;
}

/**
 * Whether a home-page section is switched off in Settings.
 *
 * Matched on the last part of the id: the page tree names a top-level folder
 * by its directory, and qualifies it with the language when there are several.
 */
export function isSectionHidden(config: SiteConfig, id: string): boolean {
  const name = id.split(/[:/]/).pop() ?? id;
  return config.home.hiddenSections.includes(id) || config.home.hiddenSections.includes(name);
}

/** Whether `/` is still the home page while the docs are served without the prefix. */
export function keepsHome(config: SiteConfig): boolean {
  return config.home.docsAtRoot && config.home.keepHome;
}

/**
 * The address of the docs index page.
 *
 * The base itself, except when the prefix is off and the home page has been
 * kept: then `/` is taken, and the index answers at its own slug.
 */
export function docsIndexFor(config: SiteConfig): string {
  return keepsHome(config) ? `/${config.home.indexSlug}` : docsBaseFor(config);
}

/** Where the home page's "start" buttons lead. */
export function startUrlFor(config: SiteConfig): string {
  return config.home.startUrl || docsIndexFor(config);
}

/**
 * CSS typed into Settings, ready for a `<style>` element.
 *
 * `</` is the one sequence that cannot go in verbatim: `</style>` inside the
 * text would end the element and let the rest be read as markup. A backslash
 * there is a CSS escape, so the stylesheet still means what was typed.
 */
export function styleText(...sheets: string[]): string {
  return sheets
    .filter(Boolean)
    .join('\n')
    .replace(/<\//g, '<\\/');
}

/** The chrome's CSS, navbar first: what every page with a navbar and footer loads. */
export function customCssFor(config: SiteConfig): string {
  return styleText(config.navigation.css, config.footer.css);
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
