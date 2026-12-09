import { describe, expect, it } from 'vitest';
import { mdxToDocument } from './from-mdx';
import { parseLiteral, printLiteral } from './literal';
import { documentToMdx } from './to-mdx';

/** Parse MDX, convert back, and compare with the input. */
function roundTrip(source: string): string {
  const { frontmatter, doc } = mdxToDocument(source);
  return documentToMdx(doc, frontmatter);
}

function expectStable(source: string) {
  const once = roundTrip(source);
  const twice = roundTrip(once);
  // The second pass must be a fixed point: the editor has to be idempotent,
  // otherwise merely opening and saving a file would keep churning the diff.
  expect(twice).toBe(once);
  return once;
}

describe('markdown primitives', () => {
  it('keeps headings, emphasis, code and links intact', () => {
    const source = [
      '# Title',
      '',
      'Some _italic_, some **bold**, some `code` and a [link](/docs).',
      '',
      '## Second',
      '',
      '> A quote',
      '',
      '---',
      '',
      '![alt text](/img.png)',
      '',
    ].join('\n');

    expect(expectStable(source)).toBe(source);
  });

  it('keeps bullet, ordered and task lists intact', () => {
    const source = [
      '- one',
      '- two',
      '',
      '1. first',
      '2. second',
      '',
      '- [ ] todo',
      '- [x] done',
      '',
    ].join('\n');

    expect(expectStable(source)).toBe(source);
  });

  it('keeps nested lists intact', () => {
    const source = ['- outer', '  - inner', '  - inner two', '- outer two', ''].join('\n');

    expect(expectStable(source)).toBe(source);
  });

  it('keeps a code fence with language and title', () => {
    const source = ['```ts title="app.ts"', 'const a = 1;', '```', ''].join('\n');

    expect(expectStable(source)).toBe(source);
  });

  it('preserves extra code fence meta alongside the title', () => {
    const source = ['```ts title="app.ts" twoslash', 'const a = 1;', '```', ''].join('\n');

    const result = expectStable(source);
    expect(result).toContain('title="app.ts"');
    expect(result).toContain('twoslash');
  });

  it('keeps a GFM table with alignment', () => {
    const source = ['| a | b |', '| - | -: |', '| 1 | 2 |', ''].join('\n');

    const result = expectStable(source);
    expect(result).toContain('-:');
    expect(result).toContain('| 1 |');
  });
});

describe('frontmatter', () => {
  it('round-trips title and description', () => {
    const source = [
      '---',
      'title: Hello',
      'description: A page',
      '---',
      '',
      'Body.',
      '',
    ].join('\n');

    expect(expectStable(source)).toBe(source);
  });

  it('preserves unknown frontmatter keys', () => {
    const source = ['---', 'title: Hello', 'full: true', 'weight: 3', '---', '', 'Body.', ''].join(
      '\n',
    );

    const result = expectStable(source);
    expect(result).toContain('full: true');
    expect(result).toContain('weight: 3');
  });
});

