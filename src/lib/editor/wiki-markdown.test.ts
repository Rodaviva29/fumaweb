import { describe, expect, it } from 'vitest';
import { parseMdast } from '@/editor/mdx/processor';
import {
  composePage,
  convertPage,
  parseWikiIndex,
  targetFor,
  type ConvertContext,
  type TargetContext,
} from './wiki-markdown';

/**
 * The Magic Import conversion.
 *
 * The assertion that matters most is not any single rewrite -- it is
 * `parses()`. MDX is not Markdown, and the ways a fetched page breaks it are
 * all silent until a reader opens the page: a `{` in prose, an unclosed
 * `<br>`, an HTML comment, a `style="..."` attribute. So almost every case
 * here ends by parsing the result with the editor's own MDX parser, which is
 * the same one the published site uses.
 */

/** Parse with the editor's parser, failing the test with its own message. */
function parses(mdx: string): true {
  parseMdast(mdx);
  return true;
}

const CONTEXT: ConvertContext = {
  origin: 'https://wiki.example.com',
  locales: ['en', 'pt-br'],
  docsBase: '/docs',
  dir: '',
};

const TARGETS: TargetContext = {
  locales: ['en', 'pt-br'],
  sourceLocale: 'pt-br',
  unsuffixedLocale: 'en',
  dir: '',
};

/* -------------------------------------------------------------------------- */
/*  The index                                                                 */
/* -------------------------------------------------------------------------- */

describe('parseWikiIndex', () => {
  const INDEX = `# Poké LX

> Everything about the server.

## Português

- [Wiki do PokéLX](https://wiki.example.com/wiki-do-pokelx.md): A porta de entrada.
- [Discord](https://wiki.example.com/wiki/discord.md)

## English

- [Discord](https://wiki.example.com/en/wiki/discord.md): The Discord bot.
- [Elsewhere](https://other.example.org/page.md): not this wiki
`;

  it('reads the title, the summary and every entry in order', () => {
    const index = parseWikiIndex(INDEX, 'https://wiki.example.com/llms.txt');

    expect(index.title).toBe('Poké LX');
    expect(index.summary).toBe('Everything about the server.');
    expect(index.entries.map((entry) => entry.url)).toEqual([
      'https://wiki.example.com/wiki-do-pokelx.md',
      'https://wiki.example.com/wiki/discord.md',
      'https://wiki.example.com/en/wiki/discord.md',
    ]);
  });

  it('keeps the section each page was listed under', () => {
    const { entries } = parseWikiIndex(INDEX, 'https://wiki.example.com/llms.txt');

    expect(entries.map((entry) => entry.section)).toEqual([
      'Português',
      'Português',
      'English',
    ]);
  });

  it('keeps the description after the colon', () => {
    const { entries } = parseWikiIndex(INDEX, 'https://wiki.example.com/llms.txt');

    expect(entries[0].description).toBe('A porta de entrada.');
    expect(entries[1].description).toBe('');
  });

  it('drops links to other hosts', () => {
    const { entries } = parseWikiIndex(INDEX, 'https://wiki.example.com/llms.txt');

    expect(entries.some((entry) => entry.url.includes('other.example.org'))).toBe(false);
  });

  it('derives the .md source for an index that links the page itself', () => {
    const { entries } = parseWikiIndex(
      '- [A](https://wiki.example.com/guides/a)\n- [B](https://wiki.example.com/guides/)',
      'https://wiki.example.com/llms.txt',
    );

    expect(entries.map((entry) => entry.url)).toEqual([
      'https://wiki.example.com/guides/a.md',
      'https://wiki.example.com/guides/index.md',
    ]);
  });

  it('ignores a listed asset, which is not a page', () => {
    const { entries } = parseWikiIndex(
      '- [Logo](https://wiki.example.com/logo.png)\n- [Data](https://wiki.example.com/x.json)',
      'https://wiki.example.com/llms.txt',
    );

    expect(entries).toEqual([]);
  });
});

