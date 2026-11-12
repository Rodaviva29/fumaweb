import 'server-only';

import fs from 'node:fs/promises';
import path from 'node:path';
import { stringify as stringifyYaml } from 'yaml';

import { FALLBACK_LOCALE, LOCALE_CODES } from '../shared';
import { docsBaseFor, readSiteConfig } from '../site-config';
import { invalidateContent } from '../source';
import { CONTENT_DIR, humanise, resolveContentPath, toRelative } from './content';
import { ContentError } from './errors';
import { snapshot } from './history';
import {
  composePage,
  convertPage,
  parseWikiIndex,
  targetFor,
  type IndexEntry,
} from './wiki-markdown';

/**
 * Magic Import: a whole documentation site, read over HTTP and written into
 * `content/docs` as MDX.
 *
 * It works because of `llms.txt`. A docs platform that publishes one is
 * handing out a machine-readable table of contents -- every page, in the
 * order it chose, with a title and a one-line description, and each linked to
 * its own Markdown source. That is the entire index this needs, so there is
 * no crawler here and no HTML parsing: one request for the index, one per
 * page, and the conversion in `wiki-markdown.ts` does the rest.
 *
 * Two steps on purpose. `planImport` reads the index and says what *would*
 * happen -- which files, which language, which ones already exist -- and
 * `runImport` does it. Importing forty pages over somebody's existing tree is
 * not an action to take on a single click without showing the list first.
 */

/** No wiki is this big, and a runaway index should not fill the disk. */
const MAX_PAGES = 400;

/** A documentation page is a few KB; a megabyte of it is something else. */
const MAX_PAGE_BYTES = 2 * 1024 * 1024;

const REQUEST_TIMEOUT_MS = 20_000;

/** Enough to be quick, few enough to stay a polite guest on their server. */
const CONCURRENCY = 6;

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

export interface ImportOptions {
  /** The wiki's address, or its `llms.txt` directly. */
  url: string;
  /** Which language the wiki's unprefixed pages are written in. */
  sourceLocale: string;
  /** Folder under the content root to import into, '' for the root. */
  dir: string;
  /** Replace pages that are already there. Off, they are reported as skipped. */
  overwrite: boolean;
}

export interface PlannedPage {
  /** Absolute URL of the Markdown source. */
  source: string;
  title: string;
  description: string;
  /** The heading it was listed under in `llms.txt`. */
  section: string;
  /** Destination path, relative to the content root. */
  target: string;
  locale: string;
  /** A file is already there, so importing replaces it. */
  exists: boolean;
}

export interface ImportPlan {
  /** The wiki's own name, from the index. */
  title: string;
  summary: string;
  /** The index that was read, so the panel can say where this came from. */
  index: string;
  origin: string;
  pages: PlannedPage[];
  /** Pages the index listed beyond `MAX_PAGES`, which are not offered. */
  truncated: number;
}

export interface ImportResult {
  imported: { source: string; target: string }[];
  skipped: { source: string; target: string; reason: 'exists' }[];
  failed: { source: string; error: string }[];
  /** `meta.json` files written for folders that did not have one. */
  folders: string[];
}

/* -------------------------------------------------------------------------- */
/*  Fetching                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * The address, as something safe to request.
 *
 * The editor is a trusted role -- content under `content/docs` is executed by
 * the renderer, so anyone who can write a page can already run code on the
 * server -- but that is a reason to keep this narrow rather than to let it
 * go. Without the check below, a text field in the editor is a way to make
 * the server fetch arbitrary URLs on whatever network it sits in, including
 * the loopback and link-local addresses that cloud metadata services answer
 * on. Nothing about importing a public wiki needs that.
 */
