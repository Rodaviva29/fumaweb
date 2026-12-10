import { describe, expect, it } from 'vitest';
import { splitLocale } from './shared';
import {
  customCssFor,
  docsIndexFor,
  isSectionHidden,
  normalise,
  socialDescriptionFor,
  socialImageFor,
  socialTitleFor,
  startUrlFor,
  textFor,
} from './site-config';

describe('home page text per language', () => {
  const i18n = { enabled: true, defaultLocale: 'pt-br', locales: ['pt-br', 'en'] };

  it('keeps a text saved before languages existed as the main language only', () => {
    const { home } = normalise({ i18n, home: { startLabel: 'Começar' } });

    expect(home.startLabel).toEqual({ 'pt-br': 'Começar' });
    expect(textFor(home.startLabel, 'en')).toBe('');
  });

  it('keeps each language, and drops empty and unknown ones', () => {
    const { home } = normalise({
      i18n,
      home: { helpHeading: { 'pt-br': ' Ajuda? ', en: '', xx: 'nope' } },
    });

    expect(home.helpHeading).toEqual({ 'pt-br': 'Ajuda?' });
  });
});

describe('the maintenance notice per language', () => {
  const i18n = { enabled: true, defaultLocale: 'pt-br', locales: ['pt-br', 'en'] };

  it('drops the old English default, so each language gets its own built-in text', () => {
    const { maintenance } = normalise({
      i18n,
      maintenance: {
        title: 'We will be right back',
        message: 'The documentation is briefly offline for maintenance. Please check back shortly.',
      },
    });

    expect(maintenance.title).toEqual({});
    expect(maintenance.message).toEqual({});
  });

  it('keeps a text somebody wrote, as the main language, and one per language', () => {
    expect(normalise({ i18n, maintenance: { title: 'Em obras' } }).maintenance.title).toEqual({
      'pt-br': 'Em obras',
    });
    expect(
      normalise({ i18n, maintenance: { message: { 'pt-br': 'Voltamos já', en: 'Back soon' } } })
        .maintenance.message,
    ).toEqual({ 'pt-br': 'Voltamos já', en: 'Back soon' });
  });
});

describe('languages added in Settings', () => {
  it('keeps a new language and its name', () => {
    const { i18n } = normalise({
      i18n: { enabled: true, defaultLocale: 'pt-br', locales: ['pt-br', 'en', 'es'], labels: { es: 'Español' } },
    });

    expect(i18n.locales).toEqual(['pt-br', 'en', 'es']);
    expect(i18n.labels).toEqual({ es: 'Español' });
  });

  it('drops codes that cannot be a URL prefix, and names of languages that are gone', () => {
    const { i18n } = normalise({
      i18n: {
        enabled: true,
        defaultLocale: 'pt-br',
        locales: ['pt-br', 'Es', 'api', 'fr', 'x'],
        labels: { fr: 'Français', de: 'Deutsch' },
      },
    });

    expect(i18n.locales).toEqual(['pt-br', 'fr']);
    expect(i18n.labels).toEqual({ fr: 'Français' });
  });
});

describe('a page file language', () => {
  const locales = ['pt-br', 'en'];

  it('reads the language suffix, and the main language without one', () => {
    expect(splitLocale('essencial.en', locales, 'pt-br')).toEqual({ key: 'essencial', locale: 'en' });
    expect(splitLocale('essencial', locales, 'pt-br')).toEqual({ key: 'essencial', locale: 'pt-br' });
  });

  it('treats nothing as a suffix with one language', () => {
    expect(splitLocale('essencial.en', [], 'pt-br')).toEqual({ key: 'essencial.en', locale: 'pt-br' });
  });
});