describe('fumadocs components', () => {
  it('round-trips a callout', () => {
    const source = [
      '<Callout type="warn" title="Careful">',
      '  Body **here**.',
      '</Callout>',
      '',
    ].join('\n');

    expect(expectStable(source)).toBe(source);
  });

  it('drops a callout type that matches the default', () => {
    const { frontmatter, doc } = mdxToDocument('<Callout type="info">\n  Hi.\n</Callout>\n');
    expect(documentToMdx(doc, frontmatter)).toBe('<Callout>\n  Hi.\n</Callout>\n');
  });

  it('round-trips cards', () => {
    const source = [
      '<Cards>',
      '  <Card title="A" href="/a" />',
      '  <Card title="B" href="/b" />',
      '</Cards>',
      '',
    ].join('\n');

    expect(expectStable(source)).toBe(source);
  });

  it('normalises inline tabs into block form', () => {
    const source = [
      "<Tabs items={['npm', 'pnpm']}>",
      '  <Tab value="npm">one</Tab>',
      '  <Tab value="pnpm">two</Tab>',
      '</Tabs>',
      '',
    ].join('\n');

    const result = expectStable(source);
    expect(result).toContain("items={['npm', 'pnpm']}");
    expect(result).toContain('<Tab value="npm">');
    expect(result).toContain('one');
    expect(result).toContain('two');
  });

  it('round-trips steps', () => {
    const source = [
      '<Steps>',
      '  <Step>',
      '    First thing.',
      '  </Step>',
      '',
      '  <Step>',
      '    Second thing.',
      '  </Step>',
      '</Steps>',
      '',
    ].join('\n');

    const result = expectStable(source);
    expect(result).toContain('First thing.');
    expect(result).toContain('Second thing.');
    expect((result.match(/<Step>/g) ?? []).length).toBe(2);
  });

  it('round-trips accordions', () => {
    const source = [
      '<Accordions type="single">',
      '  <Accordion title="Question">',
      '    Answer.',
      '  </Accordion>',
      '</Accordions>',
      '',
    ].join('\n');

    const result = expectStable(source);
    expect(result).toContain('<Accordions type="single">');
    expect(result).toContain('<Accordion title="Question">');
  });

  it('round-trips a file tree', () => {
    const source = [
      '<Files>',
      '  <Folder name="app" defaultOpen>',
      '    <File name="page.tsx" />',
      '  </Folder>',
      '',
      '  <File name="package.json" />',
      '</Files>',
      '',
    ].join('\n');

    const result = expectStable(source);
    expect(result).toContain('<Folder name="app" defaultOpen>');
    expect(result).toContain('<File name="page.tsx" />');
    expect(result).toContain('<File name="package.json" />');
  });

  it('round-trips a TypeTable object literal', () => {
    const source = [
      '<TypeTable',
      '  type={{',
      "    name: { type: 'string', required: true },",
      '  }}',
      '/>',
      '',
    ].join('\n');

    const result = expectStable(source);
    expect(result).toContain("name: { type: 'string', required: true }");
  });
});

describe('lossless fallbacks', () => {
  it('preserves import statements', () => {
    const source = ["import { X } from './x';", '', 'Body.', ''].join('\n');

    expect(expectStable(source)).toBe(source);
  });

  it('preserves an unknown component verbatim', () => {
    const source = ['<MyWidget foo="bar" count={3}>', '  Inside.', '</MyWidget>', ''].join('\n');

    const result = expectStable(source);
    expect(result).toContain('<MyWidget foo="bar" count={3}>');
    expect(result).toContain('Inside.');
  });

  it('preserves a known component that carries an unsupported prop', () => {
    const source = ['<Callout type="info" data-x="1">', '  Hi.', '</Callout>', ''].join('\n');

    const result = expectStable(source);
    expect(result).toContain('data-x="1"');
  });

  it('preserves a known component with an attribute spread', () => {
    const source = ['<Card title="A" {...rest} />', ''].join('\n');

    expect(expectStable(source)).toContain('{...rest}');
  });

  it('preserves an expression attribute that is not a plain literal', () => {
    const source = ['<Cards>', '  <Card title="A" icon={<Hat />} />', '</Cards>', ''].join('\n');

    expect(expectStable(source)).toContain('icon={<Hat />}');
  });

  it('preserves JSX comments', () => {
    const source = ['{/* a note */}', '', 'Body.', ''].join('\n');

    expect(expectStable(source)).toContain('{/* a note */}');
  });

  it('preserves inline JSX inside a paragraph', () => {
    const source = ['Text with <Badge>new</Badge> inside.', ''].join('\n');

    expect(expectStable(source)).toBe(source);
  });
});

describe('mark nesting', () => {
  it('merges adjacent text that shares a mark', () => {
    const source = ['**bold and _still bold_**', ''].join('\n');

    // one strong run, not two adjacent ones
    expect(expectStable(source)).toBe(source);
  });

  it('keeps a link that wraps formatted text', () => {
    const source = ['See [the _docs_](/docs) now.', ''].join('\n');

    expect(expectStable(source)).toBe(source);
  });

  it('keeps inline code inside bold', () => {
    const source = ['Run **`pnpm dev`** now.', ''].join('\n');

    expect(expectStable(source)).toBe(source);
  });
});

