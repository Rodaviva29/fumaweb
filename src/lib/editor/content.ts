import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { requiredRoles } from '../access-rules';
import { fileTitle, isLocaleCode, localeSuffix, splitLocale } from '../shared';
import { readSiteConfig } from '../site-config';
import { invalidateContent } from '../source';
import { ContentError } from './errors';
import { moveHistory, snapshot } from './history';
import { folderSlugFor, slugify } from '../slug';

/**
 * The languages pages are published in, for reading a file's language off
 * its name. With i18n off there are none, so `guide.en.mdx` is simply a page
 * called `guide.en`, as the site itself would treat it.
 */
function publishedLocales(): { locales: string[]; defaultLocale: string } {
  const { enabled, locales, defaultLocale } = readSiteConfig().i18n;
  return { locales: enabled ? locales : [], defaultLocale };
}

/** `essencial.en.mdx` -> `{ key: 'essencial', locale: 'en', extension: '.mdx' }`. */
export function pageLanguage(fileName: string): { key: string; locale: string; extension: string } {
  const extension = path.extname(fileName);
  const { locales, defaultLocale } = publishedLocales();
  return { ...splitLocale(path.basename(fileName, extension), locales, defaultLocale), extension };
}

/**
 * Server-side filesystem access for the editor.
 *
 * Every path that arrives from the browser goes through `resolveContentPath`,
 * which confines it to `content/docs` and to the file types a docs tree is
 * made of. Nothing else in the repository is reachable from the editor.
 */

/**
 * Tell the published site that what it read from disk is out of date.
 *
 * Called at the end of every mutation here, which is the one place all of
 * them pass through. This is what makes an edit appear on the site without a
 * rebuild: the loader re-reads the directory on the next request. It is also
 * why there is no file watcher -- the writer already knows, and a watcher
 * would have to be told by the filesystem, which a Docker bind mount on
 * Windows or macOS never does.
 */
async function contentChanged<T>(result: T): Promise<T> {
  await invalidateContent();
  return result;
}

export const CONTENT_DIR = path.join(process.cwd(), 'content', 'docs');
export const PUBLIC_DIR = path.join(process.cwd(), 'public');
export const ASSET_DIRNAME = 'docs-assets';

const PAGE_EXTENSIONS = ['.mdx', '.md'];
/** `meta.json`, and the per-language `meta.en.json` laid over it -- see `localizedMeta` in `source.ts`. */
function isMetaName(name: string): boolean {
  if (name === 'meta.json') return true;
  const code = /^meta\.(.+)\.json$/.exec(name)?.[1];
  return code !== undefined && isLocaleCode(code);
}

/** The meta file holding `locale`'s folder text: `meta.json` for the main language. */
function metaName(locale?: string): string {
  return locale && locale !== publishedLocales().defaultLocale ? `meta.${locale}.json` : 'meta.json';
}

export { ContentError } from './errors';

/** A path, relative to the content root, that is safe to touch. */
export function resolveContentPath(relative: string, options?: { allowRoot?: boolean }): string {
  const cleaned = String(relative ?? '').replace(/\\/g, '/').replace(/^\/+/, '');

  if (cleaned === '' || cleaned === '.') {
    if (options?.allowRoot) return CONTENT_DIR;
    throw new ContentError('A path is required.', 400);
  }

  if (path.isAbsolute(cleaned) || cleaned.includes('\0')) {
    throw new ContentError('Invalid path.', 400);
  }

  const absolute = path.resolve(CONTENT_DIR, cleaned);
  const prefix = CONTENT_DIR + path.sep;

  // `startsWith` on the resolved path is what actually stops `../` escapes
  if (absolute !== CONTENT_DIR && !absolute.startsWith(prefix)) {
    throw new ContentError('Path escapes the content directory.', 400);
  }

  return absolute;
}

export function toRelative(absolute: string): string {
  return path.relative(CONTENT_DIR, absolute).split(path.sep).join('/');
}

export function isPageFile(name: string): boolean {
  return PAGE_EXTENSIONS.includes(path.extname(name).toLowerCase());
}

export function isMetaFile(name: string): boolean {
  return isMetaName(name.toLowerCase());
}