/* -------------------------------------------------------------------------- */
/*  Where a page lands                                                        */
/* -------------------------------------------------------------------------- */

describe('targetFor', () => {
  it('gives an unprefixed page the source language as a filename suffix', () => {
    expect(targetFor('https://wiki.example.com/wiki/discord.md', TARGETS)).toEqual({
      path: 'wiki/discord.pt-br.mdx',
      slug: 'wiki/discord',
      locale: 'pt-br',
    });
  });

  it('turns the wiki’s locale directory into a sibling file', () => {
    // the whole point: /en/wiki/discord.md is `discord.mdx`, beside
    // `discord.pt-br.mdx`, because Fumadocs keeps translations as siblings
    expect(targetFor('https://wiki.example.com/en/wiki/discord.md', TARGETS)).toEqual({
      path: 'wiki/discord.mdx',
      slug: 'wiki/discord',
      locale: 'en',
    });
  });

  it('writes the landing page as index', () => {
    expect(targetFor('https://wiki.example.com/.md', TARGETS)?.path).toBe('index.pt-br.mdx');
    expect(targetFor('https://wiki.example.com/en/.md', TARGETS)?.path).toBe('index.mdx');
  });

  it('folds accents rather than dropping the letters', () => {
    expect(targetFor('https://wiki.example.com/informações/faq.md', TARGETS)?.path).toBe(
      'informacoes/faq.pt-br.mdx',
    );
  });

  it('prefixes the destination folder', () => {
    expect(
      targetFor('https://wiki.example.com/wiki/cash.md', { ...TARGETS, dir: 'dropmc' })?.path,
    ).toBe('dropmc/wiki/cash.pt-br.mdx');
  });

  it('cannot be talked out of the content directory', () => {
    // `..` is not a path segment by the time it is a filename
    expect(targetFor('https://wiki.example.com/../../etc/passwd.md', TARGETS)?.path).toBe(
      'etc/passwd.pt-br.mdx',
    );
  });
});

/* -------------------------------------------------------------------------- */
/*  GitBook                                                                   */
/* -------------------------------------------------------------------------- */

