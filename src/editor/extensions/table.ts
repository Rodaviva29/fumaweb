import type { Attribute } from '@tiptap/core';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { jsonAttribute } from './shared';

/**
 * A table is either GFM (`| a | b |`) or the HTML `<table>` that pages
 * imported from GitBook are full of. Both are edited as the same table; what
 * the file had is kept on the nodes, so it is written back the way it came:
 *
 * - `html` on the table, with its own attributes (`data-full-width`, ...) and
 *   whether its rows sat in `<thead>`/`<tbody>`;
 * - `section` and attributes on a row;
 * - `align` on a cell, which is what the toolbar edits, and every other
 *   attribute it had (`width`, ...), in their order.
 *
 * GFM stores column alignment on the table (`| - | -: |`); it is spread onto
 * the cells when read, so both kinds draw and edit alignment the same way.
 */
export const TableNode = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: jsonAttribute('align'),
      html: jsonAttribute('html', false),
      htmlAttrs: jsonAttribute('htmlAttrs'),
      sections: jsonAttribute('sections', false),
    };
  },
});

export const TableRowNode = TableRow.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      section: jsonAttribute('section'),
      htmlAttrs: jsonAttribute('htmlAttrs'),
    };
  },
});

/** A cell's alignment, drawn in the editor as the page will draw it. */
const align: Attribute = {
  default: null,
  parseHTML: (element) => element.getAttribute('data-align'),
  renderHTML: (attributes) =>
    attributes.align
      ? { 'data-align': attributes.align, style: `text-align: ${attributes.align}` }
      : {},
};

/** `wrapped`: the HTML cell wrote its text in `<p>` elements, which is kept even for one paragraph. */
export const TableCellNode = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align,
      htmlAttrs: jsonAttribute('htmlAttrs'),
      wrapped: jsonAttribute('wrapped', false),
    };
  },
});

export const TableHeaderNode = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align,
      htmlAttrs: jsonAttribute('htmlAttrs'),
      wrapped: jsonAttribute('wrapped', false),
    };
  },
});
