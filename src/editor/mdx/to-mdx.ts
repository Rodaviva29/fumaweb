import type {
  BlockContent,
  DefinitionContent,
  PhrasingContent,
  Root,
  RootContent,
  TableCell,
  TableRow,
} from 'mdast';
import type { MdxJsxFlowElement } from 'mdast-util-mdx';
import { stringify as stringifyYaml } from 'yaml';
import { toMdxAttributes } from './attrs';
import { parseMdast, stringifyMdast } from './processor';
import { specByNode } from './registry';
import type { Frontmatter, TiptapMark, TiptapNode } from './types';
import { isTextAlign, safeColor, type TextAlign } from '@/lib/text-style';

/* -------------------------------------------------------------------------- */
/*  Entry point                                                               */
/* -------------------------------------------------------------------------- */

export function documentToMdx(doc: TiptapNode, frontmatter: Frontmatter = {}): string {
  const children: RootContent[] = [];

  const yaml = buildFrontmatter(frontmatter);
  if (yaml) children.push(yaml);

  children.push(...blocksToMdast(doc.content ?? []));

  const root: Root = { type: 'root', children };
  return stringifyMdast(root);
}

function buildFrontmatter(frontmatter: Frontmatter): RootContent | null {
  const entries = Object.entries(frontmatter).filter(
    ([, value]) => value !== undefined && value !== null && value !== '',
  );
  if (entries.length === 0) return null;

  const value = stringifyYaml(Object.fromEntries(entries), {
    lineWidth: 0,
    defaultStringType: 'PLAIN',
    defaultKeyType: 'PLAIN',
  }).trimEnd();

  return { type: 'yaml', value };
}

/* -------------------------------------------------------------------------- */
/*  Blocks                                                                    */
/* -------------------------------------------------------------------------- */

function blocksToMdast(nodes: TiptapNode[]): RootContent[] {
  const out: RootContent[] = [];
  // the `<Align>` being filled, so neighbours aligned alike share one wrapper
  let run: { align: TextAlign; element: MdxJsxFlowElement } | null = null;

  for (const node of nodes) {
    // Blank paragraphs are editor-only spacing; Markdown has no equivalent.
    if (isEmptyParagraph(node)) continue;

    const align = alignOf(node);
    if (!align) {
      run = null;
      out.push(...blockToMdast(node));
      continue;
    }

    if (!run || run.align !== align) {
      const element: MdxJsxFlowElement = {
        type: 'mdxJsxFlowElement',
        name: 'Align',
        attributes: [{ type: 'mdxJsxAttribute', name: 'to', value: align }],
        children: [],
      };
      run = { align, element };
      out.push(element);
    }

    run.element.children.push(...(blockToMdast(node) as (BlockContent | DefinitionContent)[]));
  }

  return out;
}

/**
 * The alignment a block has to be wrapped for, or `null`.
 *
 * `left` is not written: it is what an unwrapped paragraph already is, and a
 * wrapper saying so would be noise in every file.
 */
function alignOf(node: TiptapNode): TextAlign | null {
  if (node.type !== 'paragraph' && node.type !== 'heading') return null;

  const align = node.attrs?.textAlign;
  return isTextAlign(align) && align !== 'left' ? align : null;
}

