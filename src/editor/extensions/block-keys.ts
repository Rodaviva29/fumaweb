import { Extension } from '@tiptap/core';
import type { Node as PmNode } from '@tiptap/pm/model';
import { NodeSelection, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { editorStrings } from '../strings';

/**
 * Keys that act on a whole block rather than on the text in it.
 *
 * - `Alt ↑` / `Alt ↓` move the block among its siblings: a paragraph in the
 *   page, a step in its Steps, an item in its list.
 * - `Escape` selects the component around the caret, and again its parent --
 *   the way out of a Callout's text to the Callout itself, without the mouse.
 * - `Mod Enter` adds the next item of the list-like component the caret is
 *   in: a Step, an Accordion, a Card, a File.
 */

/** What `Escape` climbs through. A plain paragraph or heading is not one. */
const COMPONENTS = new Set([
  'callout',
  'cards',
  'card',
  'tabs',
  'steps',
  'step',
  'accordions',
  'accordion',
  'files',
  'folder',
  'file',
  'typeTable',
  'codeBlock',
  'table',
  'blockquote',
  'mdxBlock',
]);

/**
 * Blocks that stay where they are. A Tab's place is also its place in the
 * parent's `items`, and which one is showing is the view's own state; cells
 * and rows have the table bar for this.
 */
const FIXED = new Set(['tabItem', 'tableRow', 'tableCell', 'tableHeader']);

interface Target {
  /** Position right before the block. */
  pos: number;
  node: PmNode;
  parent: PmNode;
  index: number;
}

/** The block the selection is in, as the thing to move. */
function movable(state: EditorState): Target | null {
  const { selection } = state;
  const { $from } = selection;

  if (selection instanceof NodeSelection) {
    if (!selection.node.isBlock) return null;
    return { pos: selection.from, node: selection.node, parent: $from.parent, index: $from.index() };
  }

  let depth = $from.depth;
  if (depth < 1) return null;

  // In a list the unit is the item, not the paragraph that is all of it.
  const outer = depth > 1 ? $from.node(depth - 1) : null;
  if (outer && /^(listItem|taskItem)$/.test(outer.type.name) && $from.index(depth - 1) === 0) {
    depth -= 1;
  }

  return {
    pos: $from.before(depth),
    node: $from.node(depth),
    parent: $from.node(depth - 1),
    index: $from.index(depth - 1),
  };
}

function move(state: EditorState, dispatch: ((tr: Transaction) => void) | undefined, by: -1 | 1) {
  const target = movable(state);
  if (!target) return false;

  const { pos, node, parent, index } = target;
  // claimed either way: at an edge the key does nothing, rather than falling
  // through to whatever the browser makes of Alt+arrow
  if (FIXED.has(node.type.name)) return true;
  const other = index + by;
  if (other < 0 || other >= parent.childCount) return true;
  if (!dispatch) return true;

  const sibling = parent.child(other);
  const landed = by < 0 ? pos - sibling.nodeSize : pos + sibling.nodeSize;

  const { selection } = state;
  const tr = state.tr.delete(pos, pos + node.nodeSize).insert(landed, node);

  // the caret travels with the block, at the same place inside it
  tr.setSelection(
    selection instanceof NodeSelection
      ? NodeSelection.create(tr.doc, landed)
      : TextSelection.create(
          tr.doc,
          landed + (selection.anchor - pos),
          landed + (selection.head - pos),
        ),
  );

  dispatch(tr.scrollIntoView());
  return true;
}

/** A menu opened by typing (`/`, `[[`) owns Escape while it is up. */
function suggesting(): boolean {
  return typeof document !== 'undefined' && document.querySelector('.fd-ed-suggestion') !== null;
}

function selectAround(state: EditorState, dispatch: ((tr: Transaction) => void) | undefined) {
  if (suggesting()) return false;

  const { $from } = state.selection;
  // from a selected block the climb starts at its parent
  for (let depth = $from.depth; depth >= 1; depth -= 1) {
    const node = $from.node(depth);
    if (!COMPONENTS.has(node.type.name) || !NodeSelection.isSelectable(node)) continue;

    dispatch?.(state.tr.setSelection(NodeSelection.create(state.doc, $from.before(depth))));
    return true;
  }

  return false;
}

/** What `Mod Enter` adds after each kind of item. Read per call, for the language. */
function nextItem(name: string): Record<string, unknown> | null {
  const paragraph = { type: 'paragraph' };
  const seeds = editorStrings().blocks.seeds;

  switch (name) {
    case 'step':
      return { type: 'step', content: [paragraph] };
    case 'accordion':
      return { type: 'accordion', attrs: { title: seeds.newQuestion }, content: [paragraph] };
    case 'card':
      return { type: 'card', attrs: { title: seeds.newCard } };
    case 'file':
    case 'folder':
      return { type: 'file', attrs: { name: 'file.ts' } };
    default:
      return null;
  }
}

function addNext(state: EditorState, dispatch: ((tr: Transaction) => void) | undefined) {
  const { selection } = state;
  const { $from } = selection;

  const found: { node: PmNode; pos: number }[] = [];
  if (selection instanceof NodeSelection) found.push({ node: selection.node, pos: selection.from });
  for (let depth = $from.depth; depth >= 1; depth -= 1) {
    found.push({ node: $from.node(depth), pos: $from.before(depth) });
  }

  for (const { node, pos } of found) {
    const json = nextItem(node.type.name);
    if (!json) continue;
    if (!dispatch) return true;

    const after = pos + node.nodeSize;
    const item = state.schema.nodeFromJSON(json);
    const tr = state.tr.insert(after, item);

    // into the new item's first line when it has one, onto it when it is a
    // card or a file and has none
    tr.setSelection(
      item.isAtom || item.childCount === 0
        ? NodeSelection.create(tr.doc, after)
        : TextSelection.near(tr.doc.resolve(after + 1)),
    );

    dispatch(tr.scrollIntoView());
    return true;
  }

  return false;
}

export const BlockKeys = Extension.create({
  name: 'blockKeys',
  // ahead of the starter kit, whose hard break also answers Mod-Enter
  priority: 1000,

  addKeyboardShortcuts() {
    const run =
      (command: (state: EditorState, dispatch?: (tr: Transaction) => void) => boolean) => () =>
        command(this.editor.state, this.editor.view.dispatch);

    return {
      'Alt-ArrowUp': run((state, dispatch) => move(state, dispatch, -1)),
      'Alt-ArrowDown': run((state, dispatch) => move(state, dispatch, 1)),
      Escape: run(selectAround),
      'Mod-Enter': run(addNext),
    };
  },
});
