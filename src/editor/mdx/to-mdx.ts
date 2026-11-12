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
  const rows = node.content ?? [];
  const align = Array.isArray(node.attrs?.align)
    ? (node.attrs.align as (string | null)[]).map(normaliseAlign)
    : null;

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
const MARK_NESTING = ['link', 'bold', 'italic', 'strike', 'underline', 'textColor'] as const;

function wrappersOf(node: TiptapNode): TiptapMark[] {
  const marks = node.marks ?? [];
  return MARK_NESTING.flatMap((type) => marks.filter((mark) => mark.type === type));
}

function inlineToMdast(nodes: TiptapNode[], depth = 0): PhrasingContent[] {
  const out: PhrasingContent[] = [];
  let index = 0;

  while (index < nodes.length) {
    const node = nodes[index];
    const wrappers = wrappersOf(node);
    const mark = wrappers[depth];

    if (!mark) {
      out.push(...leafToMdast(node));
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

    out.push(wrapMark(mark, inlineToMdast(nodes.slice(index, end), depth + 1)));
    index = end;
  }

  return out;
}

function sameMark(a: TiptapMark, b: TiptapMark): boolean {
  if (a.type !== b.type) return false;
  // two colours side by side are two runs, not one
  if (a.type === 'underline' || a.type === 'textColor') {
    return safeColor(a.attrs?.color) === safeColor(b.attrs?.color);
  }
  if (a.type !== 'link') return true;
  return a.attrs?.href === b.attrs?.href && (a.attrs?.title ?? null) === (b.attrs?.title ?? null);
}

function wrapMark(mark: TiptapMark, children: PhrasingContent[]): PhrasingContent {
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

function leafToMdast(node: TiptapNode): PhrasingContent[] {
  switch (node.type) {
    case 'text': {
      const text = node.text ?? '';
      if (!text) return [];
      const isCode = (node.marks ?? []).some((mark) => mark.type === 'code');
      return [isCode ? { type: 'inlineCode', value: text } : { type: 'text', value: text }];
    }

    case 'hardBreak':
      return [{ type: 'break' }];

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
