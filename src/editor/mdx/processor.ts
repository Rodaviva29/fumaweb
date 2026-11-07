import { frontmatterToMarkdown } from 'mdast-util-frontmatter';
import { gfmToMarkdown } from 'mdast-util-gfm';
import { mdxToMarkdown } from 'mdast-util-mdx';
import { toMarkdown, type Options as ToMarkdownOptions } from 'mdast-util-to-markdown';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkMdx from 'remark-mdx';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import type { Nodes, Root, RootContent } from 'mdast';

/** The parser used for both whole documents and raw-MDX fragments. */
const parser = unified()
  .use(remarkParse)
  .use(remarkFrontmatter, ['yaml'])
  .use(remarkGfm)
  .use(remarkMdx);

export function parseMdast(source: string): Root {
  return parser.parse(source) as Root;
}

/**
 * Serialiser options chosen to match the house style of Fumadocs' own docs,
 * so saving a file the editor never touched produces a near-identical diff.
 */
const TO_MARKDOWN_OPTIONS: ToMarkdownOptions = {
  extensions: [frontmatterToMarkdown(['yaml']), gfmToMarkdown(), mdxToMarkdown()],
  bullet: '-',
  bulletOrdered: '.',
  emphasis: '_',
  strong: '*',
  fence: '`',
  fences: true,
  rule: '-',
  listItemIndent: 'one',
  tightDefinitions: true,
  // Not a style choice: with the default, a link whose text is its own URL is
  // shortened to the autolink `<https://example.com>` -- which Markdown reads
  // as a link and MDX reads as the start of a JSX tag, failing the file with
  // "Unexpected character `/` ... before local name". Tiptap's `autolink`
  // produces exactly that node as soon as a URL is typed, so without this the
  // editor saves pages neither it nor the site can parse back.
  resourceLink: true,
  quote: '"',
};

const VOID_JSX_LINE = /^(\s*)<[A-Z][\w.]*(?:\s[^>]*?)?\/>\s*$/;
const FENCE_LINE = /^\s*(?:```|~~~)/;

/**
 * `mdast-util-mdx-jsx` serialises JSX children through its own private
 * container that hard-codes a blank line between siblings and never consults
 * the `join` option, so `<Cards>` full of `<Card />` comes back out double
 * spaced. Collapsing it afterwards keeps diffs clean for the two components
 * where it matters most in practice: `<Cards>` and `<Files>`.
 *
 * Only a blank line sitting between two self-closing tags at the same
 * indentation is removed, and never inside a fenced code block.
 */
function collapseVoidJsxSiblings(markdown: string): string {
  const lines = markdown.split('\n');
  const out: string[] = [];
  let inFence = false;

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];

    if (FENCE_LINE.test(line)) {
      inFence = !inFence;
      out.push(line);
      continue;
    }

    if (!inFence && line === '') {
      const previous = VOID_JSX_LINE.exec(lines[index - 1] ?? '');
      const next = VOID_JSX_LINE.exec(lines[index + 1] ?? '');
      if (previous && next && previous[1] === next[1]) continue;
    }

    out.push(line);
  }

  return out.join('\n');
}

export function stringifyMdast(tree: Nodes): string {
  return collapseVoidJsxSiblings(toMarkdown(tree, TO_MARKDOWN_OPTIONS));
}

/** Serialise a single node without the surrounding document. */
export function stringifyNode(node: RootContent): string {
  return stringifyMdast({ type: 'root', children: [node] } as Root).trimEnd();
}
