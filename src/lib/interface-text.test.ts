import { describe, expect, it, vi } from 'vitest';
import { normalise, type SiteConfig } from './site-config';

// a site whose main language was added in Settings, so has no built-in text
let config: SiteConfig = normalise({});
vi.mock('./site-config', async (original) => ({
  ...(await original<typeof import('./site-config')>()),
  readSiteConfig: () => config,
}));

const { siteFumadocsDictionaries, siteFumadocsText, siteStrings } = await import('./interface-text');

const i18n = { enabled: true, defaultLocale: 'pt', locales: ['pt', 'en'], labels: { pt: 'Português' } };

describe('interface text written in Settings', () => {
  it('takes over the home page words in its language, and leaves the rest to the built-in ones', () => {
    config = normalise({
      i18n,
      home: {
        browseAllLabel: { pt: 'Ver tudo' },
        articleLabel: { pt: 'artigo' },
        articlesLabel: { pt: 'artigos' },
        recentHeading: { pt: 'Atualizado recentemente' },
        recentHint: { pt: 'As últimas alterações.' },
      },
      navigation: { searchLabel: { pt: 'Pesquisar' } },
    });

    const pt = siteStrings('pt').home;
    expect(pt.browseAll).toBe('Ver tudo');
    expect(pt.articles(1)).toBe('1 artigo');
    expect(pt.articles(3)).toBe('3 artigos');
    expect(pt.recentHeading).toBe('Atualizado recentemente');
    expect(pt.recentHint).toBe('As últimas alterações.');
    expect(pt.searchPlaceholder).toBe('Pesquisar');
    // not written: still the built-in (English) words
    expect(pt.popular).toBe('Popular pages');

    // another language with nothing written keeps its own
    const en = siteStrings('en').home;
    expect(en.browseAll).toBe('Browse all');
    expect(en.articles(2)).toBe('2 articles');
  });

  it('uses the built-in plural when only the singular is written', () => {
    config = normalise({ i18n, home: { articleLabel: { pt: 'artigo' } } });

    expect(siteStrings('pt').home.articles(1)).toBe('1 artigo');
    expect(siteStrings('pt').home.articles(4)).toBe('4 articles');
  });

  it('gives Fumadocs the search words, in the navbar, the dialog and its empty state', () => {
    config = normalise({ i18n, navigation: { searchLabel: { pt: 'Pesquisar' }, searchEmpty: { pt: 'Sem resultados' } } });

    const pt = siteFumadocsText('pt');
    expect(pt['Search(search trigger)']).toBe('Pesquisar');
    expect(pt['Search(search dialog)']).toBe('Pesquisar');
    expect(pt['No results found(search dialog)']).toBe('Sem resultados');
    expect(siteFumadocsText('en')['Search(search trigger)']).toBe('Search');

    // one dictionary per language the site has, for the dialog to pick by URL
    expect(Object.keys(siteFumadocsDictionaries())).toEqual(['pt', 'en']);
    // no language given: the main one
    expect(siteFumadocsText(null)['Search(search trigger)']).toBe('Pesquisar');
  });
});
