import type { BaseLayoutProps, LinkItemType } from 'fumadocs-ui/layouts/shared';
import { ChevronRight, SquarePen } from 'lucide-react';
import Link from 'next/link';
import { ViewerButton } from '@/components/site/access-gate';
import { GithubIcon } from '@/components/site/icons';
import { LanguageSwitch } from '@/components/site/language-switch';
import { Logo, logoProps } from '@/components/site/logo';
import type { CSSProperties } from 'react';
import { isExternalUrl, localeLabel } from './shared';
import { viewerSession } from './auth/viewer';
import { readSiteConfig, readableOn, type NavLink } from './site-config';
import { strings } from './strings';
import { getWikiSections } from './wiki';

/**
 * Navigation chrome, driven by `docs.config.json` so it can be changed from
 * the editor's Settings panel rather than in code.
 *
 * The navbar's own links are the wiki sections, so the top-level structure of
 * `content/docs` is what readers see up there -- the same list the home page
 * and the footer are built from.
 */
export async function baseOptions(
  locale?: string | null,
  {
    sidebarMenu = false,
  }: {
    /**
     * For the docs layout, whose sidebar lists the bar's links: there a button
     * link is an ordinary sidebar link, and the language switch leaves the
     * list for the phone drawer's footer, beside the theme toggle (see
     * {@link DrawerLanguageSwitch}).
     */
    sidebarMenu?: boolean;
  } = {},
): Promise<BaseLayoutProps> {
  const config = readSiteConfig();

  // Only on a site with restricted pages and a Discord server to hold roles
  // in: `none` otherwise, and the bar is as it always was.
  const session = await viewerSession();
  const words = strings(locale ?? config.i18n.defaultLocale).access;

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

  const buttons = config.navigation.links.filter((link) => link.style !== 'link');
  const besideName = config.navigation.buttonSide === 'start' && buttons.length > 0;

  return {
    nav: {
      title: <Logo {...logoProps(config.site)} />,
      // Beside the name, the buttons are the title's company rather than
      // links of the bar: both layouts draw `children` right after the title,
      // where the home layout would have put them and the docs one would not.
      // Below `lg` the bar keeps only what it always had, and the buttons are
      // in the menu, as they are when they sit at the end.
      ...(besideName
        ? {
            children: (
              <div className="ms-5 flex items-center gap-2 max-lg:hidden">
                {buttons.map((link, index) => (
                  <NavButton key={index} link={link} />
                ))}
              </div>
            ),
          }
        : {}),
    },
    searchToggle: { enabled: config.navigation.showSearch },
    themeSwitch: { enabled: config.navigation.showThemeToggle },
    links: [
      ...sectionLinks,
      // Plain links join the section links; buttons go beside the name or to
      // the end of the bar, where a call to action is looked for.
      ...config.navigation.links.flatMap((link): LinkItemType[] => {
        const plain: LinkItemType = {
          text: link.text,
          url: link.url,
          external: isExternalUrl(link.url),
        };
        if (link.style === 'link') return [plain];

        const button: LinkItemType = {
          type: 'custom',
          secondary: true,
          children: <NavButton link={link} />,
        };
        // the button belongs to the bar; in a sidebar's list a coloured pill
        // among the page links reads as something else, so it is one of them
        if (sidebarMenu) {
          return besideName ? [{ ...plain, on: 'menu' }] : [{ ...button, on: 'nav' }, { ...plain, on: 'menu' }];
        }
        // beside the name the bar draws it already; the phone menu still needs it
        return besideName ? [{ ...button, on: 'menu' }] : [button];
      }),
      ...(config.i18n.enabled
        ? [
            {
              type: 'custom' as const,
              secondary: true,
              children: (
                <LanguageSwitch
                  {...languageSwitchProps()}
                  // the drawer only opens below `md`; above it the docs
                  // sidebar still lists the bar's links, the switch with them
                  className={sidebarMenu ? 'max-md:hidden' : undefined}
                />
              ),
            },
          ]
        : []),
      ...(session.state === 'none'
        ? []
        : [
            {
              type: 'custom' as const,
              secondary: true,
              children: (
                <ViewerButton
                  signedIn={session.state === 'signed-in'}
                  label={
                    session.state === 'signed-in'
                      ? words.navSignOut(session.name)
                      : words.navSignIn
                  }
                />
              ),
            },
          ]),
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

function languageSwitchProps() {
  const { i18n } = readSiteConfig();

  return {
    locales: i18n.locales,
    defaultLocale: i18n.defaultLocale,
    labels: Object.fromEntries(i18n.locales.map((code) => [code, localeLabel(code, i18n.labels)])),
  };
}

/**
 * The language switch for the docs sidebar's footer, the row with the theme
 * toggle at the bottom of the phone drawer -- where Fumadocs puts its own
 * language menu. In the drawer's link list it was a third pill stacked under
 * the navbar's buttons, a row of its own for two letters.
 *
 * The footer is drawn in both sidebars; this one only shows in the drawer.
 */
export function DrawerLanguageSwitch() {
  if (!readSiteConfig().i18n.enabled) return null;

  return <LanguageSwitch {...languageSwitchProps()} className="order-first me-auto md:hidden" />;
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
