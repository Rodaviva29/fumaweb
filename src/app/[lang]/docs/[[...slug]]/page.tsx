import { source } from '@/lib/source';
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
import { fileUpdatedAt, updatedAtFormat } from '@/lib/page-meta';
import { countWords, readingMinutes } from '@/lib/reading-time';
import { MAIN_LOCALE_SEGMENT, getPageImageUrl, getPageMarkdownUrl } from '@/lib/shared';
import { editUrlFor, readSiteConfig } from '@/lib/site-config';
import { resolveLocale, sourceLocale } from '@/lib/locale';
import { strings } from '@/lib/strings';

export default async function Page(props: PageProps<'/[lang]/docs/[[...slug]]'>) {
  const params = await props.params;
  const lang = resolveLocale(params.lang);
  if (!lang) notFound();

  const page = source.getPage(params.slug, sourceLocale(lang));
  if (!page) notFound();

  // see the home page: the layout shows the notice, this keeps the content
  // from being rendered into the payload at all
  if (await maintenanceHidesContent()) return null;

  const MDX = page.data.body;
  const markdownUrl = getPageMarkdownUrl(page).url;
  const config = readSiteConfig();
  // the repository is configured in `docs.config.json`; omit the link until it is set
  const githubUrl = editUrlFor(config, page.path) ?? undefined;
  const { copyMarkdown, viewOptions } = config.pageActions;
  const t = strings(lang);

  // The processed markdown, not the MDX source: counting the source would
  // bill the reader for import statements and component attributes.
  const minutes = readingMinutes(countWords(await page.data.getText('processed')));
  const updatedAt = fileUpdatedAt(page);

  return (
    <DocsPage toc={page.data.toc} full={page.data.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">{page.data.description}</DocsDescription>
      <div className="flex flex-row flex-wrap gap-x-3 gap-y-2 items-center border-b pb-6">
        {copyMarkdown ? <MarkdownCopyButton markdownUrl={markdownUrl} /> : null}
        {viewOptions ? (
          <ViewOptionsPopover markdownUrl={markdownUrl} githubUrl={githubUrl} />
        ) : null}

        <p className="ms-auto flex items-center gap-2 text-sm text-fd-muted-foreground">
          <span>{t.page.readingTime(minutes)}</span>
          {updatedAt ? (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {t.page.updated}{' '}
                <time dateTime={new Date(updatedAt).toISOString()}>
                  {updatedAtFormat.format(updatedAt)}
                </time>
              </span>
            </>
          ) : null}
        </p>
      </div>
      <DocsBody>
        <MDX
          components={getMDXComponents({
            // this allows you to link to other pages with relative file paths
            a: createRelativeLink(source, page),
          })}
        />
      </DocsBody>
    </DocsPage>
  );
}

export async function generateStaticParams() {
  const params = source.generateParams();
  const { enabled, defaultLocale } = readSiteConfig().i18n;

  // The bare URLs are served through the stand-in segment, so the main
  // language is prerendered under it as well as under its own prefix --
  // otherwise `/docs/intro`, which the proxy rewrites onto `/_/docs/intro`,
  // has nothing prerendered behind it.
  const main = params
    .filter((entry) => !enabled || !('lang' in entry) || entry.lang === defaultLocale)
    .map((entry) => ({ ...entry, lang: MAIN_LOCALE_SEGMENT }));

  return [
    ...params.map((entry) => ({
      ...entry,
      lang: 'lang' in entry && entry.lang ? entry.lang : MAIN_LOCALE_SEGMENT,
    })),
    ...main,
  ];
}

export async function generateMetadata(
  props: PageProps<'/[lang]/docs/[[...slug]]'>,
): Promise<Metadata> {
  const params = await props.params;
  const lang = resolveLocale(params.lang);
  if (!lang) notFound();

  const page = source.getPage(params.slug, sourceLocale(lang));
  if (!page) notFound();

  return {
    title: page.data.title,
    description: page.data.description,
    openGraph: {
      images: getPageImageUrl(page).url,
    },
  };
}