describe('convertPage: GitBook', () => {
  it('lifts the H1 into the title and takes it out of the body', () => {
    const { title, body } = convertPage('# Essencial\n\nAlgum texto.\n', CONTEXT);

    expect(title).toBe('Essencial');
    expect(body).not.toContain('# Essencial');
    expect(body.trim()).toBe('Algum texto.');
  });

  it('reads a title through the decoration GitBook wraps it in', () => {
    const { title } = convertPage('# <mark style="color:red">**Cash**</mark>\n', CONTEXT);

    expect(title).toBe('Cash');
  });

  it('turns a hint into a Callout of the matching type', () => {
    const { body } = convertPage(
      '{% hint style="info" %}\nBe careful.\n{% endhint %}\n\n{% hint style="danger" %}\nNo.\n{% endhint %}\n',
      CONTEXT,
    );

    expect(body).toContain('<Callout type="info">');
    expect(body).toContain('<Callout type="error">');
    expect(parses(body)).toBe(true);
  });

  it('rebuilds tabs with the labels Fumadocs needs in both places', () => {
    const { body } = convertPage(
      '{% tabs %}\n{% tab title="Java" %}\nJava text.\n{% endtab %}\n{% tab title="Bedrock" %}\nBedrock text.\n{% endtab %}\n{% endtabs %}\n',
      CONTEXT,
    );

    expect(body).toContain('<Tabs items={["Java","Bedrock"]}>');
    expect(body).toContain('<Tab value="Java">');
    expect(body).toContain('<Tab value="Bedrock">');
    expect(parses(body)).toBe(true);
  });

  it('leaves no directive behind, whatever it was', () => {
    const { body } = convertPage(
      '{% stepper %}\n{% step %}\nFirst.\n{% endstep %}\n{% endstepper %}\n\n{% file src="x.zip" %}\n',
      CONTEXT,
    );

    // a `{` surviving here is not a cosmetic problem: MDX reads it as the
    // start of an expression and the page stops rendering
    expect(body).not.toMatch(/\{%/);
    expect(body).toContain('First.');
    expect(parses(body)).toBe(true);
  });

  it('turns a cross-reference into a link', () => {
    const { body } = convertPage(
      '{% content-ref url="wiki/discord.md" %}\n[discord](wiki/discord.md)\n{% endcontent-ref %}\n',
      CONTEXT,
    );

    expect(body).toContain('(/docs/wiki/discord)');
    expect(parses(body)).toBe(true);
  });

  it("keeps the colours of GitBook's <mark>, which the site draws, and nothing else", () => {
    const { body } = convertPage(
      'Some <mark style="color:red">red</mark>, <mark style="background-color:$success;">green</mark> and <mark style="font-weight:bold">plain</mark> text.\n',
      CONTEXT,
    );

    expect(body).toContain('<mark style="color: red">red</mark>');
    expect(body).toContain('<mark style="background-color: #22c55e">green</mark>');
    expect(body).toContain('<mark>plain</mark>');
    expect(parses(body)).toBe(true);
  });

  it('strips any other style attribute, which would throw at render', () => {
    const { body } = convertPage('Some <span style="font-size:20px">big</span> text.\n', CONTEXT);

    expect(body).not.toContain('style=');
    expect(parses(body)).toBe(true);
  });

  it('keeps an HTML table and closes its void tags', () => {
    const { body } = convertPage(
      '<table><thead><tr><th width="100">Cmd</th></tr></thead><tbody><tr><td>a<br>b</td></tr></tbody></table>\n',
      CONTEXT,
    );

    expect(body).toContain('<br />');
    expect(body).toContain('width="100"');
    expect(parses(body)).toBe(true);
  });

  it('keeps a blockquote the author actually wrote', () => {
    const { body } = convertPage('> Worth knowing.\n\n# Cash\n\nText.\n', CONTEXT);

    expect(body).toContain('> Worth knowing.');
  });

  it('keeps a sentence that genuinely discusses the platform', () => {
    // naming GitBook is not the same as being credited to it
    const { body } = convertPage('# X\n\nWe moved off GitBook last year.\n', CONTEXT);

    expect(body).toContain('We moved off GitBook last year.');
  });

  it('prefers the link inside a cross-reference over GitBook’s page id', () => {
    const { body } = convertPage(
      '{% content-ref url="/pages/-Mca1yJWcImkUxZRu1ZE" %}\n[Essencial](/wiki/discord/essencial.md)\n{% endcontent-ref %}\n',
      CONTEXT,
    );

    expect(body).toContain('[Essencial](/docs/wiki/discord/essencial)');
    expect(body).not.toContain('Mca1yJWcImkUxZRu1ZE');
  });
});

/* -------------------------------------------------------------------------- */
/*  The wrapper each platform serves its Markdown inside                      */
/* -------------------------------------------------------------------------- */

describe('convertPage: platform furniture', () => {
  // Copied from what the two wikis actually serve, because the first attempt
  // at stripping these was written against a guess at the wording and let
  // both of them through.

  it('drops Mintlify’s preamble, whose index URL is bare', () => {
    const { title, body } = convertPage(
      [
        '> ## Documentation Index',
        '> Fetch the complete documentation index at: https://wiki.example.com/llms.txt',
        '> Use this file to discover all available pages before exploring further.',
        '',
        '# Cash',
        '',
        'Real text.',
        '',
      ].join('\n'),
      CONTEXT,
    );

    expect(title).toBe('Cash');
    expect(body).not.toContain('Documentation Index');
    expect(body).not.toContain('llms.txt');
    expect(body.trim()).toBe('Real text.');
  });

  it('drops GitBook’s preamble, whose index URL is a link', () => {
    const { body } = convertPage(
      [
        '> For the complete documentation index, see [llms.txt](https://wiki.example.com/llms.txt).',
        '',
        '# Configurações Discord',
        '',
        'Real text.',
        '',
      ].join('\n'),
      CONTEXT,
    );

    expect(body).not.toContain('llms.txt');
    expect(body.trim()).toBe('Real text.');
  });

  it('drops Mintlify’s credit, which does not begin with the credit words', () => {
    const { body } = convertPage(
      [
        '# Cash',
        '',
        'Real text.',
        '',
        '',
        'This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.',
        '',
      ].join('\n'),
      CONTEXT,
    );

    expect(body).not.toContain('Mintlify');
    expect(body.trim()).toBe('Real text.');
  });

  it('drops a credit together with the rule drawn above it', () => {
    const { body } = convertPage(
      '# X\n\nReal text.\n\n---\n\n_Powered by [GitBook](https://gitbook.com)_\n',
      CONTEXT,
    );

    expect(body).not.toContain('GitBook');
    expect(body.trim()).toBe('Real text.');
  });

  it('keeps a horizontal rule that is part of the page', () => {
    const { body } = convertPage('# X\n\nOne.\n\n---\n\nTwo.\n', CONTEXT);

    expect(body).toContain('---');
    expect(body).toContain('Two.');
  });
});

/* -------------------------------------------------------------------------- */
/*  Mintlify                                                                  */
/* -------------------------------------------------------------------------- */

describe('convertPage: Mintlify', () => {
  it('maps its callouts onto the one this site registers', () => {
    const { body } = convertPage(
      '<Note>Mind this.</Note>\n\n<Warning>Careful.</Warning>\n\n<Check>Done.</Check>\n',
      CONTEXT,
    );

    expect(body).toContain('<Callout type="info">');
    expect(body).toContain('<Callout type="warn">');
    expect(body).toContain('<Callout type="success">');
    expect(parses(body)).toBe(true);
  });

  it('carries a callout title across', () => {
    const { body } = convertPage('<Note title="Heads up">Text.</Note>\n', CONTEXT);

    expect(body).toContain('title="Heads up"');
    expect(parses(body)).toBe(true);
  });

  it('renames the group components', () => {
    const { body } = convertPage(
      '<CardGroup cols={2}>\n<Card title="A" href="/a">x</Card>\n</CardGroup>\n',
      CONTEXT,
    );

    expect(body).toContain('<Cards');
    expect(body).toContain('</Cards>');
    expect(parses(body)).toBe(true);
  });

  it('unwraps a component this site does not have, keeping the content', () => {
    const { body } = convertPage(
      '<Frame>\n![Shot](https://wiki.example.com/a.png)\n</Frame>\n\n<Columns>\n<Column>Left</Column>\n</Columns>\n',
      CONTEXT,
    );

    // leaving <Frame> in place would not look wrong, it would throw: the
    // component is not in `src/components/mdx.tsx`
    expect(body).not.toContain('<Frame>');
    expect(body).not.toContain('<Column>');
    expect(body).toContain('![Shot]');
    expect(body).toContain('Left');
    expect(parses(body)).toBe(true);
  });

  it('gives a titled step its title back as content', () => {
    const { body } = convertPage(
      '<Steps>\n<Step title="Install it">Run the thing.</Step>\n</Steps>\n',
      CONTEXT,
    );

    expect(body).toContain('**Install it**');
    expect(parses(body)).toBe(true);
  });
});

/* -------------------------------------------------------------------------- */
/*  Keeping it parseable                                                      */
/* -------------------------------------------------------------------------- */

describe('convertPage: MDX safety', () => {
  it('escapes braces in prose, which MDX would read as an expression', () => {
    const { body } = convertPage('Run /pay {player} {amount}.\n', CONTEXT);

    expect(body).not.toMatch(/[{}]/);
    expect(body).toContain('&#123;player&#125;');
    expect(parses(body)).toBe(true);
  });

  it('escapes a less-than that cannot be a tag', () => {
    const { body } = convertPage('Use it when a < b and 3<4.\n', CONTEXT);

    expect(body).toContain('&lt;');
    expect(parses(body)).toBe(true);
  });

  it('writes an autolink as a link, which MDX would read as a broken tag', () => {
    const { body } = convertPage(
      'See (<https://pokelx.com/areas>) or <https://discord.gg/H39z7gXnS6>.\n\n> Mail <help@pokelx.com>.\n',
      CONTEXT,
    );

    expect(body).toContain('[https://pokelx.com/areas](https://pokelx.com/areas)');
    expect(body).toContain('[https://discord.gg/H39z7gXnS6](https://discord.gg/H39z7gXnS6)');
    expect(body).toContain('[help@pokelx.com](mailto:help@pokelx.com)');
    expect(body).not.toMatch(/<https?:/);
    expect(parses(body)).toBe(true);
  });

  it('escapes a less-than before a word that is not a tag', () => {
    const { body } = convertPage('Press <enter to continue, then a<b.\n', CONTEXT);

    expect(parses(body)).toBe(true);
  });

  it('leaves an autolink inside code as it was written', () => {
    const { body } = convertPage('Type `<https://example.com>` literally.\n', CONTEXT);

    expect(body).toContain('`<https://example.com>`');
  });

  it('leaves code alone, which is the whole reason it is lifted out first', () => {
    const source = [
      'Prose with {braces}.',
      '',
      '```js',
      'const a = { b: 1 };',
      'if (a < 2) {}',
      '// {% hint style="info" %}',
      '```',
      '',
      'And inline `{% endhint %}` and `a < b`.',
      '',
    ].join('\n');

    const { body } = convertPage(source, CONTEXT);

    expect(body).toContain('const a = { b: 1 };');
    expect(body).toContain('if (a < 2) {}');
    expect(body).toContain('// {% hint style="info" %}');
    expect(body).toContain('`{% endhint %}`');
    expect(body).toContain('`a < b`');
    // ...while the prose outside it is still escaped
    expect(body).toContain('&#123;braces&#125;');
    expect(parses(body)).toBe(true);
  });

  it('removes HTML comments, which MDX rejects', () => {
    const { body } = convertPage('Before.\n\n<!-- a note -->\n\nAfter.\n', CONTEXT);

    expect(body).not.toContain('<!--');
    expect(parses(body)).toBe(true);
  });

  it('does not corrupt a quoted attribute containing spaces', () => {
    const { body } = convertPage('<Accordion title="How do I pay?">Text.</Accordion>\n', CONTEXT);

    expect(body).toContain('title="How do I pay?"');
    expect(body).not.toContain('={true}');
    expect(parses(body)).toBe(true);
  });
});

/* -------------------------------------------------------------------------- */
/*  Links                                                                     */
/* -------------------------------------------------------------------------- */

describe('convertPage: links', () => {
  it('points a link to another page of the same wiki at the local route', () => {
    const { body } = convertPage(
      '[Cash](https://wiki.example.com/wiki/cash.md) and [rel](../faq.md)\n',
      { ...CONTEXT, origin: 'https://wiki.example.com' },
    );

    expect(body).toContain('(/docs/wiki/cash)');
    expect(body).toContain('(/docs/faq)');
  });

  it('drops the wiki’s locale directory, which is a filename suffix here', () => {
    const { body } = convertPage('[EN](https://wiki.example.com/en/wiki/cash.md)\n', CONTEXT);

    expect(body).toContain('(/docs/wiki/cash)');
  });

  it('writes the local route under the destination folder', () => {
    const { body } = convertPage('[Cash](https://wiki.example.com/wiki/cash.md)\n', {
      ...CONTEXT,
      dir: 'dropmc',
    });

    expect(body).toContain('(/docs/dropmc/wiki/cash)');
  });

  it('keeps an anchor', () => {
    const { body } = convertPage('[A](https://wiki.example.com/wiki/cash.md#taxas)\n', CONTEXT);

    expect(body).toContain('(/docs/wiki/cash#taxas)');
  });

  it('leaves an off-site link where it is', () => {
    const { body } = convertPage('[Discord](https://discord.gg/abc)\n', CONTEXT);

    expect(body).toContain('(https://discord.gg/abc)');
  });

  it('makes an image absolute, because the file is not being copied', () => {
    const { body } = convertPage('![A](/images/a.png)\n', CONTEXT);

    expect(body).toContain('(https://wiki.example.com/images/a.png)');
  });

  it('drops index from a local route, so the folder URL is the folder URL', () => {
    const { body } = convertPage('[Home](https://wiki.example.com/wiki/index.md)\n', CONTEXT);

    expect(body).toContain('(/docs/wiki)');
  });
});

/* -------------------------------------------------------------------------- */
/*  The finished file                                                         */
/* -------------------------------------------------------------------------- */

describe('composePage', () => {
  const stringifyYaml = (value: unknown) =>
    Object.entries(value as Record<string, string>)
      .map(([key, text]) => `${key}: ${text}`)
      .join('\n');

  it('writes frontmatter the parser reads back', () => {
    const mdx = composePage({
      title: 'Cash',
      description: 'The server currency.',
      body: 'Text.\n',
      stringifyYaml,
    });

    expect(mdx.startsWith('---\n')).toBe(true);
    expect(mdx).toContain('title: Cash');
    expect(mdx).toContain('description: The server currency.');
    expect(parseMdast(mdx).children[0].type).toBe('yaml');
  });

  it('omits a description it does not have', () => {
    const mdx = composePage({ title: 'Cash', description: '', body: 'Text.\n', stringifyYaml });

    expect(mdx).not.toContain('description:');
  });
});

/* -------------------------------------------------------------------------- */
/*  A whole page                                                              */
/* -------------------------------------------------------------------------- */

describe('convertPage: a realistic GitBook page', () => {
  // The shape of the pages this was written against: a platform preamble, a
  // decorated heading, hints, an HTML table, a command template with braces,
  // and links back into the wiki.
  const PAGE = [
    '> ## Documentation Index',
    '> Fetch the complete documentation index at: https://wiki.example.com/llms.txt',
    '',
    '# <mark style="color:$info">**Essencial**</mark>',
    '',
    'Comece em [discord](https://wiki.example.com/wiki/discord.md).',
    '',
    '## <mark style="color:green">Comandos</mark>',
    '',
    'Use `/dar {jogador} {quantia}` para pagar alguém.',
    '',
    '{% hint style="success" %}',
    'Funciona em qualquer canal.',
    '{% endhint %}',
    '',
    '<table><thead><tr><th width="120">Comando</th><th>O que faz</th></tr></thead>',
    '<tbody><tr><td>/perfil</td><td>Abre o perfil<br>do jogador</td></tr></tbody></table>',
    '',
    '| Item | Preço |',
    '| ---- | ----- |',
    '| Poção | 10 |',
    '',
    '{% hint style="warning" %}',
    'Cuidado: 1 < 2 sempre.',
    '{% endhint %}',
    '',
    '',
    '',
    'This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.',
    '',
  ].join('\n');

  const { title, body } = convertPage(PAGE, CONTEXT);

  it('reads the title out of the decorated heading', () => {
    expect(title).toBe('Essencial');
  });

  it('parses as MDX, which is the only result that matters', () => {
    expect(parses(composePage({ title, description: '', body, stringifyYaml: (v) => `title: x` }))).toBe(
      true,
    );
  });

  it('keeps the content and leaves none of the platform behind', () => {
    expect(body).toContain('Funciona em qualquer canal.');
    expect(body).toContain('| Poção | 10 |');
    expect(body).toContain('(/docs/wiki/discord)');
    expect(body).toContain('`/dar {jogador} {quantia}`');

    expect(body).not.toContain('llms.txt');
    expect(body).not.toContain('Documentation Index');
    expect(body).not.toContain('Mintlify');
    expect(body).not.toMatch(/\{%/);
    // a coloured `<mark>` keeps its colour; no other style survives
    expect(body).toContain('<mark style="color: green">Comandos</mark>');
    expect(body.replace(/<mark style="[^"]*">/g, '<mark>')).not.toContain('style=');
  });
});
