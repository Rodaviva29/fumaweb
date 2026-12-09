import type {
  Code,
  List,
  ListItem,
  PhrasingContent,
  RootContent,
  Table,
  Yaml,
} from 'mdast';
import { parse as parseYaml } from 'yaml';
import { hasUnsupportedAttributes, toNodeAttrs, type JsxElement } from './attrs';
import { parseMdast, stringifyNode } from './processor';
import { CONTAINER_CHILDREN, specByJsx } from './registry';
import type { Frontmatter, ParsedDocument, TiptapMark, TiptapNode } from './types';
import { isTextAlign, parseMarkStyle, safeColor } from '@/lib/text-style';

/* -------------------------------------------------------------------------- */
/*  Entry point                                                               */
/* -------------------------------------------------------------------------- */

export function mdxToDocument(source: string): ParsedDocument {
  const tree = parseMdast(normaliseNewlines(source));

  let frontmatter: Frontmatter = {};
  const body: RootContent[] = [];

  for (const node of tree.children) {
    if (node.type === 'yaml') {
      frontmatter = readFrontmatter(node);
      continue;
    }
    body.push(node);
  }

  const content = convertBlocks(body);

  return {
    frontmatter,
    doc: {
      type: 'doc',
      content: content.length > 0 ? content : [emptyParagraph()],
    },
  };
}

function normaliseNewlines(source: string): string {
  return source.replace(/\r\n?/g, '\n');
}

function readFrontmatter(node: Yaml): Frontmatter {
  if (!node.value.trim()) return {};
  try {
    const parsed = parseYaml(node.value);
    return parsed && typeof parsed === 'object' ? (parsed as Frontmatter) : {};
  } catch {
    // Keep broken YAML visible rather than throwing the whole document away.
    return { __raw: node.value };
  }
}

/* -------------------------------------------------------------------------- */
/*  Blocks                                                                    */
/* -------------------------------------------------------------------------- */

function convertBlocks(nodes: RootContent[]): TiptapNode[] {
  const out: TiptapNode[] = [];

  for (const node of nodes) {
    // A paragraph that only wraps block-level JSX (very common, because
    // `<Tab value="a">x</Tab>` on one line parses as inline JSX) is unwrapped
    // so the component becomes a real block in the editor.
    if (node.type === 'paragraph') {
      // an HTML `<table>` on one line is the same: inline JSX in a paragraph
      const [only, ...rest] = meaningful(node.children);
      if (only && rest.length === 0 && isElement(only, 'table')) {
        const table = convertHtmlTable(only);
        if (table) {
          out.push(table);
          continue;
        }
      }

      const unwrapped = unwrapJsxParagraph(node.children);
      if (unwrapped) {
        out.push(...unwrapped);
        continue;
      }
    }

    out.push(...convertBlock(node));
  }

  return out;
}

function unwrapJsxParagraph(children: PhrasingContent[]): TiptapNode[] | null {
  const elements: JsxElement[] = [];

  for (const child of children) {
    // `<Align>` written on one line is inline JSX too, and is just as much a block
    if (child.type === 'mdxJsxTextElement' && (specByJsx(child.name) || child.name === 'Align')) {
      elements.push(child);
      continue;
    }
    // whitespace between sibling elements is layout, not content
    if (child.type === 'text' && child.value.trim() === '') continue;
    return null;
  }

  if (elements.length === 0) return null;
  return elements.flatMap((element) => convertBlock(element));
}

function convertBlock(node: RootContent): TiptapNode[] {
  switch (node.type) {
    case 'heading':
      return [
        {
          type: 'heading',
          attrs: { level: node.depth },
          content: convertInline(node.children),
        },
      ];

    case 'paragraph': {
      const content = convertInline(node.children);
      return [content.length > 0 ? { type: 'paragraph', content } : emptyParagraph()];
    }

    case 'blockquote':
      return [
        {
          type: 'blockquote',
          content: ensureBlocks(convertBlocks(node.children)),
        },
      ];

    case 'thematicBreak':
      return [{ type: 'horizontalRule' }];

    case 'code':
      return [convertCode(node)];

    case 'list':
      return [convertList(node)];

    case 'table':
      return [convertTable(node)];

    case 'mdxJsxFlowElement':
    case 'mdxJsxTextElement': {
      if (node.name === 'table') {
        const table = convertHtmlTable(node);
        if (table) return [table];
      }

      const aligned = convertAlign(node);
      if (aligned) return aligned;

      const converted = convertJsxElement(node);
      return [converted ?? rawBlock(node)];
    }

    default:
      // mdxjsEsm, mdxFlowExpression, html, definitions, footnotes, ...
      return [rawBlock(node)];
  }
}

