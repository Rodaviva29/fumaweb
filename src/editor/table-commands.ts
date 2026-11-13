import type { Editor } from '@tiptap/core';
import { isInTable, selectedRect } from '@tiptap/pm/tables';

/**
 * Align the selected cells' text.
 *
 * An HTML table aligns cell by cell, so only the selection changes. A GFM
 * table can only align whole columns -- the file has one `:-:` per column --
 * so the cells above and below go with it, rather than the editor showing an
 * alignment that saving would throw away.
 */
export function alignCells(editor: Editor, align: 'left' | 'center' | 'right' | null): void {
  const { state } = editor;
  if (!isInTable(state)) return;

  const rect = selectedRect(state);
  const perCell = rect.table.attrs.html === true;
  const top = perCell ? rect.top : 0;
  const bottom = perCell ? rect.bottom : rect.map.height;

  const transaction = state.tr;
  const seen = new Set<number>();

  for (let row = top; row < bottom; row++) {
    for (let column = rect.left; column < rect.right; column++) {
      // a merged cell covers several slots of the map; it is changed once
      const position = rect.map.map[row * rect.map.width + column];
      if (seen.has(position)) continue;
      seen.add(position);

      const cell = rect.table.nodeAt(position);
      if (!cell) continue;
      transaction.setNodeMarkup(rect.tableStart + position, undefined, { ...cell.attrs, align });
    }
  }

  editor.view.dispatch(transaction);
  editor.commands.focus();
}

/** The alignment of the cell the caret is in, or `null`. */
export function cellAlign(editor: Editor): string | null {
  const align =
    editor.getAttributes('tableCell').align ?? editor.getAttributes('tableHeader').align ?? null;
  return typeof align === 'string' ? align : null;
}
