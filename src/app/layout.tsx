import { RootProvider } from 'fumadocs-ui/provider/next';
import './global.css';
import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { FrameworkImage } from '@/components/site/framework-image';
import { IntentPrefetch } from '@/components/site/intent-prefetch';
import { LocalisedSearchDialog, SearchTextProvider } from '@/components/site/search-dialog';
import { siteFumadocsDictionaries, siteFumadocsText } from '@/lib/interface-text';
import {
  browserTitleFor,
  darkPresetAttribute,
  faviconFor,
  metadataBaseFor,
  readableOn,
  readSiteConfig,
  socialDescriptionFor,
  socialImageFor,
  socialTitleFor,
} from '@/lib/site-config';
import { siteImageRoute } from '@/lib/shared';

// The reference design's typeface: geometric, slightly condensed, and it
// carries the large hero heading without looking like a system font.
const sans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  display: 'swap',
});

export function generateMetadata(): Metadata {
  const config = readSiteConfig();

  // The tab name is its own setting: the navbar wordmark can stay short
  // while the tab carries something a bookmark list can still tell apart.
  const title = browserTitleFor(config);

  return {
    // set from `docs.config.json`, so Open Graph and canonical URLs resolve
    metadataBase: metadataBaseFor(config),
    title: {
      default: title,
      template: `%s | ${title}`,
    },
    description: config.site.description,
    // Set here rather than as `src/app/icon.svg`: file-based metadata wins
    // over this object, so the file would make the setting unreachable.
    icons: { icon: faviconFor(config) },
    // The preview a pasted link gets, for every page that does not build its
    // own. A docs page replaces this whole object with its own image, and
    // Next derives the `twitter:` tags from whichever one applies -- which is
    // why there is no `twitter` key here: setting one would override the
    // per-page image with the site's on every docs link.
    openGraph: {
      type: 'website',
      url: '/',
      siteName: title,
      // its own wording when Settings gives it one, and its own picture
      title: socialTitleFor(config),
      description: socialDescriptionFor(config),
      images: socialImageFor(config, siteImageRoute),
    },
    // While the real content is hidden, a crawler that arrives should not
    // record the maintenance notice as the site.
    ...(config.maintenance.enabled ? { robots: { index: false, follow: false } } : {}),
  };
}

/**
 * The colour a client is invited to tint its own chrome with: the address bar
 * on Android, and the bar down the side of a Discord embed. Left unset when
 * no accent is configured, so the preset stays in charge rather than this
 * naming a colour the site never draws.
 */
export function generateViewport(): Viewport {
  const { accentColor } = readSiteConfig().theme;

  return accentColor ? { themeColor: accentColor } : {};
}

export default function Layout({ children }: LayoutProps<'/'>) {
  const config = readSiteConfig();
  const { theme, i18n } = config;

  return (
    // the main language: this layout is above `[lang]`, so a page under a
    // locale prefix still declares the main one. Wrong for `/en/...` on a
    // pt-BR site, but right for every URL of a single-language one -- where
    // the hardcoded `en` it replaces was wrong for all of them.
    <html
      lang={i18n.defaultLocale}
      className={sans.className}
      // Which dark palette the site draws, from `docs.config.json`. On the
      // same element as the `dark` class next-themes toggles, so the two
      // compose in one selector and the swap needs no extra wrapper -- and
      // because this element is above `/editor` too, the editor's own chrome
      // follows the setting instead of disagreeing with the site it edits.
      data-dark-theme={darkPresetAttribute(config)}
      suppressHydrationWarning
    >
      {theme.accentColor ? (
        // one configurable knob: everything else comes from the Fumadocs
        // preset. The foreground travels with it, so a light accent does not
        // leave button labels invisible -- see `readableOn`.
        <head>
          <style>
            {`:root, .dark { --color-fd-primary: ${theme.accentColor}; --color-fd-primary-foreground: ${readableOn(theme.accentColor)}; }`}
          </style>
        </head>
      ) : null}
      <body className="flex flex-col min-h-screen">
        {/* Fumadocs' own interface text, in the site's main language.

            `translations` only: a `locale` here would also reach the search
            client as a result filter, and `locales` would put a second
            language switcher beside ours.

            This layout sits above `[lang]` and so cannot see which language
            is being read -- `src/app/[lang]/layout.tsx` restacks these per
            URL, and the search dialog, which Fumadocs renders out here beside
            the page, does the same for itself. */}
        <SearchTextProvider dictionaries={siteFumadocsDictionaries()} defaultLocale={i18n.defaultLocale}>
          <RootProvider
            i18n={{ translations: siteFumadocsText(i18n.defaultLocale) }}
            search={{ SearchDialog: LocalisedSearchDialog }}
            // Fumadocs' own pictures, the image viewer's among them, without
            // the `next/image` failures; see `framework-image.tsx`
            components={{ Image: FrameworkImage }}
          >
            {children}
            <IntentPrefetch />
          </RootProvider>
        </SearchTextProvider>
      </body>
    </html>
  );
}