describe('navbar links', () => {
  it('reads a link saved before styles existed as a plain link', () => {
    const { links } = normalise({
      navigation: { links: [{ text: 'Guides', url: '/guides' }] },
    }).navigation;

    expect(links).toEqual([{ text: 'Guides', url: '/guides', style: 'link', color: '' }]);
  });

  it('puts the buttons beside the name unless told the end of the bar, and reads anything else as beside the name', () => {
    expect(normalise({}).navigation.buttonSide).toBe('start');
    expect(normalise({ navigation: { buttonSide: 'end' } }).navigation.buttonSide).toBe('end');
    expect(normalise({ navigation: { buttonSide: 'middle' } }).navigation.buttonSide).toBe('start');
  });

  it('keeps a button style and its colour, and rejects an unknown style', () => {
    const { links } = normalise({
      navigation: {
        links: [
          { text: 'Loja', url: 'https://loja.example.com', style: 'solid', color: '#2563eb' },
          { text: 'Discord', url: 'https://discord.gg/abc', style: 'neon' },
        ],
      },
    }).navigation;

    expect(links[0]).toMatchObject({ style: 'solid', color: '#2563eb' });
    expect(links[1]).toMatchObject({ style: 'link', color: '' });
  });

  it('gives a pasted host the scheme it is missing, and leaves paths alone', () => {
    const { links } = normalise({
      navigation: {
        links: [
          { text: 'Discord', url: 'discord.gg/abc' },
          { text: 'Docs', url: '/docs/intro' },
          { text: 'Top', url: '#top' },
          { text: 'Mail', url: 'mailto:oi@example.com' },
          { text: 'Shop', url: 'https://loja.example.com' },
        ],
      },
    }).navigation;

    expect(links.map((link) => link.url)).toEqual([
      'https://discord.gg/abc',
      '/docs/intro',
      '#top',
      'mailto:oi@example.com',
      'https://loja.example.com',
    ]);
  });
});

describe('home', () => {
  it('shows the home page and starts at /docs by default', () => {
    const config = normalise({});

    expect(config.home).toMatchObject({ redirect: '', startUrl: '', docsAtRoot: false });
    expect(startUrlFor(config)).toBe('/docs');
  });

  it('keeps a page path as the docs index address', () => {
    const config = normalise({
      home: { docsAtRoot: true, keepHome: true, indexSlug: '/informations/faq' },
    });

    expect(config.home.indexSlug).toBe('informations/faq');
    expect(docsIndexFor(config)).toBe('/informations/faq');
    expect(normalise({ home: { indexSlug: '/' } }).home.indexSlug).toBe('index');
  });

  it('drops a redirect of / onto itself', () => {
    expect(normalise({ home: { redirect: '/' } }).home.redirect).toBe('');
    expect(normalise({ home: { redirect: ' /docs/intro ' } }).home.redirect).toBe('/docs/intro');
  });
});

describe('logo', () => {
  it('defaults to the bundled mark with the name beside it', () => {
    expect(normalise({}).site).toMatchObject({ logo: '', showName: true });
  });
});

describe('link preview', () => {
  it('falls back to the tab title and the site description', () => {
    const config = normalise({ site: { name: 'Wiki', title: 'Wiki | Home', description: 'About' } });

    expect(socialTitleFor(config)).toBe('Wiki | Home');
    expect(socialDescriptionFor(config)).toBe('About');
  });

  it('uses the uploaded picture as it is', () => {
    const config = normalise({ social: { image: ' /docs-assets/card-1234abcd.png ' } });

    expect(socialImageFor(config, '/og/site.png')).toBe('/docs-assets/card-1234abcd.png');
  });

  it('gives the drawn card a new address when what it shows changes', () => {
    const before = socialImageFor(normalise({ site: { name: 'Old' } }), '/og/site.png');
    const after = socialImageFor(normalise({ site: { name: 'New' } }), '/og/site.png');

    expect(before).toMatch(/^\/og\/site\.png\?v=[0-9a-f]{8}$/);
    expect(after).not.toBe(before);
    expect(socialImageFor(normalise({ site: { name: 'Old' } }), '/og/site.png')).toBe(before);
  });
});

describe('custom CSS', () => {
  it('joins the navbar and footer CSS, navbar first', () => {
    const config = normalise({
      navigation: { css: '#nd-nav { height: 5rem; }' },
      footer: { css: '#site-footer > a { color: red; }' },
    });

    expect(customCssFor(config)).toBe(
      '#nd-nav { height: 5rem; }\n#site-footer > a { color: red; }',
    );
  });

  it('cannot close the style element it is written into', () => {
    const config = normalise({ footer: { css: 'a{}</style><script>alert(1)</script>' } });

    expect(customCssFor(config)).not.toContain('</');
  });

  it('is empty when nothing is set', () => {
    expect(customCssFor(normalise({}))).toBe('');
  });
});

describe('page CSS', () => {
  it('keeps the maintenance and 404 CSS apart from the chrome', () => {
    const config = normalise({
      maintenance: { css: '#maintenance-screen { color: red; }' },
      notFound: { css: '#not-found { color: blue; }' },
    });

    expect(config.maintenance.css).toBe('#maintenance-screen { color: red; }');
    expect(config.notFound.css).toBe('#not-found { color: blue; }');
    expect(customCssFor(config)).toBe('');
  });
});

