import { describe, expect, it } from 'vitest';
import { requestedTranslationKeys } from '../test/fumadocs-keys';
import { DARK_PRESETS, LOCALE_CODES } from './shared';
import { fumadocsText, strings } from './strings';

/** Every leaf of a dictionary, as dotted paths. */
function paths(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];

  return Object.entries(value).flatMap(([key, child]) =>
    paths(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe('interface text', () => {
  const english = strings('en');

  it('covers every published language', () => {
    for (const locale of LOCALE_CODES) {
      expect(paths(strings(locale)).sort()).toEqual(paths(english).sort());
    }
  });

  it('actually translates rather than echoing English', () => {
    const pt = strings('pt-br');

    expect(pt.home.recentHeading).not.toBe(english.home.recentHeading);
    expect(pt.editor.save).not.toBe(english.editor.save);
    expect(pt.settings.title).not.toBe(english.settings.title);
    expect(pt.settings.languages.hint).not.toBe(english.settings.languages.hint);
  });

  it('groups the settings panel by tab, with a string for every tab', () => {
    // the rail is built from `TABS`, so a tab with no label would render blank
    expect(Object.keys(english.settings.tabs)).toEqual([
      'site',
      'home',
      'navbar',
      'footer',
      'pages',
      'languages',
      'integrations',
      'import',
      'backup',
      'access',
      'maintenance',
      'publishing',
      'ai',
    ]);
  });

  it('names and explains every dark palette', () => {
    // the radio list is built from `DARK_PRESETS`, so a palette with no entry
    // here would render as an unlabelled button
    expect(Object.keys(english.settings.site.darkPresets).sort()).toEqual(
      [...DARK_PRESETS].sort(),
    );

    for (const preset of DARK_PRESETS) {
      expect(english.settings.site.darkPresets[preset].label).toBeTruthy();
      expect(english.settings.site.darkPresets[preset].hint).toBeTruthy();
    }
  });

  it('falls back instead of showing a key for an unknown language', () => {
    expect(strings('klingon')).toBe(english);
    expect(strings(undefined)).toBe(english);
    expect(strings(null)).toBe(english);
  });

  it('pluralises in each language', () => {
    expect(english.home.articles(1)).toContain('article');
    expect(english.home.articles(2)).toContain('articles');
    expect(strings('pt-br').home.articles(1)).toContain('artigo');
    expect(strings('pt-br').home.articles(2)).toContain('artigos');
  });
});

/**
 * Fumadocs' own text is matched by key, and an unmatched key falls back to
 * English instead of failing -- so without these the interface could quietly
 * revert on an upgrade and nothing would notice.
 */
describe("Fumadocs' interface text", () => {
  const requested = requestedTranslationKeys();

  it('reads the keys back out of the installed package', () => {
    // guards the guard: a parse that found nothing would pass every test below
    expect(requested.size).toBeGreaterThan(50);
    expect([...requested.keys()]).toContain('Search(search dialog)');
  });

  it('translates the search dialog and its navbar trigger', () => {
    const pt = fumadocsText('pt-br');

    // the Ctrl+K input: placeholder, aria-label and dialog title at once
    expect(pt['Search(search dialog)']).toBe('Buscar');
    expect(pt['Search(search trigger)']).toBe('Buscar');
  });

  it('only uses keys Fumadocs asks for', () => {
    const unknown = Object.keys(fumadocsText('pt-br')).filter((key) => !requested.has(key));

    // A key here that the package never asks for is dead -- usually because an
    // upgrade renamed the call site's note, which turns the string back to
    // English on the page. The current keys are in the message when it fails.
    expect(unknown, `not asked for by fumadocs-ui:\n${unknown.join('\n')}`).toEqual([]);
  });

  it('covers the chrome of the layouts this site uses', () => {
    // `notebook` for the docs, `home` for the wiki pages, plus the slots and
    // content components both share. The other layouts ship in the same
    // package but are never rendered here.
    const reachable = ['layouts/notebook/', 'layouts/home/', 'layouts/shared/', 'components/'];

    const pt = fumadocsText('pt-br');
    const missing = [...requested]
      .filter(([, files]) => files.some((file) => reachable.some((dir) => file.startsWith(dir))))
      .map(([key]) => key)
      .filter((key) => !(key in pt));

    expect(missing, `untranslated:\n${missing.join('\n')}`).toEqual([]);
  });

  it('spells English out rather than leaving it empty', () => {
    const en = fumadocsText('en');
    const pt = fumadocsText('pt-br');

    // An empty English map could not undo the Portuguese one stacked above it
    // under `[lang]`, so each key has to carry its own English text back.
    expect(Object.keys(en).sort()).toEqual(Object.keys(pt).sort());
    expect(en['Search(search dialog)']).toBe('Search');
    expect(en['On this page(table of contents)']).toBe('On this page');
    expect(en['Close(image zoom)(aria-label)']).toBe('Close');
    expect(en['Search failed, showing results for {query}(search dialog)']).toBe(
      'Search failed, showing results for {query}',
    );

    expect(fumadocsText(undefined)).toBe(en);
    expect(fumadocsText('klingon')).toBe(en);
  });

  it('recovers English from the key without cutting into the text', () => {
    const en = fumadocsText('en');

    // The English is reconstructed by dropping the key's trailing `(note)`
    // groups, so what it drops must be notes and nothing else -- otherwise a
    // string like "Close(image zoom)(aria-label)" could lose a real word.
    for (const [key, english] of Object.entries(en)) {
      expect(key.startsWith(english), `${key} does not start with ${english}`).toBe(true);
      expect(key.slice(english.length), `trimmed from ${key}`).toMatch(/^(\([^()]*\))*$/);
      expect(english.length).toBeGreaterThan(0);
    }
  });
});
