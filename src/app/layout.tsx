import { RootProvider } from 'fumadocs-ui/provider/next';
import './global.css';
import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { LocalisedSearchDialog } from '@/components/site/search-dialog';
import {
  browserTitleFor,
  faviconFor,
  metadataBaseFor,
  readableOn,
  readSiteConfig,
} from '@/lib/site-config';
import { fumadocsText } from '@/lib/strings';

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
    // While the real content is hidden, a crawler that arrives should not
    // record the maintenance notice as the site.
    ...(config.maintenance.enabled ? { robots: { index: false, follow: false } } : {}),
  };
}

export default function Layout({ children }: LayoutProps<'/'>) {
  const { theme, i18n } = readSiteConfig();

  return (
    // the main language: this layout is above `[lang]`, so a page under a
    // locale prefix still declares the main one. Wrong for `/en/...` on a
    // pt-BR site, but right for every URL of a single-language one -- where
    // the hardcoded `en` it replaces was wrong for all of them.
    <html lang={i18n.defaultLocale} className={sans.className} suppressHydrationWarning>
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
        <RootProvider
          i18n={{ translations: fumadocsText(i18n.defaultLocale) }}
          search={{ SearchDialog: LocalisedSearchDialog }}
        >
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