/**
 * A link whose text is its own URL is the one place where valid Markdown is
 * invalid MDX: the short `<https://example.com>` form is a JSX tag as far as
 * an MDX parser is concerned. Tiptap's `autolink` writes exactly that node as
 * soon as a URL is typed, so these guard the serialiser against saving a page
 * that neither the editor nor the site can read back.
 */
describe('bare URLs', () => {
  it('keeps a URL written as a resource link', () => {
    const source = ['See [https://example.com](https://example.com) now.', ''].join('\n');

    expect(expectStable(source)).toBe(source);
  });

  it('serialises a typed-out URL in a form MDX can parse', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'https://example.com',
              marks: [{ type: 'link', attrs: { href: 'https://example.com' } }],
            },
          ],
        },
      ],
    };

    const mdx = documentToMdx(doc, {});

    expect(mdx).toBe('[https://example.com](https://example.com)\n');
    expect(() => mdxToDocument(mdx)).not.toThrow();
  });

  it('serialises a typed-out email address in a form MDX can parse', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'hi@example.com',
              marks: [{ type: 'link', attrs: { href: 'mailto:hi@example.com' } }],
            },
          ],
        },
      ],
    };

    const mdx = documentToMdx(doc, {});

    expect(mdx).toBe('[hi@example.com](mailto:hi@example.com)\n');
    expect(() => mdxToDocument(mdx)).not.toThrow();
  });
});

describe('literal parser', () => {
  it('parses arrays and objects', () => {
    expect(parseLiteral("['a', 'b']")).toEqual(['a', 'b']);
    expect(parseLiteral('{ a: 1, b: true }')).toEqual({ a: 1, b: true });
    expect(parseLiteral('{ a: { b: [1, 2] } }')).toEqual({ a: { b: [1, 2] } });
  });

  it('tolerates trailing commas and comments', () => {
    expect(parseLiteral("['a', 'b',]")).toEqual(['a', 'b']);
    expect(parseLiteral('{ a: 1, /* x */ b: 2 }')).toEqual({ a: 1, b: 2 });
  });

  it('refuses anything that is not a literal', () => {
    expect(parseLiteral('<Hat />')).toBeUndefined();
    expect(parseLiteral('someVar')).toBeUndefined();
    expect(parseLiteral('fn()')).toBeUndefined();
    expect(parseLiteral('`a${b}c`')).toBeUndefined();
  });

  it('prints values back as JS literals', () => {
    expect(printLiteral(['a', 'b'])).toBe("['a', 'b']");
    expect(printLiteral({ a: 1 })).toBe('{ a: 1 }');
    expect(printLiteral("it's")).toBe('"it\'s"');
  });

  it('survives a parse/print cycle', () => {
    const value = { name: { type: 'string', required: true, default: "'x'" } };
    expect(parseLiteral(printLiteral(value))).toEqual(value);
  });
});

describe('document shape', () => {
  it('always produces a non-empty doc', () => {
    const { doc } = mdxToDocument('');
    expect(doc.content?.length).toBeGreaterThan(0);
  });

  it('handles CRLF input', () => {
    const { doc } = mdxToDocument('# Title\r\n\r\nBody.\r\n');
    expect(documentToMdx(doc, {})).toBe('# Title\n\nBody.\n');
  });
});

