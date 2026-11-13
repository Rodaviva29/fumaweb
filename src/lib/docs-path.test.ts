import { describe, expect, it } from 'vitest';
import { docsPathAtRoot } from './docs-path';

const locales = ['en', 'pt-br'];
const at = (pathname: string) => docsPathAtRoot(pathname, locales);

describe('docs without the /docs prefix', () => {
  it('routes a bare address as its /docs equivalent', () => {
    expect(at('/guides/intro')).toEqual({ path: '/docs/guides/intro' });
    expect(at('/components')).toEqual({ path: '/docs/components' });
  });

  it('makes the docs index the front page', () => {
    expect(at('/')).toEqual({ path: '/docs' });
  });

  it('redirects the old prefixed address to the new one', () => {
    expect(at('/docs/guides/intro')).toEqual({ redirect: '/guides/intro' });
    expect(at('/docs')).toEqual({ redirect: '/' });
  });

  it('does not mistake a page that merely starts with "docs" for the prefix', () => {
    expect(at('/docs-style')).toEqual({ path: '/docs/docs-style' });
  });

  it('carries a locale prefix across', () => {
    expect(at('/en/guides/intro')).toEqual({ path: '/en/docs/guides/intro' });
    expect(at('/en')).toEqual({ path: '/en/docs' });
    expect(at('/en/docs/guides')).toEqual({ redirect: '/en/guides' });
    expect(at('/pt-br/docs')).toEqual({ redirect: '/pt-br' });
  });

  it('leaves the editor, the API and the plain-text endpoints alone', () => {
    for (const path of ['/editor', '/api/search', '/og/docs/a/image.png', '/llms.mdx/docs/a/content.md', '/_next/static/x.js']) {
      expect(at(path)).toEqual({ path });
    }
  });

  it('leaves files alone, but not a request for a page as Markdown', () => {
    expect(at('/icon.svg')).toEqual({ path: '/icon.svg' });
    expect(at('/docs-assets/logo-1a2b.png')).toEqual({ path: '/docs-assets/logo-1a2b.png' });
    expect(at('/llms.txt')).toEqual({ path: '/llms.txt' });
    expect(at('/guides/intro.md')).toEqual({ path: '/docs/guides/intro.md' });
  });
});

describe('docs without the prefix, home page kept', () => {
  const kept = (pathname: string) => docsPathAtRoot(pathname, locales, '/index');

  it('leaves / to the home page', () => {
    expect(kept('/')).toEqual({ path: '/' });
    expect(kept('/en')).toEqual({ path: '/en' });
  });

  it('serves the docs index at its own path, not at /docs', () => {
    expect(kept('/index')).toEqual({ path: '/docs' });
    expect(kept('/en/index')).toEqual({ path: '/en/docs' });
  });

  it('redirects /docs to the index, so the prefix is gone everywhere', () => {
    expect(kept('/docs')).toEqual({ redirect: '/index' });
    expect(kept('/en/docs')).toEqual({ redirect: '/en/index' });
  });

  it('still moves every other page', () => {
    expect(kept('/guides/intro')).toEqual({ path: '/docs/guides/intro' });
    expect(kept('/docs/guides/intro')).toEqual({ redirect: '/guides/intro' });
  });

  it('takes a page path as the index address', () => {
    const atPage = (pathname: string) => docsPathAtRoot(pathname, locales, '/informations/faq');

    expect(atPage('/informations/faq')).toEqual({ path: '/docs' });
    expect(atPage('/en/informations/faq')).toEqual({ path: '/en/docs' });
    expect(atPage('/docs')).toEqual({ redirect: '/informations/faq' });
    expect(atPage('/informations/changelog')).toEqual({ path: '/docs/informations/changelog' });
  });
});