function convertCode(node: Code): TiptapNode {
  const { title, rest } = splitCodeMeta(node.meta ?? '');

  return {
    type: 'codeBlock',
    attrs: {
      language: node.lang ?? null,
      title: title ?? null,
      meta: rest || null,
    },
    content: node.value ? [{ type: 'text', text: node.value }] : undefined,
  };
}

/**
 * Fumadocs puts the filename in the code fence meta: ```ts title="app.ts".
 * We lift `title` into its own attribute and keep any other meta verbatim.
 */
export function splitCodeMeta(meta: string): { title?: string; rest: string } {
  const match = /(^|\s)title=(?:"([^"]*)"|'([^']*)'|([^\s]+))/.exec(meta);
  if (!match) return { rest: meta.trim() };

  const title = match[2] ?? match[3] ?? match[4] ?? '';
  const rest = (meta.slice(0, match.index) + ' ' + meta.slice(match.index + match[0].length))
    .replace(/\s+/g, ' ')
    .trim();

  return { title, rest };
}

function convertList(node: List): TiptapNode {
  const isTaskList = node.children.some((item) => item.checked !== null && item.checked !== undefined);

  if (isTaskList) {
    return {
      type: 'taskList',
      content: node.children.map((item) => ({
        type: 'taskItem',
        attrs: { checked: item.checked === true },
        content: ensureBlocks(convertBlocks(item.children)),
      })),
    };
  }

  return {
    type: node.ordered ? 'orderedList' : 'bulletList',
    attrs: node.ordered ? { start: node.start ?? 1 } : undefined,
    content: node.children.map(convertListItem),
  };
}

function convertListItem(item: ListItem): TiptapNode {
  return {
    type: 'listItem',
    content: ensureBlocks(convertBlocks(item.children)),
  };
}

function convertTable(node: Table): TiptapNode {
  const align = node.align ?? [];

  const rows = node.children.map((row, rowIndex) => ({
    type: 'tableRow',
    content: row.children.map((cell, column) => ({
      type: rowIndex === 0 ? 'tableHeader' : 'tableCell',
      // the column's alignment, on every cell of it, so it draws and edits
      // the same way an HTML table's per-cell alignment does
      attrs: { align: align[column] ?? null },
      content: [
        {
          type: 'paragraph',
          content: convertInline(cell.children),
        },
      ],
    })),
  }));

  return {
    type: 'table',
    attrs: { align: align.length > 0 ? align : null },
    content: rows.length > 0 ? rows : [emptyTableRow()],
  };
}

/* -------------------------------------------------------------------------- */
/*  HTML tables                                                               */
/* -------------------------------------------------------------------------- */

/** An attribute as written in the file: a string, or `null` for a bare `data-header-hidden`. */
interface HtmlAttribute {
  name: string;
  value: string | null;
}

type JsxChild = JsxElement['children'][number];

function isElement(node: unknown, name: string): node is JsxElement {
  const candidate = node as { type?: string; name?: string } | null;
  return (
    (candidate?.type === 'mdxJsxTextElement' || candidate?.type === 'mdxJsxFlowElement') &&
    candidate.name === name
  );
}

/** Children without the whitespace between tags, and without MDX's blank paragraphs. */
function meaningful<T extends { type: string }>(children: T[]): T[] {
  return children.filter((child) => {
    if (child.type === 'text') return (child as unknown as { value: string }).value.trim() !== '';
    if (child.type === 'paragraph') {
      return (child as unknown as { children: { type: string; value?: string }[] }).children.some(
        (inner) => inner.type !== 'text' || inner.value?.trim(),
      );
    }
    return true;
  });
}