describe('colour and alignment', () => {
  it('keeps coloured text and a coloured underline', () => {
    const source = [
      'Some <Color value="#ef4444">red</Color> and <Underline color="#3b82f6">blue-lined</Underline> words.',
      '',
    ].join('\n');

    expect(expectStable(source)).toBe(source);

    const { doc } = mdxToDocument(source);
    const marks = (doc.content?.[0].content ?? []).flatMap((node) => node.marks ?? []);
    expect(marks).toEqual([
      { type: 'textColor', attrs: { color: '#ef4444' } },
      { type: 'underline', attrs: { color: '#3b82f6' } },
    ]);
  });

  it('keeps a plain underline as <u>', () => {
    const source = 'An <u>underlined</u> word.\n';
    expect(expectStable(source)).toBe(source);
  });

  it('combines a colour with bold inside it', () => {
    const source = 'A <Color value="#22c55e">green and **bold**</Color> run.\n';
    const once = expectStable(source);

    const { doc } = mdxToDocument(once);
    const bold = (doc.content?.[0].content ?? []).find((node) => node.text === 'bold');
    expect(bold?.marks?.map((mark) => mark.type).sort()).toEqual(['bold', 'textColor']);
  });

  it('reads an aligned block onto its paragraphs and writes it back', () => {
    const source = ['<Align to="center">', '  Centred words.', '</Align>', ''].join('\n');

    const { doc } = mdxToDocument(source);
    expect(doc.content).toEqual([
      {
        type: 'paragraph',
        attrs: { textAlign: 'center' },
        content: [{ type: 'text', text: 'Centred words.' }],
      },
    ]);
    expect(expectStable(source)).toBe(source);
  });

  it('puts neighbours aligned alike in one wrapper, and never writes left', () => {
    const paragraph = (text: string, textAlign?: string) => ({
      type: 'paragraph',
      attrs: textAlign ? { textAlign } : undefined,
      content: [{ type: 'text', text }],
    });

    const mdx = documentToMdx({
      type: 'doc',
      content: [
        paragraph('one', 'right'),
        { type: 'heading', attrs: { level: 2, textAlign: 'right' }, content: [{ type: 'text', text: 'two' }] },
        paragraph('three', 'justify'),
        paragraph('four', 'left'),
      ],
    });

    expect(mdx.match(/<Align /g)).toHaveLength(2);
    expect(mdx).toContain('<Align to="right">');
    expect(mdx).toContain('<Align to="justify">');
    expect(mdx).not.toContain('to="left"');
    expectStable(mdx);
  });

  it('leaves an <Align> it cannot write back untouched', () => {
    const source = ['<Align to="center" className="wide">', '  Words.', '</Align>', ''].join('\n');

    const { doc } = mdxToDocument(source);
    expect(doc.content?.[0].type).toBe('mdxBlock');
    expect(expectStable(source)).toBe(source);
  });

  it('does not take a value that is not a colour for one', () => {
    const source = 'A <Color value="red; background: url(x)">word</Color>.\n';

    const { doc } = mdxToDocument(source);
    const types = (doc.content?.[0].content ?? []).map((node) => node.type);
    expect(types).toContain('mdxInline');
    expect(expectStable(source)).toBe(source);
  });
});

describe('HTML tables', () => {
  const table =
    '<table data-full-width="false" data-header-hidden><thead><tr><th width="244" align="center">Command</th><th align="center">Description</th></tr></thead>' +
    '<tbody><tr><td align="center"><code>!track \\[x]</code></td><td align="center">Raid <strong>level</strong> of<br />notifications, <a href="./special-forms.mdx">here</a>.</td></tr>' +
    '<tr><td><p>One</p><p /><p>Two</p></td><td><mark>Marked</mark></td></tr></tbody></table>\n';

  it('becomes an editable table, and is written back as the same HTML', () => {
    const { doc } = mdxToDocument(table);
    const node = doc.content?.[0];

    expect(node?.type).toBe('table');
    expect(node?.attrs?.html).toBe(true);
    expect(node?.content?.[0].content?.[0].attrs?.align).toBe('center');
    expect(expectStable(table)).toBe(table);
  });

  it('writes an alignment changed in the editor where the cell had it', () => {
    const { frontmatter, doc } = mdxToDocument(table);
    const firstCell = doc.content![0].content![0].content![0];
    firstCell.attrs = { ...firstCell.attrs, align: 'right' };

    expect(documentToMdx(doc, frontmatter)).toContain('<th width="244" align="right">Command</th>');
  });

  it('leaves a table with a <tfoot> as it was', () => {
    const source = '<table><tfoot><tr><td>x</td></tr></tfoot></table>\n';
    const { doc } = mdxToDocument(source);

    expect(doc.content?.[0].type).not.toBe('table');
    expect(expectStable(source)).toBe(source);
  });

  it('keeps GFM column alignment, read off the cells', () => {
    const source = '| A | B |\n| :-: | --: |\n| 1 | 2 |\n';
    const { doc } = mdxToDocument(source);

    expect(doc.content?.[0].content?.[1].content?.[1].attrs?.align).toBe('right');
    expect(expectStable(source)).toMatch(/\| :-: \| -+: \|/);
  });
});

