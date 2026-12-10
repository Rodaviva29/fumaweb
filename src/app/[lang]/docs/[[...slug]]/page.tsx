import { getSource, hasRestrictedContent } from '@/lib/source';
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
import { getMDXComponents, ZoomableImage } from '@/components/mdx';
import { Lightbox } from 'fumadocs-ui/components/image-zoom';
import type { Metadata } from 'next';
import { createRelativeLink } from 'fumadocs-ui/mdx';
import { AccessGate } from '@/components/site/access-gate';
import { PrivatePageMark } from '@/components/site/integrations';
import { maintenanceHidesContent } from '@/components/site/maintenance';
import { EVERYTHING, PUBLIC_VIEWER } from '@/lib/access-rules';
import { currentViewer, getViewerSource } from '@/lib/auth/viewer';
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

/**
 * Whether the address is a page after all -- one this reader may not open.
 *
 * Asked only once their own reading of the site has no such page, and it
 * tells a restricted page from one that does not exist: the first asks for a
 * sign-in, the second is a 404. That much is given away -- that there is a
 * page here -- and nothing else: not its title, not where it is filed.
 */
async function isRestricted(slug: string[] | undefined, lang?: string): Promise<boolean> {
  if (!hasRestrictedContent()) return false;

  return findPage(await getSource(EVERYTHING), slug, lang) !== undefined;
}

/**
 * Whether this page's address should stay out of the analytics: a draft
 * shown because drafts are being previewed, or a page an anonymous visitor
 * could not open. See `SiteIntegrations`.
 */
async function isPrivatePage(page: { data: { frontmatter?: unknown } } | undefined, slug: string[] | undefined, lang?: string) {
  if ((page?.data.frontmatter as { draft?: unknown } | undefined)?.draft === true) return true;
  if (!hasRestrictedContent()) return false;
  return findPage(await getSource(PUBLIC_VIEWER), slug, lang) === undefined;
}

export default async function Page(props: PageProps<'/[lang]/docs/[[...slug]]'>) {
  const params = await props.params;
  const lang = resolveLocale(params.lang);
  if (!lang) notFound();

  // the site as this reader may see it: a page restricted to roles they do
  // not hold is not in it
  const source = await getViewerSource();
  const page = findPage(source, params.slug, sourceLocale(lang));
  if (!page && !(await isRestricted(params.slug, sourceLocale(lang)))) notFound();

  // see the home page: the layout shows the notice, this keeps the content
  // from being rendered into the payload at all
  if (await maintenanceHidesContent()) return null;

  if (!page) {
    const viewer = await currentViewer();
    const words = strings(lang).access;

    return (
      <DocsPage full>
        <PrivatePageMark />
        <AccessGate
          canSignIn={viewer.canSignIn && !viewer.user}
          problem={viewer.problem}
          text={{
            title: words.title,
            message: viewer.user
              ? words.deniedMessage
              : viewer.canSignIn
                ? words.signInMessage
                : words.editorsOnly,
            signIn: words.signIn,
            signInFailed: words.signInFailed,
            signedInAs: viewer.user ? words.signedInAs(viewer.user.name) : null,
            signOut: words.signOut,
          }}
        />
      </DocsPage>
    );
  }

  const markdownUrl = getPageMarkdownUrl(page).url;
  const config = readSiteConfig();
  // the repository is configured in `docs.config.json`; omit the link until it is set
  const githubUrl = editUrlFor(config, page.path) ?? undefined;
  const { copyMarkdown, viewOptions } = config.pageActions;
  const t = strings(lang);

  // Compiled on demand and cached until the file is invalidated, so a page
  // that nobody edits is compiled once however often it is read.
  const { render } = await page.data.load();
  const zoom = config.images.zoom;
  const { body, toc } = await render(
    getMDXComponents({
      // this allows you to link to other pages with relative file paths
      a: createRelativeLink(source, page),
      ...(zoom ? { img: ZoomableImage } : {}),
    }),
  );

  const minutes = readingMinutes(countWords(page.data.content));
  const updatedAt = fileUpdatedAt(page);
  const hidden = await isPrivatePage(page, params.slug, sourceLocale(lang));

  return (
    <DocsPage toc={toc} full={page.data.frontmatter.full}>
      {hidden ? <PrivatePageMark /> : null}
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
      {/* one viewer for the page, so its pictures are browsed together */}
      <DocsBody>{zoom ? <Lightbox>{body}</Lightbox> : body}</DocsBody>
    </DocsPage>
  );
}

export async function generateMetadata(
  props: PageProps<'/[lang]/docs/[[...slug]]'>,
): Promise<Metadata> {
  const params = await props.params;
  const lang = resolveLocale(params.lang);
  if (!lang) notFound();

  const source = await getViewerSource();
  const page = findPage(source, params.slug, sourceLocale(lang));

  if (!page) {
    if (!(await isRestricted(params.slug, sourceLocale(lang)))) notFound();

    // the gate: nothing of the page, and nothing for a search engine to keep
    return { title: strings(lang).access.title, robots: { index: false, follow: false } };
  }

  return {
    title: page.data.title,
    description: page.data.description,
    openGraph: {
      images: getPageImageUrl(page).url,
    },
  };
}
