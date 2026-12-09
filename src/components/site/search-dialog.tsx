'use client';

import type { DefaultSearchDialogProps } from 'fumadocs-ui/components/dialog/search-default';
import { I18nProvider } from 'fumadocs-ui/contexts/i18n';
import { usePathname } from 'next/navigation';
import { createContext, Suspense, lazy, use, type ReactNode } from 'react';

/** Lazy, as Fumadocs loads it: the dialog carries its own search client. */
const DefaultSearchDialog = lazy(() => import('fumadocs-ui/components/dialog/search-default'));

interface SearchText {
  /** Fumadocs' interface text per language, with the words Settings gives for each. */
  dictionaries: Record<string, Record<string, string>>;
  defaultLocale: string;
}

const SearchTextContext = createContext<SearchText>({ dictionaries: {}, defaultLocale: '' });

/**
 * Hands the dialog every language's text from the server, which can read the
 * configuration. Put above the root provider, so the dialog it renders sits
 * inside.
 */
export function SearchTextProvider({ children, ...value }: SearchText & { children: ReactNode }) {
  return <SearchTextContext value={value}>{children}</SearchTextContext>;
}

/**
 * The Ctrl+K dialog, in the language of the page behind it.
 *
 * Fumadocs renders the dialog from the root provider, beside the page rather
 * than inside it, so it sits above `[lang]` and the translations supplied
 * there never reach it -- on `/en/docs` it would still show the site's main
 * language. This re-supplies them from the URL, out of the dictionaries the
 * root layout provides: every language the site has, a language added in
 * Settings included, with the search words written for it there.
 *
 * An unprefixed URL is the main language.
 */
export function LocalisedSearchDialog(props: DefaultSearchDialogProps) {
  const { dictionaries, defaultLocale } = use(SearchTextContext);
  const prefix = (usePathname() || '/').split('/')[1] ?? '';
  const translations = dictionaries[prefix] ?? dictionaries[defaultLocale];

  const dialog = (
    <Suspense fallback={null}>
      <DefaultSearchDialog {...props} />
    </Suspense>
  );

  return translations ? <I18nProvider translations={translations}>{dialog}</I18nProvider> : dialog;
}