/** An element's attributes, or `null` when one is an expression this cannot write back. */
function htmlAttributes(element: JsxElement): HtmlAttribute[] | null {
  const out: HtmlAttribute[] = [];

  for (const attribute of element.attributes) {
    if (attribute.type !== 'mdxJsxAttribute') return null;
    if (attribute.value === null || attribute.value === undefined) {
      out.push({ name: attribute.name, value: null });
    } else if (typeof attribute.value === 'string') {
      out.push({ name: attribute.name, value: attribute.value });
    } else {
      return null;
    }
  }

  return out;
}

function attributeValue(attributes: HtmlAttribute[], name: string): string | null {
  return attributes.find((attribute) => attribute.name === name)?.value ?? null;
}

/**
 * An HTML `<table>` -- the kind GitBook exports, with `align` and `width` on
 * its cells and `<code>`, `<strong>`, `<br />` in them -- as an editable
 * table, carrying what it needs to be written back as the same HTML.
 *
 * `null` for anything it could not write back as it found it: a `<tfoot>`,
 * an attribute that is an expression, a cell holding a list. Those tables
 * stay raw MDX, exactly as they were.
 */
function convertHtmlTable(table: JsxElement): TiptapNode | null {
  const tableAttributes = htmlAttributes(table);
  if (!tableAttributes) return null;

  const parts = meaningful(table.children as JsxChild[]);
  const sections =
    parts.length > 0 && parts.every((part) => isElement(part, 'thead') || isElement(part, 'tbody'));
  if (!sections && !parts.every((part) => isElement(part, 'tr'))) return null;

  // a `<thead>` or `<tbody>` with attributes of its own is not something kept
  if (sections && parts.some((part) => (part as JsxElement).attributes.length > 0)) return null;

  const rows: TiptapNode[] = [];
  const groups: { section: 'head' | 'body' | null; rows: JsxChild[] }[] = sections
    ? parts.map((part) => {
        const element = part as JsxElement;
        return {
          section: element.name === 'thead' ? 'head' : 'body',
          rows: meaningful(element.children as JsxChild[]),
        };
      })
    : [{ section: null, rows: parts }];

  for (const group of groups) {
    // an empty `<tbody>` has no row to carry it
    if (group.rows.length === 0) return null;

    for (const part of group.rows) {
      if (!isElement(part, 'tr')) return null;
      const rowAttributes = htmlAttributes(part);
      if (!rowAttributes) return null;

      const cells: TiptapNode[] = [];
      for (const cell of meaningful(part.children as JsxChild[])) {
        const converted = convertHtmlCell(cell);
        if (!converted) return null;
        cells.push(converted);
      }
      if (cells.length === 0) return null;

      rows.push({
        type: 'tableRow',
        attrs: {
          section: group.section,
          htmlAttrs: rowAttributes.length > 0 ? rowAttributes : null,
        },
        content: cells,
      });
    }
  }

  if (rows.length === 0) return null;

  return {
    type: 'table',
    attrs: {
      html: true,
      htmlAttrs: tableAttributes.length > 0 ? tableAttributes : null,
      sections,
    },
    content: rows,
  };
}

function convertHtmlCell(cell: JsxChild): TiptapNode | null {
  const header = isElement(cell, 'th');
  if (!header && !isElement(cell, 'td')) return null;

  const attributes = htmlAttributes(cell);
  if (!attributes) return null;

  const content = convertHtmlCellContent(cell.children);
  if (!content) return null;

  const span = (name: string) => {
    const value = Number(attributeValue(attributes, name));
    return Number.isInteger(value) && value > 1 ? value : 1;
  };

  return {
    type: header ? 'tableHeader' : 'tableCell',
    attrs: {
      colspan: span('colspan'),
      rowspan: span('rowspan'),
      align: attributeValue(attributes, 'align'),
      htmlAttrs: attributes.length > 0 ? attributes : null,
      wrapped: content.wrapped,
    },
    content: content.blocks,
  };
}

/**
 * What a cell holds: phrasing (`<td>a <strong>b</strong></td>`, one
 * paragraph), or `<p>` elements (`<td><p>a</p><p>b</p></td>`, one paragraph
 * each, with `wrapped` remembering that the file wrote them out).
 */
