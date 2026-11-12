import 'server-only';

import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { localMd } from '@fumadocs/local-md';
import { defineI18n } from 'fumadocs-core/i18n';
import { createGetUrl, dynamicLoader, llms, type LoaderPlugin } from 'fumadocs-core/source';
import { lucideIconsPlugin } from 'fumadocs-core/source/lucide-icons';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { z } from 'zod';
import { FALLBACK_LOCALE, docsRoute } from './shared';
import { docsBaseFor, docsIndexFor, readSiteConfig } from './site-config';

/**
 * The data behind the published site, read from `content/docs` **at request
 * time**.
 *
 * This is what makes the editor worth having on a deployed site. The pages
 * used to be compiled into the bundle by the `fumadocs-mdx` macro, which made
 * the build a snapshot: a page written in the editor sat on disk, visible in
 * the editor's own file tree, and 404ed on the site until someone rebuilt the
 * image -- and since a platform builds from the git clone and not from the
 * volume, that rebuild could never pick it up at all.
 *
 * `@fumadocs/local-md` scans and compiles the same files on demand instead, so
 * what the editor saves is what the next request serves. The cost is that
 * content is executed rather than bundled: everything under `content/docs`
 * runs as JavaScript in this process, so write access to that directory is
 * equivalent to write access to the server.
 */

/**
 * `draft: true` keeps a page out of the published site while leaving it fully
 * editable. The editor shows it with a badge; the site behaves as if it does
 * not exist until it is published.
 */
export const docsPageSchema = pageSchema.extend({
  draft: z.boolean().optional(),
});

const docs = localMd({
  dir: 'content/docs',
  frontmatterSchema: docsPageSchema,
  metaSchema,
});

/**
 * Drafts are dropped from the storage before the page tree is built, so they
 * disappear from the tree, search, the sitemap and `llms.txt` together --
 * there is no route left that could leak an unpublished page.
 *
 * A plugin rather than `update(...).files(...)`, which is documented as
 * operating on a *static* source and does not apply to this one.
 */
function withoutDrafts(): LoaderPlugin {
  return {
    name: 'fumaweb:drafts',
    // before the page tree is generated, which is what `transformStorage` is for
    transformStorage({ storage }) {
      if (readSiteConfig().publishing.includeDrafts) return;

      for (const path of storage.getFiles()) {
        const file = storage.read(path);
        if (file?.format !== 'page') continue;

        // Nested, not hoisted: the source lifts `title`, `description` and
        // `icon` onto the page data and leaves every other field under
        // `frontmatter`. Read in the old place this was always `undefined`,
        // and every draft was published.
        const { frontmatter } = file.data as { frontmatter?: { draft?: boolean } };
        if (frontmatter?.draft === true) storage.delete(path);
      }
    },
  };
}

const languages = readSiteConfig().i18n;

/**
 * Languages, when more than one is configured.
 *
 * `parser: 'dot'` means a translation is a sibling file -- `intro.pt-br.mdx`
 * next to `intro.mdx` -- so a page and its translations stay together in the
 * editor's sidebar rather than in a parallel directory tree.
 *
 * `defaultLanguage` here is **which language an unsuffixed file is written
 * in**, and it is deliberately fixed. Which language answers on the bare
 * URLs is a separate, configurable thing (`i18n.defaultLocale`, resolved in
 * `src/lib/locale.ts`). Tying the two together would mean that switching the
 * main language silently reinterpreted every existing `intro.mdx` as being
 * written in the new one -- the English content would simply be relabelled
 * rather than translated.
 *
 * `fallbackLanguage` means an untranslated page still answers instead of
 * 404ing, so turning a language on never breaks a link.
 */
export const i18n = defineI18n({
  languages: languages.locales,
  defaultLanguage: FALLBACK_LOCALE,
  hideLocale: 'default-locale',
  parser: 'dot',
  fallbackLanguage: FALLBACK_LOCALE,
});

/** `undefined` when only one language is configured, which keeps the single-language page tree shape. */
export const i18nEnabled = languages.enabled;

// Kept rather than inlined: its `invalidate()` is what drops the source's
// own per-file cache, and the loader only calls it when asked.
const docsSource = docs.dynamicSource();

const docsLoader = dynamicLoader(docsSource, {
  baseUrl: docsRoute,
  i18n: i18nEnabled ? i18n : undefined,
  // Built per call rather than fixed by `baseUrl`, because the base is a
  // setting: with the `/docs` prefix turned off every page URL starts at `/`.
  // The page tree caches what this returns, so saving the settings
  // invalidates the content -- see the config route.
  //
  // The index page is the exception when the home page keeps `/`: it has no
  // slugs to tell it apart from the home page, so it stays on `/docs`.
  url: (slugs, locale) => {
    const config = readSiteConfig();
    const base = slugs.length === 0 ? docsIndexFor(config) : docsBaseFor(config);

    return createGetUrl(base, i18nEnabled ? i18n : undefined)(slugs, locale);
  },
  plugins: [lucideIconsPlugin(), withoutDrafts()],
});