/** Guard for routes that write: only docs files may be created or changed. */
export function assertWritableFile(absolute: string): void {
  const name = path.basename(absolute);
  if (!isPageFile(name) && !isMetaFile(name)) {
    throw new ContentError('Only .mdx, .md and meta.json files can be written.', 400);
  }
}

/* -------------------------------------------------------------------------- */
/*  Tree                                                                      */
/* -------------------------------------------------------------------------- */

export interface TreeEntry {
  kind: 'page' | 'folder';
  /** File or directory name, e.g. `getting-started.mdx`. */
  name: string;
  /** Path relative to the content root, POSIX separators. */
  path: string;
  /** Display title: frontmatter `title`, `meta.json` title, or the name. */
  title: string;
  /** Route the page is served at, for pages only. */
  url?: string;
  /** The Lucide icon named in a folder's `meta.json`, when it has one. */
  icon?: string;
  /** The `description` in a folder's `meta.json`: the line on its home page card. */
  description?: string;
  /**
   * For a folder, its title in each other language, from `meta.en.json` and
   * the like. A language missing here shows `title`, as the site does.
   */
  titles?: Record<string, string>;
  /** For a folder, its description in each other language. */
  descriptions?: Record<string, string>;
  /** `draft: true` in frontmatter: editable, but kept off the published site. */
  draft?: boolean;
  /**
   * The Discord roles the entry is restricted to: a page's `roles`
   * frontmatter, a folder's in its `meta.json`. A translation carries its
   * main-language page's, which is what the site goes by. Absent when
   * everyone may read it.
   */
  roles?: string[];
  /** For a page, the name its translations share: `essencial` for `essencial.en.mdx`. */
  key?: string;
  /** For a page, the language it is written in; the main language when the name has no suffix. */
  locale?: string;
  children?: TreeEntry[];
}

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---/;

/**
 * Pull the two fields the page tree needs straight out of the frontmatter
 * block. A full YAML parse is unnecessary here and the tree is read on every
 * editor load.
 */