function parseWikiUrl(input: string): URL {
  const trimmed = input.trim();
  if (!trimmed) throw new ContentError('A wiki address is required.', 400);

  let url: URL;
  try {
    url = new URL(/^[a-z][\w+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    throw new ContentError('That does not look like a web address.', 400);
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ContentError('Only http and https addresses can be imported.', 400);
  }

  const host = url.hostname.toLowerCase();

  // An intranet wiki is a real thing to import, and the check below would
  // refuse one. Opt in deliberately, per deployment, rather than by typing a
  // different address -- which is also what lets the end-to-end test import
  // from a fixture server on the loopback.
  if (process.env.FUMAWEB_IMPORT_ALLOW_PRIVATE === '1') return url;

  const blocked =
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '[::1]' ||
    host === '0.0.0.0' ||
    // a hostname with no dot is a machine on the local network, not a wiki
    !host.includes('.') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host);

  if (blocked) {
    throw new ContentError('Only public addresses can be imported.', 400);
  }

  return url;
}

async function fetchText(url: string, what: string): Promise<string> {
  let response: Response;

  try {
    response = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        // Named so the other site's logs show what this is. Deliberately not
        // the user's address: they are importing a public page, not
        // introducing themselves to its owner.
        'user-agent': 'fumaweb-magic-import/1.0 (+docs importer)',
        accept: 'text/markdown, text/plain, text/*;q=0.9, */*;q=0.5',
      },
      // this is somebody else's live site, and the plan and the run should
      // not disagree because one of them was served from a cache
      cache: 'no-store',
    });
  } catch (error) {
    const reason = error instanceof Error && error.name === 'TimeoutError' ? 'timed out' : 'failed';
    throw new ContentError(`The request for ${what} ${reason}.`, 502);
  }

  if (!response.ok) {
    throw new ContentError(`${what} answered ${response.status}.`, 502);
  }

  const length = Number(response.headers.get('content-length') ?? '0');
  if (length > MAX_PAGE_BYTES) {
    throw new ContentError(`${what} is too large to import.`, 502);
  }

  const text = await response.text();
  if (text.length > MAX_PAGE_BYTES) {
    throw new ContentError(`${what} is too large to import.`, 502);
  }

  return text;
}

/** Run `work` over `items`, a few at a time, keeping the input order. */
async function pooled<In, Out>(
  items: In[],
  limit: number,
  work: (item: In) => Promise<Out>,
): Promise<Out[]> {
  const results = new Array<Out>(items.length);
  let next = 0;

  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await work(items[index]);
    }
  });

  await Promise.all(workers);
  return results;
}

/* -------------------------------------------------------------------------- */
/*  Planning                                                                  */
/* -------------------------------------------------------------------------- */

function indexCandidates(url: URL): string[] {
  // the address of an `llms.txt` is already the index
  if (/llms(?:-full)?\.txt$/i.test(url.pathname)) return [url.toString()];

  const origin = url.origin;
  const base = url.pathname.replace(/\/+$/, '');

  // A wiki served from a subpath keeps its index there, but most are at the
  // root -- try both rather than making the author know which.
  return base ? [`${origin}${base}/llms.txt`, `${origin}/llms.txt`] : [`${origin}/llms.txt`];
}

export async function planImport(options: ImportOptions): Promise<ImportPlan> {
  const url = parseWikiUrl(options.url);
  const candidates = indexCandidates(url);

  let index = '';
  let text = '';
  let lastError: unknown = null;

  for (const candidate of candidates) {
    try {
      text = await fetchText(candidate, 'the index (llms.txt)');
      index = candidate;
      break;
    } catch (error) {
      lastError = error;
    }
  }

  if (!index) {
    throw lastError instanceof ContentError
      ? new ContentError(
          `No llms.txt was found at ${url.origin}. ${lastError.message} A wiki has to publish one to be imported.`,
          502,
        )
      : new ContentError(`No llms.txt was found at ${url.origin}.`, 502);
  }

  const parsed = parseWikiIndex(text, index);
  if (parsed.entries.length === 0) {
    throw new ContentError('That llms.txt lists no pages of its own.', 502);
  }

  const context = targetContext(options);
  const offered = parsed.entries.slice(0, MAX_PAGES);

  const pages = await Promise.all(
    offered.map(async (entry): Promise<PlannedPage | null> => {
      const target = targetFor(entry.url, context);
      if (!target) return null;

      return {
        source: entry.url,
        title: entry.title || humanise(path.basename(target.slug)),
        description: entry.description,
        section: entry.section,
        target: target.path,
        locale: target.locale,
        exists: await pageExists(target.path),
      };
    }),
  );

  return {
    title: parsed.title,
    summary: parsed.summary,
    index,
    origin: new URL(index).origin,
    pages: pages.filter((page): page is PlannedPage => page !== null),
    truncated: Math.max(0, parsed.entries.length - offered.length),
  };
}