describe('footer credit', () => {
  it('shows the default line until one is written', () => {
    expect(normalise({}).footer).toMatchObject({ showCredit: true, credit: '', creditUrl: '' });
  });

  it('keeps a custom line, its link, and the switch', () => {
    const { footer } = normalise({
      footer: { showCredit: false, credit: 'Feito pela Acme', creditUrl: 'example.com' },
    });

    expect(footer).toMatchObject({
      showCredit: false,
      credit: 'Feito pela Acme',
      creditUrl: 'https://example.com',
    });
  });
});

describe('home sections', () => {
  it('shows everything until something is switched off', () => {
    const config = normalise({});

    expect(config.home).toMatchObject({
      showPopular: true,
      showSections: true,
      foldersOnly: false,
      hiddenSections: [],
      showRecent: true,
      showHelp: true,
    });
    expect(isSectionHidden(config, 'guides')).toBe(false);
  });

  it('hides a section by folder name, however the tree qualifies it', () => {
    const config = normalise({ home: { hiddenSections: ['guides', 'guides', 7] } });

    expect(config.home.hiddenSections).toEqual(['guides']);
    expect(isSectionHidden(config, 'guides')).toBe(true);
    expect(isSectionHidden(config, 'pt-br:guides')).toBe(true);
    expect(isSectionHidden(config, 'root')).toBe(false);
  });
});

describe('access roles', () => {
  it('starts with none', () => {
    expect(normalise({}).access.roles).toEqual([]);
  });

  it('keeps a role with a Discord id, named by it when it has no name', () => {
    const { access } = normalise({
      access: {
        roles: [
          { id: ' 112233445566778899 ', name: ' Staff ' },
          { id: '998877665544332211' },
        ],
      },
    });

    expect(access.roles).toEqual([
      { id: '112233445566778899', name: 'Staff' },
      { id: '998877665544332211', name: '998877665544332211' },
    ]);
  });

  it('drops what Discord could not check: no id, not an id, the same id twice', () => {
    const { access } = normalise({
      access: {
        roles: [
          { id: '', name: 'Empty' },
          { id: 'staff', name: 'A name, not an id' },
          { id: 112233445566778899, name: 'A number, already rounded' },
          { id: '112233445566778899', name: 'First' },
          { id: '112233445566778899', name: 'Again' },
        ],
      },
    });

    expect(access.roles).toEqual([{ id: '112233445566778899', name: 'First' }]);
  });
});

describe('page pictures', () => {
  it('opens pictures in the viewer unless turned off', () => {
    expect(normalise({}).images).toEqual({ zoom: true });
    expect(normalise({ images: { zoom: false } }).images).toEqual({ zoom: false });
    // not a switch, so the default
    expect(normalise({ images: { zoom: 'no' } }).images).toEqual({ zoom: true });
  });
});

describe('integrations', () => {
  const UUID = '4f3c2a1b-9d8e-4f7a-b6c5-1a2b3c4d5e6f';

  it('is off until an ID is filled in', () => {
    const { integrations } = normalise({});
    expect(integrations.umami.websiteId).toBe('');
    expect(integrations.umami.scriptUrl).toBe('https://cloud.umami.is/script.js');
    expect(integrations.trackPrivatePages).toBe(false);
  });

  it('keeps valid IDs and drops what is not one', () => {
    const { integrations } = normalise({
      integrations: {
        umami: { websiteId: ` ${UUID} `, scriptUrl: 'javascript:alert(1)' },
        googleAnalytics: { measurementId: 'g-abc123xyz' },
        intercom: { appId: 'not an id!', region: 'mars' },
        crisp: { websiteId: 'nope' },
      },
    });

    expect(integrations.umami).toEqual({ websiteId: UUID, scriptUrl: 'https://cloud.umami.is/script.js' });
    expect(integrations.googleAnalytics.measurementId).toBe('G-ABC123XYZ');
    expect(integrations.intercom).toEqual({ appId: '', region: 'us' });
    expect(integrations.crisp.websiteId).toBe('');
  });

  it('takes a self-hosted script, and custom code within its limit', () => {
    const { integrations } = normalise({
      integrations: {
        umami: { scriptUrl: 'https://stats.example.com/script.js' },
        customHead: '  <script src="/x.js"></script>  ',
        customBody: 'x'.repeat(20_001),
      },
    });

    expect(integrations.umami.scriptUrl).toBe('https://stats.example.com/script.js');
    expect(integrations.customHead).toBe('<script src="/x.js"></script>');
    expect(integrations.customBody).toBe('');
  });
});
