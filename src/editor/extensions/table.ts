import { Table } from '@tiptap/extension-table';
import { jsonAttribute } from './shared';

/**
 * GFM stores column alignment on the table (`| - | -: |`) rather than on each
 * cell, so the whole array rides along on the table node and is written back
 * out untouched.
 */
export const TableNode = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: jsonAttribute('align'),
    };
  },
});
