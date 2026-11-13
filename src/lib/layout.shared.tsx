import type { BaseLayoutProps, LinkItemType } from 'fumadocs-ui/layouts/shared';
import { ChevronRight, SquarePen } from 'lucide-react';
import Link from 'next/link';
import { GithubIcon } from '@/components/site/icons';
import { LanguageSwitch } from '@/components/site/language-switch';
import { Logo, logoProps } from '@/components/site/logo';
import type { CSSProperties } from 'react';
import { isExternalUrl, localeLabel } from './shared';
import { readSiteConfig, readableOn, type NavLink } from './site-config';
import { getWikiSections } from './wiki';

/**
 * Navigation chrome, driven by `docs.config.json` so it can be changed from
 * the editor's Settings panel rather than in code.
 *
 * The navbar's own links are the wiki sections, so the top-level structure of
 * `content/docs` is what readers see up there -- the same list the home page
 * and the footer are built from.
 */
export async function baseOptions(locale?: string | null): Promise<BaseLayoutProps> {
  const config = readSiteConfig();

  const sectionLinks: LinkItemType[] = config.navigation.showSectionLinks
    ? (await getWikiSections(locale))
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
      title: <Logo {...logoProps(config.site)} />,
    },
    searchToggle: { enabled: config.navigation.showSearch },
    themeSwitch: { enabled: config.navigation.showThemeToggle },
    links: [
      ...sectionLinks,
      // Plain links join the section links; buttons go to the end of the
      // bar, where a call to action is looked for.
      ...config.navigation.links.map(
        (link): LinkItemType =>
          link.style === 'link'
            ? { text: link.text, url: link.url, external: isExternalUrl(link.url) }
            : { type: 'custom', secondary: true, children: <NavButton link={link} /> },
      ),
      ...(config.i18n.enabled
        ? [
            {
              type: 'custom' as const,
              secondary: true,
              children: (
                <LanguageSwitch
                  locales={config.i18n.locales}
                  defaultLocale={config.i18n.defaultLocale}
                  labels={Object.fromEntries(
                    config.i18n.locales.map((code) => [code, localeLabel(code, config.i18n.labels)]),
                  )}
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

/**
 * A custom link drawn as a button: outlined, or filled.
 *
 * The colour arrives as two custom properties and the drawing is done by
 * `.nav-button` in `global.css`, so one rule covers every colour and the
 * navbar's custom CSS has a class to aim at. Without a colour of its own the
 * button takes the accent, and with one the label is paired to it the same
 * way the accent's is -- a pale button does not get white text.
 */
function NavButton({ link }: { link: NavLink }) {
  const external = isExternalUrl(link.url);
  const style = link.color
    ? ({
        '--nav-button': link.color,
        '--nav-button-foreground': readableOn(link.color),
      } as CSSProperties)
    : undefined;

  return (
    <Link
      href={link.url}
      {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
      className="nav-button"
      data-style={link.style}
      style={style}
    >
      {link.text}
      <ChevronRight aria-hidden className="size-3.5" />
    </Link>
  );
}
