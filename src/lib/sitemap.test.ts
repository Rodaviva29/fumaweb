import { describe, expect, it } from 'vitest';
import { sitemapEntries, type SitemapOptions, type SitemapPage } from './sitemap';

const origin = new URL('https://wiki.example.com');
const oneLanguage = { enabled: false, defaultLocale: 'en', locales: ['en'] };
const twoLanguages = { enabled: true, defaultLocale: 'pt-br', locales: ['pt-br', 'en'] };

function page(url: string, file: string, locale?: string): SitemapPage {
  const key = file.replace(/\.(?:pt-br|en)\.mdx$/, '.mdx');
  const slugs = key.replace(/(?:^|\/)?index\.mdx$|\.mdx$/, '').split('/').filter(Boolean);

  return { url, slugs, path: key, absolutePath: `/content/docs/${file}`, locale };
}

function entries(options: Partial<SitemapOptions> & Pick<SitemapOptions, 'pages'>) {
  return sitemapEntries({
    origin,
    i18n: oneLanguage,
    hasHome: true,
    updatedAt: () => null,
    ...options,
  });
}

describe('sitemap', () => {
  it('lists the home page and every page, at full addresses', () => {
    const result = entries({
      pages: [page('/docs', 'index.mdx'), page('/docs/guides/intro', 'guides/intro.mdx')],
    });

    expect(result.map((entry) => entry.url)).toEqual([
      'https://wiki.example.com/',
      'https://wiki.example.com/docs',
      'https://wiki.example.com/docs/guides/intro',
    ]);
    expect(result.every((entry) => entry.alternates === undefined)).toBe(true);
  });

  it('leaves out the home page when / is not one', () => {
    const result = entries({ hasHome: false, pages: [page('/', 'index.mdx')] });

    expect(result.map((entry) => entry.url)).toEqual(['https://wiki.example.com/']);
  });

  it('dates a page by when its file last changed', () => {
    const when = Date.UTC(2026, 10, 7);
    const [entry] = entries({
      hasHome: false,
      pages: [page('/docs/a', 'a.mdx')],
      updatedAt: () => when,
    });

    expect(entry.lastModified).toEqual(new Date(when));
  });

  it('lists the page an index address names, not the index file under it', () => {
    const faq = page('/informations/faq', 'informations/faq.mdx');
    const result = entries({
      hasHome: false,
      pages: [page('/informations/faq', 'index.mdx'), faq],
      updatedAt: (p) => (p === faq ? 1 : 2),
    });

    expect(result).toHaveLength(1);
    expect(result[0].lastModified).toEqual(new Date(1));
  });

  it('links the translations of a page to each other', () => {
    const result = entries({
      i18n: twoLanguages,
      hasHome: false,
      pages: [
        page('/docs/intro', 'intro.mdx', 'pt-br'),
        page('/en/docs/intro', 'intro.en.mdx', 'en'),
      ],
    });

    const languages = {
      'pt-br': 'https://wiki.example.com/docs/intro',
      en: 'https://wiki.example.com/en/docs/intro',
      'x-default': 'https://wiki.example.com/docs/intro',
    };
    expect(result).toEqual([
      { url: 'https://wiki.example.com/docs/intro', alternates: { languages } },
      { url: 'https://wiki.example.com/en/docs/intro', alternates: { languages } },
    ]);
  });

  it('does not list an untranslated page again under another language', () => {
    const result = entries({
      i18n: twoLanguages,
      hasHome: false,
      pages: [
        page('/docs/intro', 'intro.mdx', 'pt-br'),
        // the main language's file, standing in for the missing translation
        page('/en/docs/intro', 'intro.mdx', 'en'),
      ],
    });

    expect(result).toEqual([{ url: 'https://wiki.example.com/docs/intro', alternates: undefined }]);
  });

  it('gives every language its own home page', () => {
    const result = entries({ i18n: twoLanguages, pages: [] });

    expect(result.map((entry) => entry.url)).toEqual([
      'https://wiki.example.com/',
      'https://wiki.example.com/en',
    ]);
    expect(result[1].alternates?.languages).toEqual({
      'pt-br': 'https://wiki.example.com/',
      en: 'https://wiki.example.com/en',
      'x-default': 'https://wiki.example.com/',
    });
  });
});