function convertHtmlCellContent(
  children: JsxChild[],
): { blocks: TiptapNode[]; wrapped: boolean } | null {
  const items = meaningful(children);
  if (items.length === 0) return { blocks: [emptyParagraph()], wrapped: false };

  if (items.every((item) => isElement(item, 'p'))) {
    const blocks: TiptapNode[] = [];
    for (const item of items as JsxElement[]) {
      if (item.attributes.length > 0) return null;
      const content = convertInline(item.children as PhrasingContent[], [], true);
      blocks.push(content.length > 0 ? { type: 'paragraph', content } : emptyParagraph());
    }
    return { blocks, wrapped: true };
  }

  // a table written over several lines holds Markdown paragraphs instead
  if (items.every((item) => item.type === 'paragraph')) {
    return {
      blocks: (items as unknown as { children: PhrasingContent[] }[]).map((item) => {
        const content = convertInline(item.children, [], true);
        return content.length > 0 ? { type: 'paragraph', content } : emptyParagraph();
      }),
      wrapped: false,
    };
  }

  if (items.some((item) => !PHRASING.has(item.type))) return null;

  const content = convertInline(children as PhrasingContent[], [], true);
  return { blocks: [content.length > 0 ? { type: 'paragraph', content } : emptyParagraph()], wrapped: false };
}

const PHRASING = new Set([
  'text',
  'mdxJsxTextElement',
  'strong',
  'emphasis',
  'delete',
  'inlineCode',
  'link',
  'image',
  'break',
]);

/** HTML tags in a table cell that are plain marks in the editor. */
const HTML_MARKS: Record<string, TiptapMark['type']> = {
  strong: 'bold',
  b: 'bold',
  em: 'italic',
  i: 'italic',
  s: 'strike',
  del: 'strike',
  u: 'underline',
};

/* -------------------------------------------------------------------------- */
/*  Alignment                                                                 */
/* -------------------------------------------------------------------------- */

/** The value of an element's only attribute, when it is `name="string"`. */
function soleAttribute(element: JsxElement, name: string): string | null {
  if (element.attributes.length !== 1) return null;

  const [attribute] = element.attributes;
  if (attribute.type !== 'mdxJsxAttribute' || attribute.name !== name) return null;

  return typeof attribute.value === 'string' ? attribute.value : null;
}

/**
 * `<Align to="center">` becomes its paragraphs and headings, each carrying
 * the alignment -- the wrapper is how the file says it, not a block the
 * author should have to step into.
 *
 * Only when that is all it holds. An `<Align>` around a table or a callout,
 * or with any other attribute, is something this cannot write back the same
 * way, so it is left raw and kept exactly as it was.
 */
function convertAlign(element: JsxElement): TiptapNode[] | null {
  if (element.name !== 'Align') return null;

  const align = soleAttribute(element, 'to');
  if (!isTextAlign(align)) return null;

  // on one line the children are phrasing: that is one paragraph
  const blocks =
    element.type === 'mdxJsxTextElement'
      ? convertBlock({ type: 'paragraph', children: element.children })
      : convertBlocks(element.children as RootContent[]);

  const meaningful = blocks.filter((block) => !isEmptyParagraph(block));
  if (meaningful.length === 0) return null;
  if (!meaningful.every((block) => block.type === 'paragraph' || block.type === 'heading')) {
    return null;
  }

  return meaningful.map((block) => ({
    ...block,
    attrs: { ...block.attrs, textAlign: align },
  }));
}

/* -------------------------------------------------------------------------- */
/*  Registered Fumadocs components                                            */
/* -------------------------------------------------------------------------- */

function convertJsxElement(element: JsxElement): TiptapNode | null {
  const spec = specByJsx(element.name);
  if (!spec) return null;

  // Anything the spec cannot describe (spreads, unknown props) stays raw so
  // that saving the file never drops it.
  if (hasUnsupportedAttributes(element, spec)) return null;

  const attrs = toNodeAttrs(element, spec);

  if (spec.children === 'none') {
    // A void component that unexpectedly has children is kept raw.
    if (element.children.length > 0) return null;
    return { type: spec.node, attrs };
  }

  const allowed = CONTAINER_CHILDREN[spec.node];
  const children = convertBlocks(element.children as RootContent[]);

  if (!allowed) {
    return { type: spec.node, attrs, content: ensureBlocks(children) };
  }

  // Restricted container: every child must be one of the allowed node types,
  // ignoring the blank paragraphs that MDX indentation produces.
  const meaningful = children.filter((child) => !isEmptyParagraph(child));
  if (meaningful.length === 0) return null;
  if (!meaningful.every((child) => allowed.includes(child.type))) return null;

  return { type: spec.node, attrs, content: meaningful };
}

