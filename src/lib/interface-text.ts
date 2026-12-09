import 'server-only';

import { readSiteConfig, textFor } from './site-config';
import { fumadocsText, strings, type Strings } from './strings';

/**
 * The site's interface text for a language, with what Settings gives for it
 * laid over the built-in words.
 *
 * The built-in dictionaries cover the languages this project ships text for;
 * a language added in Settings has none and reads them in English. The words
 * a reader meets on the home page and in search can be written per language
 * in Settings, and this is where they take over.
 */

/** The text for `lang`, with the configured home-page and search words in place. */
export function siteStrings(lang: string): Strings {
  const t = strings(lang);
  const { home, navigation } = readSiteConfig();

  const one = textFor(home.articleLabel, lang);
  const many = textFor(home.articlesLabel, lang);

  return {
    ...t,
    home: {
      ...t.home,
      searchPlaceholder: textFor(navigation.searchLabel, lang) || t.home.searchPlaceholder,
      browseAll: textFor(home.browseAllLabel, lang) || t.home.browseAll,
      articles: (count: number) => {
        const word = count === 1 ? one : many;
        return word ? `${count} ${word}` : t.home.articles(count);
      },
      recentHeading: textFor(home.recentHeading, lang) || t.home.recentHeading,
      recentHint: textFor(home.recentHint, lang) || t.home.recentHint,
    },
  };
}

/**
 * Fumadocs' own interface text for `lang`, with the configured search words:
 * the navbar's button, the dialog's field, and what the dialog says when
 * nothing matches. The keys are Fumadocs' -- see `FUMADOCS_TEXT`.
 */
export function siteFumadocsText(locale: string | null | undefined): Record<string, string> {
  const { navigation, i18n } = readSiteConfig();
  const lang = locale ?? i18n.defaultLocale;
  const search = textFor(navigation.searchLabel, lang);
  const empty = textFor(navigation.searchEmpty, lang);

  return {
    ...fumadocsText(lang),
    ...(search ? { 'Search(search trigger)': search, 'Search(search dialog)': search } : {}),
    ...(empty ? { 'No results found(search dialog)': empty } : {}),
  };
}

/** `siteFumadocsText` for every language the site has, for the search dialog to pick from by URL. */
export function siteFumadocsDictionaries(): Record<string, Record<string, string>> {
  const { i18n } = readSiteConfig();
  return Object.fromEntries(i18n.locales.map((code) => [code, siteFumadocsText(code)]));
}