/**
 * The loader output, rebuilt only when the content is invalidated.
 *
 * Every route awaits this instead of importing a ready-made `source`, because
 * the files it describes can change between two requests.
 */
/**
 * A token rewritten whenever the content changes, and read back before
 * serving.
 *
 * The obvious design -- the editor calls an `invalidate()` the renderer can
 * see -- does not survive Next's module graph: route handlers and page
 * renders are compiled into separate bundles, so each gets its own instance
 * of this module and its own loader. Measured here, the editor's invalidation
 * reached the handler's copy and never the renderer's: a new or deleted page
 * showed up (the directory is re-scanned either way) while an edit to an
 * existing page went on serving the previous text, which is the worst of both
 * -- it looks like it works.
 *
 * A file is the one channel both sides share. It holds a token rather than
 * carrying the signal in its mtime, which was the first attempt and failed
 * quietly: two saves a few milliseconds apart landed in the same filesystem
 * timestamp tick on a bind mount, so the second looked like no change at all
 * and the page went on serving the first. A token that is simply different
 * every time has no resolution to run out of.
 *
 * Writing it is one small write; reading it is one small read per request,
 * and it would keep working if the server were ever run as more than one
 * process.
 */
const VERSION_FILE = path.join(process.cwd(), '.data', 'content-version');

let seenVersion: string | null = null;

async function versionOnDisk(): Promise<string> {
  try {
    return await fs.readFile(VERSION_FILE, 'utf8');
  } catch {
    // never written: nothing has been edited since the server started
    return '';
  }
}

/**
 * Forget what was read from disk, in this process.
 *
 * Both caches are dropped. The loader's is the page tree, and dropping it
 * makes the source re-scan the directory, which covers a page that appeared
 * or disappeared. A page edited in place is still in that scan and its parsed
 * form is cached per path, so the source's own cache has to go too.
 */
function forgetContent(): void {
  docsSource.invalidate?.();
  docsLoader.invalidate();
}

/**
 * Tell every part of the server that the content changed.
 *
 * Called by the editor after it writes, renames or deletes a page. This is
 * why no file watcher is needed -- which also sidesteps the one that could
 * not work: a Docker bind mount on Windows or macOS delivers no file events,
 * so a watcher-based setup went on serving stale pages there.
 */
export async function invalidateContent(): Promise<void> {
  forgetContent();

  const token = `${Date.now()}-${randomUUID()}`;

  try {
    await fs.mkdir(path.dirname(VERSION_FILE), { recursive: true });
    await fs.writeFile(VERSION_FILE, token, 'utf8');
    seenVersion = token;
  } catch (error) {
    // The site still serves; it just may not notice this edit until the next
    // one. Worth a line in the log rather than failing somebody's save.
    console.error('[source] could not stamp the content version', error);
  }
}

/**
 * The loader output, rebuilt when the content has changed under it.
 *
 * Every route awaits this instead of importing a ready-made `source`, because
 * the files it describes can change between two requests.
 */
export async function getSource() {
  const version = await versionOnDisk();

  let changed = false;

  if (seenVersion === null) {
    seenVersion = version;
    changed = true;
  } else if (version !== seenVersion) {
    seenVersion = version;
    forgetContent();
    changed = true;
  }

  const source = await docsLoader.get();
  if (changed) warmPages(source);

  return source;
}

let warming = 0;

/**
 * Compile every page in the background, so no reader waits for it.
 *
 * A page is compiled the first time it is opened, and the first compile in a
 * process also loads the syntax highlighter -- measured here, about three
 * seconds for the first page with a code block after a restart, against a few
 * dozen milliseconds once it is warm. Whoever opened it paid that. This pays
 * it once, off the request, when the server first serves and again whenever
 * the content changes.
 *
 * Started a moment later rather than at once: compiling holds the one thread
 * the server has, and run immediately it made the request that triggered it
 * wait for every page instead of its own. One page at a time, and a run that
 * has been overtaken by a newer change stops.
 */
function warmPages(source: Awaited<ReturnType<typeof docsLoader.get>>): void {
  const run = ++warming;

  const timer = setTimeout(async () => {
    for (const page of source.getPages()) {
      if (run !== warming) return;

      try {
        await page.data.load();
      } catch {
        // a page that does not compile says so when it is opened
      }

      // let whatever request is waiting go first
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }, 1500);

  // never the reason a process stays alive
  timer.unref?.();
}

export async function getDocsLlms() {
  const source = await getSource();

  return llms(source, {
    renderPage: async (page) => `# ${page.data.title} (${page.url})

${page.data.content}`,
  });
}
