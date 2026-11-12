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
import { isTextAlign, safeColor } from '@/lib/text-style';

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
    content: row.children.map((cell) => ({
      type: rowIndex === 0 ? 'tableHeader' : 'tableCell',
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

function convertInline(nodes: PhrasingContent[], marks: TiptapMark[] = []): TiptapNode[] {
  const out: TiptapNode[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case 'text':
        if (node.value) out.push(withMarks({ type: 'text', text: node.value }, marks));
        break;

      case 'strong':
        out.push(...convertInline(node.children, addMark(marks, { type: 'bold' })));
        break;

      case 'emphasis':
        out.push(...convertInline(node.children, addMark(marks, { type: 'italic' })));
        break;

      case 'delete':
        out.push(...convertInline(node.children, addMark(marks, { type: 'strike' })));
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
          out.push(...convertInline(node.children, addMark(marks, { type: 'underline' })));
          break;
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

function addMark(marks: TiptapMark[], mark: TiptapMark): TiptapMark[] {
  return [...marks, mark];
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
