import { defineI18n } from 'fumadocs-core/i18n';
import { llms, loader, update } from 'fumadocs-core/source';
import { lucideIconsPlugin } from 'fumadocs-core/source/lucide-icons';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { defineDocs } from 'fumadocs-mdx/macro';
import { z } from 'zod';
import { FALLBACK_LOCALE, docsRoute } from './shared';
import { readSiteConfig } from './site-config';

/**
 * `draft: true` keeps a page out of the published site while leaving it fully
 * editable. The editor shows it with a badge; the site behaves as if it does
 * not exist until it is published.
 */
export const docsPageSchema = pageSchema.extend({
  draft: z.boolean().optional(),
});

const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    schema: docsPageSchema,
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
  meta: {
    schema: metaSchema,
  },
});

const { includeDrafts } = readSiteConfig().publishing;

/**
 * Drafts are removed from the source itself rather than hidden later, so they
 * disappear from the page tree, search, sitemap and `llms.txt` together --
 * there is no route left that could leak an unpublished page.
 */
const publishedSource = includeDrafts
  ? docs.toFumadocsSource()
  : update(docs.toFumadocsSource())
      .files((files) =>
        files.filter((file) => !(file.type === 'page' && file.data.draft === true)),
      )
      .build();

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

// See https://fumadocs.dev/docs/headless/source-api for more info
export const source = loader({
  baseUrl: docsRoute,
  source: publishedSource,
  i18n: i18nEnabled ? i18n : undefined,
  plugins: [lucideIconsPlugin()],
});

export const docsLlms = llms(source, {
  renderPage: async (page) => `# ${page.data.title} (${page.url})

${await page.data.getText('processed')}`,
});