function blockToMdast(node: TiptapNode): RootContent[] {
  switch (node.type) {
    case 'paragraph':
      return [{ type: 'paragraph', children: inlineToMdast(node.content ?? []) }];

    case 'heading':
      return [
        {
          type: 'heading',
          depth: clampHeading(node.attrs?.level),
          children: inlineToMdast(node.content ?? []),
        },
      ];

    case 'blockquote':
      return [
        {
          type: 'blockquote',
          children: blocksToMdast(node.content ?? []) as (BlockContent | DefinitionContent)[],
        },
      ];

    case 'horizontalRule':
      return [{ type: 'thematicBreak' }];

    case 'codeBlock':
      return [codeToMdast(node)];

    case 'bulletList':
      return [
        {
          type: 'list',
          ordered: false,
          spread: false,
          children: (node.content ?? []).map(listItemToMdast),
        },
      ];

    case 'orderedList':
      return [
        {
          type: 'list',
          ordered: true,
          start: toNumber(node.attrs?.start) ?? 1,
          spread: false,
          children: (node.content ?? []).map(listItemToMdast),
        },
      ];

    case 'taskList':
      return [
        {
          type: 'list',
          ordered: false,
          spread: false,
          children: (node.content ?? []).map((item) => ({
            type: 'listItem' as const,
            spread: false,
            checked: item.attrs?.checked === true,
            children: blocksToMdast(item.content ?? []) as (BlockContent | DefinitionContent)[],
          })),
        },
      ];

    case 'table':
      return [tableToMdast(node)];

    case 'image':
      // A bare image at block level still has to live inside a paragraph.
      return [{ type: 'paragraph', children: inlineToMdast([node]) }];

    case 'mdxBlock':
      return rawToMdast(String(node.attrs?.value ?? ''));

    default: {
      const jsx = registeredNodeToMdast(node);
      if (jsx) return [jsx];
      // Unknown node type: keep whatever text it holds rather than dropping it.
      const content = inlineToMdast(node.content ?? []);
      return content.length > 0 ? [{ type: 'paragraph', children: content }] : [];
    }
  }
}

function codeToMdast(node: TiptapNode): RootContent {
  const title = asString(node.attrs?.title);
  const extra = asString(node.attrs?.meta);

  const metaParts: string[] = [];
  if (title) metaParts.push(`title="${title.replace(/"/g, '\\"')}"`);
  if (extra) metaParts.push(extra);

  return {
    type: 'code',
    lang: asString(node.attrs?.language) ?? null,
    meta: metaParts.length > 0 ? metaParts.join(' ') : null,
    value: collectText(node.content ?? []),
  };
}

function listItemToMdast(item: TiptapNode) {
  return {
    type: 'listItem' as const,
    spread: false,
    checked: null,
    children: blocksToMdast(item.content ?? []) as (BlockContent | DefinitionContent)[],
  };
}

function tableToMdast(node: TiptapNode): RootContent {
  if (node.attrs?.html === true) return htmlTableToMdast(node);

  const rows = node.content ?? [];
  // A column's alignment is its cells': the toolbar sets it on every cell of
  // the column, and a column added in the editor has to line up with them.
  const columns = (rows[0]?.content ?? []).map((cell) => normaliseAlign(asString(cell.attrs?.align)));
  const align = columns.some(Boolean) ? columns : null;

  return {
    type: 'table',
    align,
    children: rows.map(
      (row): TableRow => ({
        type: 'tableRow',
        children: (row.content ?? []).map(
          (cell): TableCell => ({
            type: 'tableCell',
            // A Markdown cell is phrasing-only; flatten any block structure.
            children: flattenCell(cell.content ?? []),
          }),
        ),
      }),
    ),
  };
}

function flattenCell(blocks: TiptapNode[]): PhrasingContent[] {
  const out: PhrasingContent[] = [];

  blocks.forEach((block, index) => {
    if (index > 0) out.push({ type: 'break' });
    out.push(...inlineToMdast(block.content ?? []));
  });

  return out;
}

function normaliseAlign(value: string | null): 'left' | 'right' | 'center' | null {
  return value === 'left' || value === 'right' || value === 'center' ? value : null;
}

/* -------------------------------------------------------------------------- */
/*  HTML tables                                                               */
/* -------------------------------------------------------------------------- */

interface HtmlAttribute {
  name: string;
  value: string | null;
}

function element(
  name: string,
  attributes: HtmlAttribute[],
  children: PhrasingContent[],
): PhrasingContent {
  return {
    type: 'mdxJsxTextElement',
    name,
    attributes: attributes.map((attribute) => ({
      type: 'mdxJsxAttribute',
      name: attribute.name,
      value: attribute.value,
    })),
    children,
  } as unknown as PhrasingContent;
}