function targetContext(options: ImportOptions) {
  return {
    locales: LOCALE_CODES as readonly string[],
    sourceLocale: LOCALE_CODES.includes(options.sourceLocale as never)
      ? options.sourceLocale
      : readSiteConfig().i18n.defaultLocale,
    // fixed by `defineI18n({ defaultLanguage: FALLBACK_LOCALE })` in
    // `src/lib/source.ts`: an unsuffixed file is written in that language
    unsuffixedLocale: FALLBACK_LOCALE,
    dir: options.dir,
  };
}

async function pageExists(relative: string): Promise<boolean> {
  try {
    await fs.access(resolveContentPath(relative));
    return true;
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/*  Running                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Import the selected pages.
 *
 * The plan is rebuilt here rather than taken from the request. The browser
 * sends which *source URLs* it wants, and every destination path is derived
 * again on this side -- so a tampered request can choose fewer pages or
 * different ones, but it cannot choose where a page is written. (The path
 * would still be confined to `content/docs` by `resolveContentPath`; this
 * means the question never reaches it.)
 */
export async function runImport(
  options: ImportOptions & { pages?: string[] },
): Promise<ImportResult> {
  const plan = await planImport(options);

  const wanted = options.pages?.length ? new Set(options.pages) : null;
  const selected = wanted ? plan.pages.filter((page) => wanted.has(page.source)) : plan.pages;

  if (selected.length === 0) {
    throw new ContentError('None of the selected pages are in that wiki’s index.', 400);
  }

  const result: ImportResult = { imported: [], skipped: [], failed: [], folders: [] };

  const outcomes = await pooled(selected, CONCURRENCY, async (page) => {
    if (page.exists && !options.overwrite) {
      return { kind: 'skipped' as const, page };
    }

    try {
      const markdown = await fetchText(page.source, page.target);

      const { title, body } = convertPage(markdown, {
        origin: plan.origin,
        locales: LOCALE_CODES as readonly string[],
        docsBase: docsBaseFor(readSiteConfig()),
        dir: options.dir,
      });

      const mdx = composePage({
        // the page's own `#` heading wins: `llms.txt` abbreviates, and the
        // heading is what the wiki actually calls the page
        title: title || page.title || humanise(path.basename(page.target, '.mdx')),
        description: page.description,
        body,
        stringifyYaml,
      });

      await writeImported(page.target, mdx);
      return { kind: 'imported' as const, page };
    } catch (error) {
      return {
        kind: 'failed' as const,
        page,
        error: error instanceof Error ? error.message : 'Unknown error.',
      };
    }
  });

  for (const outcome of outcomes) {
    if (outcome.kind === 'imported') {
      result.imported.push({ source: outcome.page.source, target: outcome.page.target });
    } else if (outcome.kind === 'skipped') {
      result.skipped.push({
        source: outcome.page.source,
        target: outcome.page.target,
        reason: 'exists',
      });
    } else {
      result.failed.push({ source: outcome.page.source, error: outcome.error });
    }
  }

  result.folders = await writeFolderMeta(result.imported.map((entry) => entry.target), selected);

  // Once, at the end, rather than per page: this is what tells the renderer
  // that what it read from disk is stale, and forty of them would be
  // thirty-nine writes to the version file for no added effect.
  await invalidateContent();

  return result;
}

/**
 * Write one imported page.
 *
 * `writePage` in `content.ts` is deliberately not reused: it invalidates the
 * content on every call, which is wrong forty times over for one import. The
 * part that does matter -- keeping what is about to be replaced -- is kept,
 * so re-importing over an edited page leaves the edit in the page's history
 * rather than destroying it.
 */
async function writeImported(relative: string, mdx: string): Promise<void> {
  const absolute = resolveContentPath(relative);
  const next = mdx.replace(/\r\n?/g, '\n');

  const previous = await fs.readFile(absolute, 'utf8').catch(() => null);
  if (previous !== null && previous !== next) {
    await snapshot(toRelative(absolute), previous, 'save').catch((error) => {
      console.error('[import] could not record a version', error);
    });
  }

  await fs.mkdir(path.dirname(absolute), { recursive: true });
  await fs.writeFile(absolute, next, 'utf8');
}

/**
 * Give the folders the import created a `meta.json`.
 *
 * Without one, the sidebar sorts a wiki alphabetically and calls each folder
 * by its slug -- `comece-aqui` above `sistemas-do-servidor` because `c` is
 * before `s`, which is not the order the wiki put them in or the name it uses
 * for them. The index already carries both: the order the pages were listed
 * in, and the section headings they were listed under.
 *
 * Only ever written where there is no `meta.json` already. An existing one is
 * somebody's arrangement of their own sidebar, and an import is not a reason
 * to overwrite it.
 */
async function writeFolderMeta(
  imported: string[],
  planned: PlannedPage[],
): Promise<string[]> {
  /** Order and section for each folder, from the order the index listed. */
  const folders = new Map<string, { pages: string[]; sections: string[] }>();

  const positionOf = new Map(planned.map((page, index) => [page.target, index]));
  const sorted = [...imported].sort(
    (a, b) => (positionOf.get(a) ?? 0) - (positionOf.get(b) ?? 0),
  );

  for (const target of sorted) {
    const page = planned.find((candidate) => candidate.target === target);
    const segments = target.split('/');
    const name = segments.pop() ?? '';

    // every ancestor, so an intermediate folder with no page of its own
    // still gets a title
    for (let depth = segments.length; depth >= 1; depth--) {
      const dir = segments.slice(0, depth).join('/');
      const entry = folders.get(dir) ?? { pages: [], sections: [] };

      if (depth === segments.length) {
        // `pages` lists names without their extension or locale suffix, and
        // a translation is the same entry as its original
        const stem = name.replace(/(?:\.[a-z]{2}(?:-[a-z]{2})?)?\.mdx?$/i, '');
        if (!entry.pages.includes(stem)) entry.pages.push(stem);
      } else {
        const child = segments[depth];
        if (child && !entry.pages.includes(child)) entry.pages.push(child);
      }

      // Only the folder that directly holds the page is named after its
      // section. An ancestor collecting the sections of everything beneath it
      // ends up titled by whichever section happens to have the most pages --
      // so the folder a whole wiki was imported into came out called "Server
      // systems" rather than anything to do with the wiki.
      if (depth === segments.length && page?.section) entry.sections.push(page.section);

      folders.set(dir, entry);
    }
  }

  const written: string[] = [];

  for (const [dir, entry] of folders) {
    const absolute = path.join(resolveContentPath(dir || '.', { allowRoot: true }), 'meta.json');

    try {
      await fs.access(absolute);
      continue; // theirs, left alone
    } catch {
      // not there: write one
    }

    const meta = {
      title: commonest(entry.sections) || humanise(path.basename(dir)),
      // `...` so a page added later appears rather than being hidden by an
      // order that does not mention it
      pages: [...entry.pages, '...'],
    };

    await fs.mkdir(path.dirname(absolute), { recursive: true });
    await fs.writeFile(absolute, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
    written.push(toRelative(absolute));
  }

  return written;
}

/**
 * The section heading most of a folder's pages were listed under.
 *
 * A folder usually maps to exactly one heading in the index, but not always --
 * a stray page filed elsewhere should not get to name the folder, so the
 * majority wins rather than the first one seen.
 */
function commonest(values: string[]): string {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);

  let best = '';
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }

  return best;
}

/** Folders already in the tree, offered as import destinations. */
export async function importDestinations(): Promise<string[]> {
  const dirs: string[] = [];

  async function walk(absolute: string, prefix: string, depth: number): Promise<void> {
    if (depth > 2) return;

    const entries = await fs.readdir(absolute, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      dirs.push(relative);
      await walk(path.join(absolute, entry.name), relative, depth + 1);
    }
  }

  await walk(CONTENT_DIR, '', 0);
  return dirs.sort();
}
