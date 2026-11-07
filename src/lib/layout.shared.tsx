import type { BaseLayoutProps, LinkItemType } from 'fumadocs-ui/layouts/shared';
import { SquarePen } from 'lucide-react';
import Link from 'next/link';
import { GithubIcon } from '@/components/site/icons';
import { LanguageSwitch } from '@/components/site/language-switch';
import { Logo } from '@/components/site/logo';
import { LOCALES } from './shared';
import { readSiteConfig } from './site-config';
import { getWikiSections } from './wiki';

/**
 * Navigation chrome, driven by `docs.config.json` so it can be changed from
 * the editor's Settings panel rather than in code.
 *
 * The navbar's own links are the wiki sections, so the top-level structure of
 * `content/docs` is what readers see up there -- the same list the home page
 * and the footer are built from.
 */
export async function baseOptions(): Promise<BaseLayoutProps> {
  const config = readSiteConfig();

  const sectionLinks: LinkItemType[] = config.navigation.showSectionLinks
    ? (await getWikiSections())
        .filter((section) => section.url)
        .slice(0, 4)
        .map((section) => ({
          type: 'main',
          text: section.title,
          url: section.url as string,
        }))
    : [];

  return {
    nav: {
      title: <Logo name={config.site.name} />,
    },
    searchToggle: { enabled: config.navigation.showSearch },
    themeSwitch: { enabled: config.navigation.showThemeToggle },
    links: [
      ...sectionLinks,
      ...config.navigation.links.map((link) => ({
        text: link.text,
        url: link.url,
      })),
      ...(config.i18n.enabled
        ? [
            {
              type: 'custom' as const,
              secondary: true,
              children: (
                <LanguageSwitch
                  locales={config.i18n.locales}
                  defaultLocale={config.i18n.defaultLocale}
                  labels={Object.fromEntries(LOCALES.map((l) => [l.code, l.label]))}
                />
              ),
            },
          ]
        : []),
      ...(config.navigation.showEditorLink
        ? [
            {
              type: 'icon' as const,
              text: 'Editor',
              label: 'Open the editor',
              url: '/editor',
              icon: <SquarePen />,
              secondary: true,
            },
          ]
        : []),
      ...(config.navigation.githubUrl
        ? [
            {
              // a solid pill rather than the default ghost icon, so the
              // navbar ends on a deliberate anchor like the reference design
              type: 'custom' as const,
              secondary: true,
              children: (
                <Link
                  href={config.navigation.githubUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-fd-foreground px-3.5 py-1.5 text-sm font-medium text-fd-background transition-opacity hover:opacity-90"
                >
                  <GithubIcon />
                  GitHub
                </Link>
              ),
            },
          ]
        : []),
    ],
  };
}