/* -------------------------------------------------------------------------- */
/*  Inline content                                                            */
/* -------------------------------------------------------------------------- */

/**
 * `html` is set inside an HTML table's cells, where `<strong>`, `<code>`,
 * `<a href>` and the rest are how text is formatted -- and are written back
 * as those tags. Elsewhere they stay raw, as they always have.
 */
function convertInline(
  nodes: PhrasingContent[],
  marks: TiptapMark[] = [],
  html = false,
): TiptapNode[] {
  const out: TiptapNode[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case 'text':
        out.push(...textWithBreaks(node.value, marks));
        break;

      case 'strong':
        out.push(...convertInline(node.children, addMark(marks, { type: 'bold' }), html));
        break;

      case 'emphasis':
        out.push(...convertInline(node.children, addMark(marks, { type: 'italic' }), html));
        break;

      case 'delete':
        out.push(...convertInline(node.children, addMark(marks, { type: 'strike' }), html));
        break;

      case 'inlineCode':
        out.push(withMarks({ type: 'text', text: node.value }, addMark(marks, { type: 'code' })));
        break;

      case 'link':
        out.push(
          ...convertInline(
            node.children,
            addMark(marks, {
              type: 'link',
              attrs: { href: node.url, title: node.title ?? null },
            }),
            html,
          ),
        );
        break;

      case 'image':
        out.push({
          type: 'image',
          attrs: {
            src: node.url,
            alt: node.alt ?? null,
            title: node.title ?? null,
          },
        });
        break;

      case 'break':
        out.push({ type: 'hardBreak' });
        break;

      case 'mdxJsxTextElement': {
        // `<u>`/`<br>` have first-class editor equivalents.
        if (node.name === 'br') {
          out.push({ type: 'hardBreak' });
          break;
        }
        if (node.name === 'u' && node.attributes.length === 0) {
          out.push(...convertInline(node.children, addMark(marks, { type: 'underline' }), html));
          break;
        }
        // `<mark>`, and `<Highlight color>` for any colour but the default
        if (node.name === 'mark' && node.attributes.length === 0) {
          out.push(...convertInline(node.children, addMark(marks, { type: 'highlight' }), html));
          break;
        }
        // GitBook's `<mark style="color: red">` (coloured text) and
        // `style="background-color: ..."` (a coloured highlight): the same two
        // marks, saved as `<Color>` and `<Highlight color>`
        if (node.name === 'mark' && node.attributes.length === 1) {
          const style = soleAttribute(node, 'style');
          const { color, background } = style
            ? parseMarkStyle(style)
            : { color: null, background: null };
          if (color || background) {
            let styled = marks;
            if (background) {
              styled = addMark(styled, { type: 'highlight', attrs: { color: background } });
            }
            if (color) styled = addMark(styled, { type: 'textColor', attrs: { color } });
            out.push(...convertInline(node.children, styled, html));
            break;
          }
        }
        if (node.name === 'Highlight') {
          const color = safeColor(soleAttribute(node, 'color'));
          if (color) {
            out.push(
              ...convertInline(
                node.children,
                addMark(marks, { type: 'highlight', attrs: { color } }),
                html,
              ),
            );
            break;
          }
        }
        if (html) {
          const converted = convertHtmlInline(node, marks);
          if (converted) {
            out.push(...converted);
            break;
          }
        }
        // `<Underline color>` and `<Color value>`: the same marks, with a colour.
        // Anything else on them -- another attribute, a value that is not a
        // colour -- falls through and is kept raw.
        if (node.name === 'Underline') {
          const color = safeColor(soleAttribute(node, 'color'));
          if (color) {
            out.push(
              ...convertInline(
                node.children,
                addMark(marks, { type: 'underline', attrs: { color } }),
                html,
              ),
            );
            break;
          }
        }
        if (node.name === 'Color') {
          const color = safeColor(soleAttribute(node, 'value'));
          if (color) {
            out.push(
              ...convertInline(
                node.children,
                addMark(marks, { type: 'textColor', attrs: { color } }),
                html,
              ),
            );
            break;
          }
        }
        out.push(withMarks(rawInline(node), marks));
        break;
      }

      default:
        out.push(withMarks(rawInline(node), marks));
        break;
    }
  }

  return out;
}