describe('highlights', () => {
  it('reads <mark> as a highlight and keeps it outside bold', () => {
    const source = '## <mark>**Essential commands**</mark>\n';
    const { doc } = mdxToDocument(source);
    const marks = doc.content?.[0].content?.[0].marks?.map((mark) => mark.type);

    expect(marks).toEqual(['highlight', 'bold']);
    expect(expectStable(source)).toBe(source);
  });

  it('writes a coloured highlight as <Highlight color>', () => {
    const source = 'Some <Highlight color="#22c55e">green</Highlight> and <mark>yellow</mark> text.\n';
    const { doc } = mdxToDocument(source);
    const green = doc.content?.[0].content?.[1];

    expect(green?.marks).toEqual([{ type: 'highlight', attrs: { color: '#22c55e' } }]);
    expect(expectStable(source)).toBe(source);
  });

  it('keeps a highlight whose colour is not one raw', () => {
    const source = 'A <Highlight color="red;x">bad</Highlight> one.\n';
    const { doc } = mdxToDocument(source);

    expect(doc.content?.[0].content?.[1].type).toBe('mdxInline');
    expect(expectStable(source)).toBe(source);
  });
});

describe("GitBook's coloured <mark>", () => {
  it('reads style="color" as coloured text and style="background-color" as a coloured highlight', () => {
    const source = 'A <mark style="color: red">red</mark> and <mark style="background-color: $success">green</mark> word.\n';
    const { doc } = mdxToDocument(source);
    const [, red, , green] = doc.content?.[0].content ?? [];

    expect(red.marks).toEqual([{ type: 'textColor', attrs: { color: 'red' } }]);
    expect(green.marks).toEqual([{ type: 'highlight', attrs: { color: '#22c55e' } }]);
    expect(expectStable(source)).toBe(
      'A <Color value="red">red</Color> and <Highlight color="#22c55e">green</Highlight> word.\n',
    );
  });
});

describe('soft line breaks', () => {
  /** The inline nodes of the first paragraph, by type. */
  function inlineTypes(source: string): string[] {
    const { doc } = mdxToDocument(source);
    const paragraph = doc.content?.find((node) => node.type === 'paragraph');
    return (paragraph?.content ?? []).map((node) => node.type);
  }

  it('keeps a paragraph wrapped over two lines as a node of its own', () => {
    // a `\n` left inside the text became a hard break once somebody typed
    // beside it in the browser, and saved with a backslash it never had
    expect(inlineTypes('One line\nand the next.\n')).toEqual(['text', 'softBreak', 'text']);
    expect(roundTrip('One line\nand the next.\n')).toBe('One line\nand the next.\n');
  });

  it('tells it apart from a hard break', () => {
    expect(inlineTypes('One line\\\nand the next.\n')).toEqual(['text', 'hardBreak', 'text']);
    expect(roundTrip('One line\\\nand the next.\n')).toBe('One line\\\nand the next.\n');
  });

  it('stays inside the marks around it', () => {
    const { doc } = mdxToDocument('**bold over\ntwo lines** and [a link\nthat wraps](/docs).\n');
    const paragraph = doc.content?.find((node) => node.type === 'paragraph');
    const breaks = (paragraph?.content ?? []).filter((node) => node.type === 'softBreak');
    expect(breaks.map((node) => node.marks?.[0]?.type)).toEqual(['bold', 'link']);

    expect(expectStable('**bold over\ntwo lines** and [a link\nthat wraps](/docs).\n')).toBe(
      '**bold over\ntwo lines** and [a link\nthat wraps](/docs).\n',
    );
  });

  it('keeps the escaping a line start needs', () => {
    // a line that would start a list, a heading or a quote is escaped, and
    // stays escaped through the round trip
    const source = 'Price is 10\n\\- not a list, and\n\\# not a heading.\n';
    expect(expectStable(source)).toBe(source);
  });
});
