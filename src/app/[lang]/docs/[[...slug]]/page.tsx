import { getSource } from '@/lib/source';
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
  ViewOptionsPopover,
  // the page must come from the same layout family as `docs/layout.tsx`
} from 'fumadocs-ui/layouts/notebook/page';
import { notFound } from 'next/navigation';
import { getMDXComponents } from '@/components/mdx';
import type { Metadata } from 'next';
import { createRelativeLink } from 'fumadocs-ui/mdx';
import { maintenanceHidesContent } from '@/components/site/maintenance';
import { fileUpdatedAt, formatUpdatedAt } from '@/lib/page-meta';
import { countWords, readingMinutes } from '@/lib/reading-time';
import { getPageImageUrl, getPageMarkdownUrl } from '@/lib/shared';
import { editUrlFor, keepsHome, readSiteConfig } from '@/lib/site-config';
import { resolveLocale, sourceLocale } from '@/lib/locale';
import { strings } from '@/lib/strings';

/**
 * Rendered per request, from the files on disk.
 *
 * There is no `generateStaticParams` any more, and that is the point: the
 * list of pages is no longer known at build time, because the editor can add
 * one while the server is running.
 */
export const dynamic = 'force-dynamic';

type Source = Awaited<ReturnType<typeof getSource>>;

/**
 * The page a docs address shows.
 *
 * The index -- no slugs -- is the one that can be something else: while the
 * home page keeps `/`, its address is a setting, and when that names a page
 * (`informations/faq`), the proxy routes it here as the index and it is that
 * page that is meant. Without the lookup the address showed the index file,
 * or a 404 in a wiki that has none.
 */
function findPage(source: Source, slug: string[] | undefined, lang?: string) {
  if (!slug?.length) {
    const config = readSiteConfig();
    const atIndex = keepsHome(config)
      ? source.getPage(config.home.indexSlug.split('/'), lang)
      : undefined;
    if (atIndex) return atIndex;
  }

  return source.getPage(slug, lang);
}

export default async function Page(props: PageProps<'/[lang]/docs/[[...slug]]'>) {
  const params = await props.params;
  const lang = resolveLocale(params.lang);
  if (!lang) notFound();

  const source = await getSource();
  const page = findPage(source, params.slug, sourceLocale(lang));
  if (!page) notFound();

  // see the home page: the layout shows the notice, this keeps the content
  // from being rendered into the payload at all
  if (await maintenanceHidesContent()) return null;

  const markdownUrl = getPageMarkdownUrl(page).url;
  const config = readSiteConfig();
  // the repository is configured in `docs.config.json`; omit the link until it is set
  const githubUrl = editUrlFor(config, page.path) ?? undefined;
  const { copyMarkdown, viewOptions } = config.pageActions;
  const t = strings(lang);

  // Compiled on demand and cached until the file is invalidated, so a page
  // that nobody edits is compiled once however often it is read.
  const { render } = await page.data.load();
  const { body, toc } = await render(
    getMDXComponents({
      // this allows you to link to other pages with relative file paths
      a: createRelativeLink(source, page),
    }),
  );

  const minutes = readingMinutes(countWords(page.data.content));
  const updatedAt = fileUpdatedAt(page);

  return (
    <DocsPage toc={toc} full={page.data.frontmatter.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">{page.data.description}</DocsDescription>
      <div className="flex flex-row flex-wrap gap-x-3 gap-y-2 items-center border-b pb-6">
        {copyMarkdown ? <MarkdownCopyButton markdownUrl={markdownUrl} /> : null}
        {viewOptions ? (
          <ViewOptionsPopover markdownUrl={markdownUrl} githubUrl={githubUrl} />
        ) : null}

        {/* On a phone, a line each and the row to themselves: squeezed beside
            the buttons, both wrapped mid-phrase around a stranded dot. */}
        <p className="flex basis-full flex-col items-start gap-0.5 text-sm text-fd-muted-foreground sm:ms-auto sm:basis-auto sm:flex-row sm:items-center sm:gap-2">
          <span className="whitespace-nowrap">{t.page.readingTime(minutes)}</span>
          {updatedAt ? (
            <>
              <span aria-hidden="true" className="max-sm:hidden">
                ·
              </span>
              <span className="whitespace-nowrap">
                {t.page.updated}{' '}
                <time dateTime={new Date(updatedAt).toISOString()}>
                  {formatUpdatedAt(updatedAt, lang)}
                </time>
              </span>
            </>
          ) : null}
        </p>
      </div>
      <DocsBody>{body}</DocsBody>
    </DocsPage>
  );
}

export async function generateMetadata(
  props: PageProps<'/[lang]/docs/[[...slug]]'>,
): Promise<Metadata> {
  const params = await props.params;
  const lang = resolveLocale(params.lang);
  if (!lang) notFound();

  const source = await getSource();
  const page = findPage(source, params.slug, sourceLocale(lang));
  if (!page) notFound();

  return {
    title: page.data.title,
    description: page.data.description,
    openGraph: {
      images: getPageImageUrl(page).url,
    },
  };
}