/**
 * `<strong>`, `<em>`, `<s>`, `<code>` and `<a href>` in a table cell, as the
 * marks they are. Anything with attributes beyond those is left raw.
 */
function convertHtmlInline(node: JsxElement, marks: TiptapMark[]): TiptapNode[] | null {
  const name = node.name ?? '';
  const attributes = htmlAttributes(node);
  if (!attributes) return null;

  const mark = HTML_MARKS[name];
  if (mark && attributes.length === 0) {
    return convertInline(node.children as PhrasingContent[], addMark(marks, { type: mark }), true);
  }

  if (name === 'code' && attributes.length === 0) {
    // `inlineCode` holds text only; a `<code>` with formatting inside stays raw
    if (!node.children.every((child) => child.type === 'text')) return null;
    const text = node.children.map((child) => (child as { value: string }).value).join('');
    return text ? [withMarks({ type: 'text', text }, addMark(marks, { type: 'code' }))] : [];
  }

  if (name === 'a') {
    const href = attributeValue(attributes, 'href');
    const known = attributes.every((attribute) => attribute.name === 'href' || attribute.name === 'title');
    if (href === null || !known) return null;

    return convertInline(
      node.children as PhrasingContent[],
      addMark(marks, {
        type: 'link',
        attrs: { href, title: attributeValue(attributes, 'title') },
      }),
      true,
    );
  }

  return null;
}

function addMark(marks: TiptapMark[], mark: TiptapMark): TiptapMark[] {
  return [...marks, mark];
}

/**
 * Text, with each newline in it -- a paragraph wrapped over lines in the
 * source -- as a `softBreak` of its own rather than a character of the text.
 * Left in the text, the browser turned it into a hard break the moment
 * somebody typed beside it. See `extensions/soft-break.ts`.
 */
function textWithBreaks(value: string, marks: TiptapMark[]): TiptapNode[] {
  const out: TiptapNode[] = [];

  value.split('\n').forEach((line, index) => {
    if (index > 0) out.push(withMarks({ type: 'softBreak' }, marks));
    if (line) out.push(withMarks({ type: 'text', text: line }, marks));
  });

  return out;
}

function withMarks(node: TiptapNode, marks: TiptapMark[]): TiptapNode {
  if (marks.length === 0) return node;
  return { ...node, marks };
}

/* -------------------------------------------------------------------------- */
/*  Raw fallbacks -- the reason round-trips stay lossless                     */
/* -------------------------------------------------------------------------- */

function rawBlock(node: RootContent): TiptapNode {
  return {
    type: 'mdxBlock',
    attrs: { value: safeStringify(node) },
  };
}

function rawInline(node: PhrasingContent): TiptapNode {
  return {
    type: 'mdxInline',
    attrs: { value: safeStringify(node) },
  };
}

function safeStringify(node: RootContent | PhrasingContent): string {
  try {
    return stringifyNode(node as RootContent);
  } catch {
    return '';
  }
}

/* -------------------------------------------------------------------------- */
/*  Schema helpers                                                            */
/* -------------------------------------------------------------------------- */

export function emptyParagraph(): TiptapNode {
  return { type: 'paragraph' };
}

function emptyTableRow(): TiptapNode {
  return {
    type: 'tableRow',
    content: [{ type: 'tableHeader', content: [emptyParagraph()] }],
  };
}

/** ProseMirror content expressions like `block+` need at least one child. */
function ensureBlocks(blocks: TiptapNode[]): TiptapNode[] {
  return blocks.length > 0 ? blocks : [emptyParagraph()];
}

function isEmptyParagraph(node: TiptapNode): boolean {
  if (node.type !== 'paragraph') return false;
  if (!node.content || node.content.length === 0) return true;
  return node.content.every((child) => child.type === 'text' && !child.text?.trim());
}