function attributeList(value: unknown): HtmlAttribute[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is HtmlAttribute =>
          typeof item?.name === 'string' && (typeof item.value === 'string' || item.value === null),
      )
    : [];
}

/**
 * The table as the HTML it was read from: on one line, inside a paragraph,
 * which is how GitBook writes it and how it was found.
 */
function htmlTableToMdast(node: TiptapNode): RootContent {
  const rows = node.content ?? [];
  const elements = rows.map((row) =>
    element('tr', attributeList(row.attrs?.htmlAttrs), (row.content ?? []).map(htmlCell)),
  );

  let children = elements;
  if (node.attrs?.sections === true) {
    // the rows the file had in `<thead>`; anything after the first other row
    // -- one added in the editor -- belongs to the body
    const head: PhrasingContent[] = [];
    let index = 0;
    while (index < rows.length && rows[index].attrs?.section === 'head') head.push(elements[index++]);
    const body = elements.slice(index);

    children = [
      ...(head.length > 0 ? [element('thead', [], head)] : []),
      ...(body.length > 0 ? [element('tbody', [], body)] : []),
    ];
  }

  return {
    type: 'paragraph',
    children: [element('table', attributeList(node.attrs?.htmlAttrs), children)],
  };
}

function htmlCell(cell: TiptapNode): PhrasingContent {
  const align = asString(cell.attrs?.align);
  const span = (name: string) => {
    const value = toNumber(cell.attrs?.[name]);
    return value !== null && value > 1 ? String(value) : null;
  };
  // what the editor edits, written where the file had it, or added at the end
  const managed: Record<string, string | null> = {
    align: align && /^(left|right|center|justify)$/.test(align) ? align : null,
    colspan: span('colspan'),
    rowspan: span('rowspan'),
  };

  const attributes: HtmlAttribute[] = [];
  for (const attribute of attributeList(cell.attrs?.htmlAttrs)) {
    if (attribute.name in managed) {
      const value = managed[attribute.name];
      if (value) attributes.push({ name: attribute.name, value });
      delete managed[attribute.name];
      continue;
    }
    attributes.push(attribute);
  }
  for (const [name, value] of Object.entries(managed)) {
    if (value) attributes.push({ name, value });
  }

  const blocks = cell.content ?? [];
  const wrapped = cell.attrs?.wrapped === true || blocks.length > 1;

  // a cell is phrasing in HTML too: one paragraph is the cell's text, several
  // are `<p>` each
  const children = wrapped
    ? blocks.map((block) => element('p', [], inlineToMdast(cellInline(block), 0, true)))
    : inlineToMdast(cellInline(blocks[0]), 0, true);

  return element(cell.type === 'tableHeader' ? 'th' : 'td', attributes, children);
}

/** A block in a cell as the inline content HTML can hold; a list pasted in keeps its text. */
function cellInline(block: TiptapNode | undefined): TiptapNode[] {
  if (!block) return [];
  if (block.type === 'paragraph' || block.type === 'heading') return block.content ?? [];

  const text = collectText(block.content ?? []);
  return text ? [{ type: 'text', text }] : [];
}

/* -------------------------------------------------------------------------- */
/*  Registered Fumadocs components                                            */
/* -------------------------------------------------------------------------- */

function registeredNodeToMdast(node: TiptapNode): MdxJsxFlowElement | null {
  const spec = specByNode(node.type);
  if (!spec) return null;

  return {
    type: 'mdxJsxFlowElement',
    name: spec.jsx,
    attributes: toMdxAttributes(node.attrs, spec),
    children:
      spec.children === 'none'
        ? []
        : (blocksToMdast(node.content ?? []) as (BlockContent | DefinitionContent)[]),
  };
}

