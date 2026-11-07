/**
 * Shared types for the MDX <-> ProseMirror/Tiptap bridge.
 *
 * The editor never keeps MDX as its source of truth while editing: it parses
 * MDX into a Tiptap document once on load, and serialises back to MDX on save.
 * Everything the bridge does not understand is preserved verbatim in a
 * `mdxBlock` / `mdxInline` node so a round-trip is always lossless.
 */

export type Frontmatter = Record<string, unknown>;

export interface TiptapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TiptapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  marks?: TiptapMark[];
  text?: string;
}

export interface ParsedDocument {
  frontmatter: Frontmatter;
  /** A `doc` node, ready to hand to Tiptap's `setContent`. */
  doc: TiptapNode;
}

/** How a JSX attribute is represented on both sides of the bridge. */
export type AttrKind =
  | 'string' // title="Hello"      -> "Hello"
  | 'bool' // external            -> true
  | 'json' // items={['a','b']}   -> ['a','b'] (parsed literal)
  | 'expr'; // icon={<Hat />}       -> raw source string, kept verbatim

export interface AttrSpec {
  kind: AttrKind;
  /** JSX attribute name, when it differs from the Tiptap attribute name. */
  jsx?: string;
  default?: unknown;
}

export interface ComponentSpec {
  /** Component name as written in MDX. */
  jsx: string;
  /** Tiptap node name. */
  node: string;
  attrs: Record<string, AttrSpec>;
  /** `none` means a void element (`<File name="a" />`). */
  children: 'blocks' | 'none';
}
