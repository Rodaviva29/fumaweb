import Link from 'next/link';
import { Heart, SquarePen } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { HEART_TOKEN, isExternalUrl } from '@/lib/shared';
import { readSiteConfig } from '@/lib/site-config';
import { strings } from '@/lib/strings';
import { getWikiSections } from '@/lib/wiki';
import { GithubIcon } from './icons';
import { Logo, logoProps } from './logo';

interface Column {
  key: string;
  title: ReactNode;
  links: { label: ReactNode; href: string; external?: boolean }[];
}

/**
 * Site footer, configured from the editor's Settings panel.
 *
 * The section columns are the wiki sections, so they stay in step with
 * `content/docs` the same way the home page does; everything else is a
 * setting, including whether the footer appears at all.
 */
export async function SiteFooter({ locale }: { locale?: string | null }) {
  const t = strings(locale);
  const config = readSiteConfig();
  const { footer } = config;

  if (!footer.enabled) return null;

  const columns: Column[] = [];

  if (footer.showSectionColumns) {
    for (const section of (await getWikiSections(locale)).slice(0, 3)) {
      columns.push({
        key: section.id,
        title: section.title,
        links: section.cards.slice(0, 5).map((card) => ({ label: card.title, href: card.url })),
      });
    }
  }

  if (footer.links.length > 0) {
    columns.push({
      key: 'links',
      title: footer.linksTitle || 'Links',
      links: footer.links.map((link) => ({
        label: link.text,
        href: link.url,
        external: isExternalUrl(link.url),
      })),
    });
  }

  if (footer.showResources) {
    columns.push({
      key: 'resources',
      title: t.footer.resources,
      links: [
        // the same switch as the navbar pencil: with the editor link off, the
        // footer should not be the one place that still advertises the route
        ...(config.navigation.showEditorLink
          ? [{ label: t.footer.editor, href: '/editor' }]
          : []),
        { label: 'llms.txt', href: '/llms.txt', external: true },
        { label: 'llms-full.txt', href: '/llms-full.txt', external: true },
      ],
    });
  }

  const tagline = footer.tagline || config.site.description;
  const copyright = footer.copyright || `© ${new Date().getFullYear()} ${config.site.name}.`;

  return (
    // the id is for the footer's custom CSS, which has nothing else to aim at
    <footer id="site-footer" className="border-t border-fd-border bg-fd-muted/30">
      <div
        className={cn(
          'mx-auto grid w-full max-w-6xl gap-10 px-6 py-14 md:gap-12',
          // the brand column keeps its width; the rest share what is left, so
          // turning a column off widens the others instead of leaving a hole
          columns.length > 0 && 'md:grid-cols-[minmax(0,20rem)_repeat(auto-fit,minmax(0,1fr))]',
        )}
      >
        <div>
          <Link href="/" className="inline-flex">
            <Logo {...logoProps(config.site)} />
          </Link>

          {tagline ? (
            <p className="mt-4 max-w-xs text-sm leading-6 text-fd-muted-foreground">{tagline}</p>
          ) : null}

          {/* with neither icon configured the row would be an empty box
              holding the margin under the tagline open */}
          {config.navigation.githubUrl || config.navigation.showEditorLink ? (
            <div className="mt-5 flex gap-1">
              {config.navigation.githubUrl ? (
                <a
                  href={config.navigation.githubUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="GitHub"
                  className="grid size-9 place-items-center rounded-lg text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground"
                >
                  <GithubIcon className="size-[1.1rem]" />
                </a>
              ) : null}
              {config.navigation.showEditorLink ? (
                <Link
                  href="/editor"
                  aria-label="Editor"
                  className="grid size-9 place-items-center rounded-lg text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground"
                >
                  <SquarePen className="size-[1.1rem]" />
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>

        {columns.map((column) => (
          <div key={column.key}>
            <p className="text-sm font-semibold text-fd-foreground">{column.title}</p>
            <ul className="mt-4 flex flex-col gap-3">
              {column.links.map((link) => (
                <li key={link.href}>
                  {link.external ? (
                    <a
                      href={link.href}
                      // another site opens beside this one; llms.txt is ours
                      {...(isExternalUrl(link.href) ? { target: '_blank', rel: 'noreferrer' } : {})}
                      className="text-sm text-fd-muted-foreground transition-colors hover:text-fd-primary"
                    >
                      {link.label}
                    </a>
                  ) : (
                    <Link
                      href={link.href}
                      className="text-sm text-fd-muted-foreground transition-colors hover:text-fd-primary"
                    >
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-fd-border">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-6 py-5 text-sm text-fd-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>{copyright}</p>
          {!footer.showCredit ? null : footer.credit ? (
            // the site's own line, linked only if it was given somewhere to go
            <p className="site-credit">
              {footer.creditUrl ? (
                <a
                  href={footer.creditUrl}
                  {...(isExternalUrl(footer.creditUrl)
                    ? { target: '_blank', rel: 'noreferrer' }
                    : {})}
                  className="transition-colors hover:text-fd-foreground"
                >
                  <CreditText text={footer.credit} />
                </a>
              ) : (
                <CreditText text={footer.credit} />
              )}
            </p>
          ) : (
            <p>
              {t.footer.builtWith}{' '}
              <a
                href="https://fumadocs.dev"
                target="_blank"
                rel="noreferrer"
                className="transition-colors hover:text-fd-primary"
              >
                Fumadocs
              </a>
            </p>
          )}
        </div>
      </div>
    </footer>
  );
}

/**
 * The credit line, with a heart drawn wherever `{heart}` was written.
 *
 * The icon is hidden from screen readers and stands in for the word, so the
 * line is read as "feito com muito amor por" would be -- hence the label on
 * it rather than `aria-hidden`.
 */
function CreditText({ text }: { text: string }) {
  const parts = text.split(HEART_TOKEN);

  return parts.map((part, index) => (
    <Fragment key={index}>
      {index > 0 ? (
        <Heart role="img" aria-label="♥" className="credit-heart" fill="currentColor" />
      ) : null}
      {part}
    </Fragment>
  ));
}