/* -------------------------------------------------------------------------- */
/*  Inline content                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Marks are a flat list in ProseMirror but nest in Markdown, so the order we
 * apply them has to be deterministic. Links go outermost, `code` is handled at
 * the leaf because `inlineCode` cannot contain other nodes.
 */
// A highlight sits outside bold and the rest: pages imported from GitBook
// write `<mark>**Title**</mark>`, and the other way round would rewrite them.
const MARK_NESTING = ['link', 'highlight', 'bold', 'italic', 'strike', 'underline', 'textColor'] as const;

function wrappersOf(node: TiptapNode): TiptapMark[] {
  const marks = node.marks ?? [];
  return MARK_NESTING.flatMap((type) => marks.filter((mark) => mark.type === type));
}

/**
 * `html` writes the marks as the HTML tags an HTML table cell is formatted
 * with -- `<strong>`, `<code>`, `<a href>` -- rather than as Markdown.
 */
function inlineToMdast(nodes: TiptapNode[], depth = 0, html = false): PhrasingContent[] {
  const out: PhrasingContent[] = [];
  let index = 0;

  while (index < nodes.length) {
    const node = nodes[index];
    const wrappers = wrappersOf(node);
    const mark = wrappers[depth];

    if (!mark) {
      out.push(...leafToMdast(node, html));
      index++;
      continue;
    }

    // Group the run of siblings that share this exact mark at this depth.
    let end = index + 1;
    while (end < nodes.length) {
      const next = wrappersOf(nodes[end])[depth];
      if (!next || !sameMark(mark, next)) break;
      end++;
    }

    out.push(wrapMark(mark, inlineToMdast(nodes.slice(index, end), depth + 1, html), html));
    index = end;
  }

  return joinText(out);
}

/**
 * Neighbouring text nodes as one, the way the parser handed them over. A
 * soft break comes back as a text node of its own, a newline; serialised
 * apart, the line after it would lose the escaping a line start needs, and a
 * bold run wrapped over two lines would not be the one run it was read as.
 */
function joinText(nodes: PhrasingContent[]): PhrasingContent[] {
  const out: PhrasingContent[] = [];

  for (const node of nodes) {
    const previous = out[out.length - 1];
    if (node.type === 'text' && previous?.type === 'text') {
      out[out.length - 1] = { ...previous, value: previous.value + node.value };
    } else {
      out.push(node);
    }
  }

  return out;
}

function sameMark(a: TiptapMark, b: TiptapMark): boolean {
  if (a.type !== b.type) return false;
  // two colours side by side are two runs, not one
  if (a.type === 'underline' || a.type === 'textColor' || a.type === 'highlight') {
    return safeColor(a.attrs?.color) === safeColor(b.attrs?.color);
  }
  if (a.type !== 'link') return true;
  return a.attrs?.href === b.attrs?.href && (a.attrs?.title ?? null) === (b.attrs?.title ?? null);
}

function wrapMark(mark: TiptapMark, children: PhrasingContent[], html = false): PhrasingContent {
  if (html) {
    const tag = { bold: 'strong', italic: 'em', strike: 's' }[mark.type as string];
    if (tag) return element(tag, [], children);

    if (mark.type === 'link') {
      const title = asString(mark.attrs?.title);
      return element(
        'a',
        [
          { name: 'href', value: asString(mark.attrs?.href) ?? '' },
          ...(title ? [{ name: 'title', value: title }] : []),
        ],
        children,
      );
    }
  }

  switch (mark.type) {
    case 'bold':
      return { type: 'strong', children };
    case 'italic':
      return { type: 'emphasis', children };
    case 'strike':
      return { type: 'delete', children };
    case 'link':
      return {
        type: 'link',
        url: asString(mark.attrs?.href) ?? '',
        title: asString(mark.attrs?.title) ?? null,
        children,
      };
    case 'highlight': {
      // plain stays `<mark>`; a colour is the `Highlight` component
      const color = safeColor(mark.attrs?.color);
      return color
        ? element('Highlight', [{ name: 'color', value: color }], children)
        : element('mark', [], children);
    }
    case 'underline': {
      // plain stays `<u>`, which every Markdown renderer already knows
      const color = safeColor(mark.attrs?.color);
      return {
        type: 'mdxJsxTextElement',
        name: color ? 'Underline' : 'u',
        attributes: color ? [{ type: 'mdxJsxAttribute', name: 'color', value: color }] : [],
        children,
      } as unknown as PhrasingContent;
    }
    case 'textColor': {
      const color = safeColor(mark.attrs?.color);
      // a colour that is not one is dropped, and the words are kept
      if (!color) return { type: 'mdxJsxTextElement', name: null, attributes: [], children } as unknown as PhrasingContent;
      return {
        type: 'mdxJsxTextElement',
        name: 'Color',
        attributes: [{ type: 'mdxJsxAttribute', name: 'value', value: color }],
        children,
      } as unknown as PhrasingContent;
    }
    default:
      return { type: 'emphasis', children };
  }
}

