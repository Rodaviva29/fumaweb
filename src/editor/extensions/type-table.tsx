'use client';

import { Node } from '@tiptap/core';
import { ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Plus, Trash } from 'lucide-react';
import { BlockFrame, ChromeButton, InlineField, jsonAttribute } from './shared';
import { editorStrings } from '../strings';

/** The chrome's words, read per render so they follow the editor's language. */
const labels = () => editorStrings().nodes;


interface TypeRow {
  name: string;
  type: string;
  description: string;
  default: string;
  required: boolean;
}

function readRows(value: unknown): TypeRow[] | null {
  // A non-literal expression (`type={someConst}`) is kept verbatim and is not
  // editable through this panel.
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  if ('expr' in (value as Record<string, unknown>)) return null;

  return Object.entries(value as Record<string, unknown>).map(([name, raw]) => {
    const entry = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    return {
      name,
      type: asText(entry.type),
      description: asText(entry.description),
      default: asText(entry.default),
      required: entry.required === true,
    };
  });
}

function asText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return typeof value === 'string' ? value : String(value);
}

function writeRows(rows: TypeRow[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  for (const row of rows) {
    const name = row.name.trim();
    if (!name) continue;

    const entry: Record<string, unknown> = { type: row.type };
    if (row.description) entry.description = row.description;
    if (row.default) entry.default = row.default;
    if (row.required) entry.required = true;

    out[name] = entry;
  }

  return out;
}

function TypeTableView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const rows = readRows(node.attrs.type);

  const commit = (next: TypeRow[]) => updateAttributes({ type: writeRows(next) });

  const update = (index: number, patch: Partial<TypeRow>) => {
    if (!rows) return;
    const next = rows.map((row, i) => (i === index ? { ...row, ...patch } : row));
    commit(next);
  };

  const addRow = () => {
    const next = [...(rows ?? []), { name: 'prop', type: 'string', description: '', default: '', required: false }];
    commit(next);
  };

  const removeRow = (index: number) => {
    if (!rows) return;
    commit(rows.filter((_, i) => i !== index));
  };

  return (
    <BlockFrame
      label="TypeTable"
      selected={selected}
      atom
      actions={
        <>
          {rows ? (
            <ChromeButton title={labels().addProperty} onClick={addRow}>
              <Plus className="size-3" />
            </ChromeButton>
          ) : null}
          <ChromeButton title={labels().removeTypeTable} danger onClick={deleteNode}>
            <Trash className="size-3" />
          </ChromeButton>
        </>
      }
    >
      <div
        className="overflow-hidden rounded-xl border border-fd-border bg-fd-card text-sm"
        contentEditable={false}
      >
        {rows === null ? (
          <p className="p-3 font-mono text-xs text-fd-muted-foreground">
            Dynamic `type` expression -- kept as written, edit it in the MDX view.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-[1.2fr_1fr_1fr_2fr_auto] gap-2 border-b border-fd-border bg-fd-muted/40 px-3 py-1.5 text-[11px] font-medium text-fd-muted-foreground">
              <span>Prop</span>
              <span>Type</span>
              <span>Default</span>
              <span>Description</span>
              <span className="sr-only">Actions</span>
            </div>

            {rows.length === 0 ? (
              <p className="p-3 text-xs text-fd-muted-foreground">
                No properties yet -- use the + button above.
              </p>
            ) : null}

            {rows.map((row, index) => (
              <div
                key={index}
                className="group/row grid grid-cols-[1.2fr_1fr_1fr_2fr_auto] items-center gap-2 border-b border-fd-border px-3 py-1 last:border-b-0"
              >
                <div className="flex items-center gap-1">
                  <InlineField
                    value={row.name}
                    onChange={(value) => update(index, { name: value })}
                    placeholder="prop"
                    monospace
                  />
                  <button
                    type="button"
                    title={row.required ? 'Required' : 'Optional'}
                    onClick={() => update(index, { required: !row.required })}
                    className={
                      row.required
                        ? 'shrink-0 rounded-sm px-1 text-xs text-fd-primary'
                        : 'shrink-0 rounded-sm px-1 text-xs text-fd-muted-foreground/50 hover:text-fd-muted-foreground'
                    }
                  >
                    *
                  </button>
                </div>

                <InlineField
                  value={row.type}
                  onChange={(value) => update(index, { type: value })}
                  placeholder="string"
                  monospace
                />
                <InlineField
                  value={row.default}
                  onChange={(value) => update(index, { default: value })}
                  placeholder="--"
                  monospace
                />
                <InlineField
                  value={row.description}
                  onChange={(value) => update(index, { description: value })}
                  placeholder={labels().propertyDescription}
                />

                <button
                  type="button"
                  title={labels().removeProperty}
                  onClick={() => removeRow(index)}
                  className="shrink-0 rounded-md p-1 text-fd-muted-foreground opacity-0 transition-opacity group-hover/row:opacity-100 hover:text-fd-error"
                >
                  <Trash className="size-3" />
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </BlockFrame>
  );
}

export const TypeTableNode = Node.create({
  name: 'typeTable',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      type: jsonAttribute('type', {}),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type-table]' }];
  },

  renderHTML() {
    return ['div', { 'data-type-table': '' }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(TypeTableView);
  },
});