function readFrontmatterSummary(source: string): {
  title?: string;
  draft: boolean;
  roles?: string[];
} {
  const block = FRONTMATTER.exec(source);
  if (!block) return { draft: false };

  const titleLine = /^title:\s*(.*)$/m.exec(block[1]);
  const draftLine = /^draft:\s*(.*)$/m.exec(block[1]);

  return {
    title: titleLine?.[1].trim().replace(/^["']|["']$/g, '') || undefined,
    draft: draftLine?.[1].trim() === 'true',
    // a list, so this one does take the parser -- but only in a page that has it
    roles: /^roles:/m.test(block[1]) ? frontmatterRoles(block[1]) : undefined,
  };
}

/** The `roles` of a frontmatter block, read the way the site reads them. */
function frontmatterRoles(yaml: string): string[] | undefined {
  try {
    const data: unknown = parseYaml(yaml);
    const roles = requiredRoles(
      data && typeof data === 'object' ? (data as { roles?: unknown }).roles : undefined,
    );
    return roles ?? undefined;
  } catch {
    // the site hides a page whose frontmatter it cannot read; nothing to list
    return undefined;
  }
}

interface MetaFile {
  title?: string;
  pages?: string[];
  /** A Lucide icon name, drawn beside the folder. */
  icon?: string;
  /** Shown under the folder's name on its home page card. */
  description?: string;
  root?: boolean;
  /** The Discord roles that may read what is in the folder. */
  roles?: unknown;
}

async function readMeta(dir: string, locale?: string): Promise<MetaFile | null> {
  try {
    const raw = await fs.readFile(path.join(dir, metaName(locale)), 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as MetaFile) : null;
  } catch {
    return null;
  }
}

/**
 * Apply the `meta.json` `pages` order. Names listed explicitly come first in
 * the given order; `...` marks where the rest goes (default: the end).
 */
function applyMetaOrder(entries: TreeEntry[], pages: string[] | undefined): TreeEntry[] {
  if (!pages || pages.length === 0) return sortNaturally(entries);

  // A list per name, not one entry: a page and a folder can share a name --
  // `discord.mdx` beside `discord/` is how a wiki gives a section a page of
  // its own -- and keyed singly, whichever came second replaced the first,
  // so the folder and every page in it vanished from the sidebar.
  const remaining = new Map<string, TreeEntry[]>();
  for (const entry of entries) {
    const name = basename(entry);
    remaining.set(name, [...(remaining.get(name) ?? []), entry]);
  }
  const before: TreeEntry[] = [];
  const after: TreeEntry[] = [];
  let bucket = before;
  let sawRest = false;

  for (const token of pages) {
    if (token === '...') {
      sawRest = true;
      bucket = after;
      continue;
    }
    // separators and external links have no file behind them
    if (token.startsWith('---') || token.startsWith('[') || token.startsWith('!')) continue;

    const named = remaining.get(token);
    if (named) {
      bucket.push(...sortNaturally(named));
      remaining.delete(token);
    }
  }

  const rest = sortNaturally([...remaining.values()].flat());
  return sawRest ? [...before, ...rest, ...after] : [...before, ...rest];
}

/**
 * The name `meta.json` lists an entry by. A translation is listed once for
 * all its languages -- `pages: ["essencial"]` orders `essencial.mdx` and
 * `essencial.en.mdx` alike -- so the language suffix is not part of it.
 */
function basename(entry: TreeEntry): string {
  return entry.kind === 'folder' ? entry.name : pageLanguage(entry.name).key;
}

function sortNaturally(entries: TreeEntry[]): TreeEntry[] {
  return [...entries].sort((a, b) => {
    // `index` is the folder's own landing page; keep it on top
    const aIndex = basename(a) === 'index';
    const bIndex = basename(b) === 'index';
    if (aIndex !== bIndex) return aIndex ? -1 : 1;

    if (a.kind !== b.kind) return a.kind === 'folder' ? 1 : -1;
    // by shared name first, so a page's translations sort side by side
    return (
      basename(a).localeCompare(basename(b), undefined, { numeric: true }) ||
      a.name.localeCompare(b.name, undefined, { numeric: true })
    );
  });
}

/** Route for a page, matching Fumadocs' slug rules. */
function pageUrl(relative: string, baseUrl: string, indexUrl = baseUrl): string {
  const withoutExtension = relative.replace(/\.mdx?$/i, '');
  const segments = withoutExtension.split('/').filter(Boolean);

  if (segments.at(-1) === 'index') segments.pop();
  // the docs index can live apart from the base -- see `docsIndexFor`
  if (segments.length === 0) return indexUrl;

  return [baseUrl, ...segments].join('/').replace(/\/+/g, '/') || baseUrl;
}

export async function readTree(baseUrl = '/docs', indexUrl = baseUrl): Promise<TreeEntry[]> {
  await fs.mkdir(CONTENT_DIR, { recursive: true });
  return readDirectory(CONTENT_DIR, baseUrl, indexUrl);
}

/**
 * For `.catch`: `fallback` when the file or folder no longer exists, which
 * happens when it is deleted or moved while the tree is being read. Any
 * other failure still throws.
 */
function ifVanished<T>(fallback: T): (error: unknown) => T {
  return (error) => {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return fallback;
    throw error;
  };
}

async function readDirectory(
  dir: string,
  baseUrl: string,
  indexUrl: string,
): Promise<TreeEntry[]> {
  // a folder removed between being listed and being read is simply gone
  const dirents = await fs.readdir(dir, { withFileTypes: true }).catch(ifVanished([]));
  const entries: TreeEntry[] = [];

  for (const dirent of dirents) {
    if (dirent.name.startsWith('.')) continue;
    const absolute = path.join(dir, dirent.name);
    const relative = toRelative(absolute);

    if (dirent.isDirectory()) {
      const meta = await readMeta(absolute);
      const titles: Record<string, string> = {};
      const descriptions: Record<string, string> = {};
      const { locales, defaultLocale } = publishedLocales();

      for (const locale of locales) {
        if (locale === defaultLocale) continue;
        const translated = await readMeta(absolute, locale);
        if (typeof translated?.title === 'string' && translated.title) titles[locale] = translated.title;
        if (typeof translated?.description === 'string' && translated.description) {
          descriptions[locale] = translated.description;
        }
      }

      entries.push({
        kind: 'folder',
        name: dirent.name,
        path: relative,
        // named as the site names it, which is not quite `humanise`
        title: meta?.title ?? fileTitle(dirent.name),
        icon: typeof meta?.icon === 'string' && meta.icon ? meta.icon : undefined,
        description:
          typeof meta?.description === 'string' && meta.description ? meta.description : undefined,
        titles,
        descriptions,
        roles: requiredRoles(meta?.roles) ?? undefined,
        children: await readDirectory(absolute, baseUrl, indexUrl),
      });
      continue;
    }

    if (!isPageFile(dirent.name)) continue;

    // as is a page deleted or renamed while the tree is read
    const source = await fs.readFile(absolute, 'utf8').catch(ifVanished(null));
    if (source === null) continue;
    const summary = readFrontmatterSummary(source);
    const language = pageLanguage(dirent.name);

    entries.push({
      kind: 'page',
      name: dirent.name,
      path: relative,
      title: summary.title ?? fileTitle(language.key),
      url: pageUrl(relative, baseUrl, indexUrl),
      draft: summary.draft,
      roles: summary.roles,
      key: language.key,
      locale: language.locale,
    });
  }

  // A translation is restricted as its main-language page is, whatever its
  // own frontmatter says -- see `withAccess` in `source.ts`.
  const { defaultLocale } = publishedLocales();
  for (const entry of entries) {
    if (entry.kind !== 'page' || entry.locale === defaultLocale) continue;

    const main = entries.find(
      (other) =>
        other.kind === 'page' &&
        other.name === `${entry.key}${path.extname(entry.name)}`,
    );
    if (main) entry.roles = main.roles;
  }

  const meta = await readMeta(dir);
  return applyMetaOrder(entries, meta?.pages);
}

export function humanise(name: string): string {
  return name
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\w/, (character) => character.toUpperCase());
}

/* -------------------------------------------------------------------------- */
/*  File operations                                                           */
/* -------------------------------------------------------------------------- */

export async function readPage(relative: string): Promise<{ path: string; mdx: string }> {
  const absolute = resolveContentPath(relative);
  if (!isPageFile(absolute)) throw new ContentError('Not a documentation page.', 400);

  try {
    return { path: toRelative(absolute), mdx: await fs.readFile(absolute, 'utf8') };
  } catch {
    throw new ContentError('Page not found.', 404);
  }
}

export async function writePage(
  relative: string,
  mdx: string,
  options: { reason?: 'save' | 'restore' } = {},
): Promise<{ path: string }> {
  const absolute = resolveContentPath(relative);
  assertWritableFile(absolute);

  // normalise to LF; git handles the checkout convention
  const next = mdx.replace(/\r\n?/g, '\n');
  const previous = await fs.readFile(absolute, 'utf8').catch(() => null);

  // Keep what is about to be replaced, before replacing it -- unless nothing
  // is: opening a page and saving it untouched is a common thing to do, and
  // it should not leave a version identical to the file beside it. A failure
  // here must not block the save either: losing a version is a nuisance,
  // losing the edit somebody just made is not.
  if (previous !== null && previous !== next) {
    await snapshot(toRelative(absolute), previous, options.reason ?? 'save').catch((error) => {
      console.error('[history] could not record a version', error);
    });
  }

  await fs.mkdir(path.dirname(absolute), { recursive: true });
  await fs.writeFile(absolute, next, 'utf8');

  return contentChanged({ path: toRelative(absolute) });
}

async function exists(absolute: string): Promise<boolean> {
  try {
    await fs.access(absolute, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export async function createPage(options: {
  dir: string;
  name: string;
  title: string;
  /** The language the page is written in. The suffix is added here, after slugify would have made the dot a dash. */
  locale?: string;
}): Promise<{ path: string }> {
  const slug = slugify(stripPageExtension(options.name)) || 'untitled';
  const dirAbsolute = resolveContentPath(options.dir || '.', { allowRoot: true });
  const absolute = path.join(dirAbsolute, `${slug}${suffixFor(options.locale)}.mdx`);

  resolveContentPath(toRelative(absolute)); // re-validate the joined path
  if (await exists(absolute)) throw new ContentError('A page with that name already exists.', 409);

  // Only `title`: an empty `description` would be dropped on the first save
  // anyway, and the editor offers the field regardless.
  const title = options.title.trim() || humanise(slug);
  const body = `---\ntitle: ${title}\n---\n\nStart writing here.\n`;

  await fs.mkdir(dirAbsolute, { recursive: true });
  await fs.writeFile(absolute, body, 'utf8');

  return contentChanged({ path: toRelative(absolute) });
}

export async function createFolder(options: {
  dir: string;
  name: string;
  title: string;
}): Promise<{ path: string }> {
  const slug = slugify(options.name) || 'untitled';
  const parent = resolveContentPath(options.dir || '.', { allowRoot: true });
  // The join is dynamic by design, but `resolveContentPath` has already
  // confined `parent` to the content directory, so there is nothing for
  // Turbopack to trace beyond it.
  const absolute = path.join(/*turbopackIgnore: true*/ parent, slug);

  resolveContentPath(toRelative(absolute));
  if (await exists(absolute)) throw new ContentError('That folder already exists.', 409);

  await fs.mkdir(absolute, { recursive: true });
  await fs.writeFile(
    path.join(absolute, 'meta.json'),
    `${JSON.stringify({ title: options.title.trim() || humanise(slug), pages: ['...'] }, null, 2)}\n`,
    'utf8',
  );

  return contentChanged({ path: toRelative(absolute) });
}

/** The `.en` a page name carries for `locale`; empty for the main language or none. */
function suffixFor(locale: string | undefined): string {
  if (!locale) return '';
  if (!readSiteConfig().i18n.locales.includes(locale)) {
    throw new ContentError(`Unknown language "${locale}".`, 400);
  }
  return localeSuffix(locale, publishedLocales().defaultLocale);
}

/**
 * Copy a page next to itself, picking the first free `-copy` name so repeated
 * duplication never overwrites an earlier copy.
 *
 * The copy stays in the original's language: `essencial.en.mdx` becomes
 * `essencial-copy.en.mdx`, not `essencial.en-copy.mdx`, which no longer reads
 * as English and would land in the main language.
 */
export async function duplicatePage(relative: string): Promise<{ path: string }> {
  const source = resolveContentPath(relative);
  if (!isPageFile(source)) throw new ContentError('Only pages can be duplicated.', 400);

  const mdx = await fs.readFile(source, 'utf8').catch(() => {
    throw new ContentError('Page not found.', 404);
  });

  const directory = path.dirname(source);
  const { key, locale, extension } = pageLanguage(path.basename(source));
  const suffix = localeSuffix(locale, publishedLocales().defaultLocale);

  let target = path.join(directory, `${key}-copy${suffix}${extension}`);
  for (let index = 2; await exists(target); index++) {
    target = path.join(directory, `${key}-copy-${index}${suffix}${extension}`);
    if (index > 100) throw new ContentError('Too many copies of that page.', 409);
  }

  await fs.writeFile(target, withSuffixedTitle(mdx, ' (copy)'), 'utf8');
  return contentChanged({ path: toRelative(target) });
}

/**
 * Start a page's translation into `locale`: its sibling file in that
 * language, beginning as a copy of the page so there is something to
 * translate rather than a blank sheet.
 */
export async function translatePage(relative: string, locale: string): Promise<{ path: string }> {
  const source = resolveContentPath(relative);
  if (!isPageFile(source)) throw new ContentError('Only pages can be translated.', 400);

  const { locales } = publishedLocales();
  if (!locales.includes(locale)) {
    throw new ContentError(`"${locale}" is not a published language.`, 400);
  }

  const mdx = await fs.readFile(source, 'utf8').catch(() => {
    throw new ContentError('Page not found.', 404);
  });

  const { key, locale: current, extension } = pageLanguage(path.basename(source));
  if (current === locale) throw new ContentError('The page is already in that language.', 400);

  const target = path.join(path.dirname(source), `${key}${suffixFor(locale)}${extension}`);
  resolveContentPath(toRelative(target));
  if (await exists(target)) throw new ContentError('That translation already exists.', 409);

  await fs.writeFile(target, mdx, 'utf8');
  return contentChanged({ path: toRelative(target) });
}

/**
 * Append to the frontmatter `title` so the copy is distinguishable.
 *
 * Written with the same YAML library the editor saves with, so the copy is
 * already in the editor's style. Quoting it unconditionally instead left a
 * file that changed on its first save -- `title: "A page (copy)"` became
 * `title: A page (copy)` -- which is exactly the formatting drift the
 * round-trip guarantee exists to prevent.
 */
function withSuffixedTitle(mdx: string, suffix: string): string {
  const block = FRONTMATTER.exec(mdx);
  if (!block) return mdx;

  const updated = block[0].replace(/^title:\s*(.*)$/m, (_line, value: string) => {
    const trimmed = value.trim().replace(/^["']|["']$/g, '');
    // `stringify` of a lone scalar ends with a newline; the caller owns it
    return `title: ${stringifyYaml(trimmed + suffix).trimEnd()}`;
  });

  return updated + mdx.slice(block[0].length);
}

export async function removeEntry(relative: string): Promise<void> {
  const absolute = resolveContentPath(relative);
  const stats = await fs.stat(absolute).catch(() => null);
  if (!stats) throw new ContentError('Not found.', 404);

  if (stats.isDirectory()) {
    await fs.rm(absolute, { recursive: true, force: true });
    await contentChanged(null);
    return;
  }

  assertWritableFile(absolute);

  // a deleted page stays recoverable: its last state becomes a version
  const last = await fs.readFile(absolute, 'utf8').catch(() => null);
  if (last !== null) {
    await snapshot(toRelative(absolute), last, 'delete').catch((error) => {
      console.error('[history] could not record a version', error);
    });
  }

  await fs.rm(absolute, { force: true });
  await contentChanged(null);
}

export async function moveEntry(from: string, to: string): Promise<{ path: string }> {
  const source = resolveContentPath(from);
  const target = resolveContentPath(to);

  const stats = await fs.stat(source).catch(() => null);
  if (!stats) throw new ContentError('Source not found.', 404);
  if (!stats.isDirectory()) assertWritableFile(target);
  if (await exists(target)) throw new ContentError('The destination already exists.', 409);

  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.rename(source, target);

  // a page keeps its past through a rename
  if (!stats.isDirectory()) {
    await moveHistory(toRelative(source), toRelative(target)).catch((error) => {
      console.error('[history] could not follow the rename', error);
    });
  }

  return contentChanged({ path: toRelative(target) });
}

/**
 * Rename a folder: its title, and its directory when that follows the title.
 *
 * A folder has two names. The directory is the URL segment and is plain
 * ASCII; the title in `meta.json` is what the sidebar and the site show, and
 * is where the accents live. Renaming used to move the directory and leave
 * the title alone, so typing "Configurações" changed the URL and nothing a
 * reader could see.
 */
export async function renameFolder(
  from: string,
  title: string,
  locale?: string,
): Promise<{ path: string }> {
  const source = resolveContentPath(from);
  const stats = await fs.stat(source).catch(() => null);
  if (!stats?.isDirectory()) throw new ContentError('Folder not found.', 404);

  const wanted = title.trim();
  if (!wanted) throw new ContentError('A name is required.', 400);

  // In another language only the title changes. The directory is the URL
  // every language shares, so it follows the main language's title alone.
  if (metaName(locale) !== 'meta.json') {
    const translated = (await readMeta(source, locale)) ?? {};
    await fs.writeFile(
      path.join(source, metaName(locale)),
      `${JSON.stringify({ ...translated, title: wanted }, null, 2)}\n`,
      'utf8',
    );
    return contentChanged({ path: toRelative(source) });
  }

  const name = path.basename(source);
  const meta = (await readMeta(source)) ?? {};
  const slug = folderSlugFor({ name, title: meta.title ?? humanise(name) }, wanted);
  const target = path.join(/*turbopackIgnore: true*/ path.dirname(source), slug);

  if (target !== source) {
    resolveContentPath(toRelative(target));
    // Windows compares names without case, so a folder is "in the way" of
    // its own re-capitalised name; anything else really is another entry
    const sameEntry = target.toLowerCase() === source.toLowerCase();
    if (!sameEntry && (await exists(target))) {
      throw new ContentError('A folder with that name already exists.', 409);
    }
    await fs.rename(source, target);
  }

  // `pages` first when the file is new, so the folder keeps listing its pages
  const next: MetaFile = meta.pages ? { ...meta, title: wanted } : { title: wanted, pages: ['...'] };
  await fs.writeFile(path.join(target, 'meta.json'), `${JSON.stringify(next, null, 2)}\n`, 'utf8');

  return contentChanged({ path: toRelative(target) });
}

/**
 * Restrict a page or a folder to Discord roles, or with none open it again.
 *
 * A folder's go in its `meta.json`, a page's in its frontmatter -- with the
 * entry, so a rename or a move cannot leave the restriction behind. For a
 * translation it is the main-language page that is written: that is the one
 * the site reads, for every language.
 */
export async function setAccess(
  relative: string,
  roles: string[],
): Promise<{ path: string; roles: string[] }> {
  const wanted = requiredRoles(roles) ?? [];
  const absolute = resolveContentPath(relative);

  const stats = await fs.stat(absolute).catch(() => null);
  if (!stats) throw new ContentError('Not found.', 404);

  if (stats.isDirectory()) {
    const { roles: _previous, ...rest } = (await readMeta(absolute)) ?? {};
    // `pages` when the file is new, so the folder keeps listing its pages
    const meta = rest.pages ? rest : { ...rest, pages: ['...'] };
    const next = wanted.length > 0 ? { ...meta, roles: wanted } : meta;

    await fs.writeFile(path.join(absolute, 'meta.json'), `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    return contentChanged({ path: toRelative(absolute), roles: wanted });
  }

  if (!isPageFile(absolute)) throw new ContentError('Only pages and folders can be restricted.', 400);

  const { key, extension } = pageLanguage(path.basename(absolute));
  const main = path.join(path.dirname(absolute), `${key}${extension}`);
  const target = (await exists(main)) ? main : absolute;

  const mdx = await fs.readFile(target, 'utf8');
  await writePage(toRelative(target), withRoles(mdx, wanted));

  return { path: toRelative(target), roles: wanted };
}

/** `mdx` with its frontmatter `roles` set, or removed when there are none. */
function withRoles(mdx: string, roles: string[]): string {
  const block = FRONTMATTER.exec(mdx);

  let data: Record<string, unknown> = {};
  if (block) {
    let parsed: unknown;
    try {
      parsed = parseYaml(block[1]);
    } catch {
      parsed = null;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new ContentError('The page has frontmatter that cannot be read.', 422);
    }
    data = { ...(parsed as Record<string, unknown>) };
  }

  delete data.roles;
  if (roles.length > 0) data.roles = roles;

  const body = block ? mdx.slice(block[0].length) : `\n\n${mdx}`;
  if (Object.keys(data).length === 0) return body.replace(/^\s+/, '');

  // the options the editor saves with, so its next save changes nothing
  const yaml = stringifyYaml(data, {
    lineWidth: 0,
    defaultStringType: 'PLAIN',
    defaultKeyType: 'PLAIN',
  }).trimEnd();

  return `---\n${yaml}\n---${body}`;
}

/** A folder's meta file -- `meta.json`, or with `locale` the one for that language. */
export async function readMetaFile(relativeDir: string, locale?: string): Promise<MetaFile> {
  const dir = resolveContentPath(relativeDir || '.', { allowRoot: true });
  assertKnownLocale(locale);
  return (await readMeta(dir, locale)) ?? {};
}

export async function writeMetaFile(
  relativeDir: string,
  meta: MetaFile,
  locale?: string,
): Promise<void> {
  const dir = resolveContentPath(relativeDir || '.', { allowRoot: true });
  assertKnownLocale(locale);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, metaName(locale)), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  await contentChanged(null);
}

function assertKnownLocale(locale: string | undefined): void {
  if (locale && !readSiteConfig().i18n.locales.includes(locale)) {
    throw new ContentError(`Unknown language "${locale}".`, 400);
  }
}

/**
 * `guide.mdx` typed into a name field means the page `guide`.
 *
 * Without this, slugify turns the dot into a dash and the file lands as
 * `guide-mdx.mdx`; rename has the matching problem and produces
 * `guide.mdx.mdx`, because it appends the extension it found.
 */
export function stripPageExtension(name: string): string {
  return name.replace(/\.mdx?$/i, '');
}

export { slugify } from '../slug';