function leafToMdast(node: TiptapNode, html = false): PhrasingContent[] {
  switch (node.type) {
    case 'text': {
      const text = node.text ?? '';
      if (!text) return [];
      const isCode = (node.marks ?? []).some((mark) => mark.type === 'code');
      if (isCode && html) return [element('code', [], [{ type: 'text', value: text }])];
      return [isCode ? { type: 'inlineCode', value: text } : { type: 'text', value: text }];
    }

    case 'hardBreak':
      // a Markdown break is a trailing backslash, which inside HTML is text
      return html ? [element('br', [], [])] : [{ type: 'break' }];

    case 'softBreak':
      // the newline it was read from, joined into the text around it
      return [{ type: 'text', value: '\n' }];

    case 'image':
      return [
        {
          type: 'image',
          url: asString(node.attrs?.src) ?? '',
          alt: asString(node.attrs?.alt) ?? null,
          title: asString(node.attrs?.title) ?? null,
        },
      ];

    case 'mdxInline':
      return rawToPhrasing(String(node.attrs?.value ?? ''));

    default:
      return [];
  }
}

/* -------------------------------------------------------------------------- */
/*  Raw MDX passthrough                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Raw nodes store their original source text. Re-parsing it on the way out
 * means the author can edit raw MDX freely and still get valid output; if it
 * no longer parses we emit it verbatim so nothing is lost.
 */
function rawToMdast(source: string): RootContent[] {
  const trimmed = source.trim();
  if (!trimmed) return [];

  try {
    const tree = parseMdast(trimmed);
    if (tree.children.length > 0) return tree.children;
  } catch {
    /* fall through to verbatim output */
  }

  return [{ type: 'html', value: trimmed }];
}

function rawToPhrasing(source: string): PhrasingContent[] {
  const trimmed = source.trim();
  if (!trimmed) return [];

  try {
    const tree = parseMdast(trimmed);
    const first = tree.children[0];
    if (first?.type === 'paragraph') return first.children;
  } catch {
    /* fall through to verbatim output */
  }

  return [{ type: 'html', value: trimmed }];
}

/* -------------------------------------------------------------------------- */
/*  Small helpers                                                             */
/* -------------------------------------------------------------------------- */

function isEmptyParagraph(node: TiptapNode): boolean {
  if (node.type !== 'paragraph') return false;
  if (!node.content || node.content.length === 0) return true;
  return node.content.every((child) => child.type === 'text' && !child.text?.trim());
}

function collectText(nodes: TiptapNode[]): string {
  return nodes.map((node) => node.text ?? collectText(node.content ?? [])).join('');
}

function clampHeading(value: unknown): 1 | 2 | 3 | 4 | 5 | 6 {
  const level = toNumber(value) ?? 1;
  return Math.min(6, Math.max(1, Math.round(level))) as 1 | 2 | 3 | 4 | 5 | 6;
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function asString(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return null;
}
