'use client';

import { Node } from '@tiptap/core';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { Plus, Trash, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { BlockFrame, ChromeButton, dataAttribute, jsonAttribute } from './shared';
import { editorStrings } from '../strings';

/** The chrome's words, read per render so they follow the editor's language. */
const labels = () => editorStrings().nodes;


function readItems(value: unknown): string[] | null {
  // `items` may be a non-literal expression we keep verbatim; it is then not
  // editable here and we fall back to positional labels.
  if (!Array.isArray(value)) return null;
  return value.map((item) => (typeof item === 'string' ? item : String(item)));
}

function TabsView({ node, editor, getPos, deleteNode, selected }: NodeViewProps) {
  const [active, setActive] = useState(0);
  const panelsRef = useRef<HTMLDivElement>(null);

  const items = readItems(node.attrs.items);
  const count = Math.max(items?.length ?? 0, node.childCount);
  const activeIndex = Math.min(active, Math.max(count - 1, 0));

  // Show one panel at a time. ProseMirror owns the panel elements and wraps
  // them in its own containers, so toggling them here -- in document order --
  // avoids depending on how deeply Tiptap happens to nest a node view.
  useEffect(() => {
    const root = panelsRef.current;
    if (!root) return;

    const panels = root.querySelectorAll<HTMLElement>('.fd-ed-tabpanel');
    panels.forEach((panel, index) => {
      panel.hidden = index !== activeIndex;
    });
  }, [activeIndex, node]);

  /** Document position where child `index` starts. */
  const childStart = (index: number): number | undefined => {
    const pos = getPos();
    if (pos === undefined) return undefined;
    let offset = pos + 1;
    for (let i = 0; i < index && i < node.childCount; i++) offset += node.child(i).nodeSize;
    return offset;
  };

  const setLabel = (index: number, label: string) => {
    if (!items) return;

    const next = [...items];
    while (next.length <= index) next.push('');
    next[index] = label;

    editor
      .chain()
      .command(({ tr }) => {
        const pos = getPos();
        if (pos === undefined) return false;

        tr.setNodeMarkup(pos, undefined, { ...node.attrs, items: next });

        // Keep `<Tab value>` matched with `items` -- that is how Fumadocs
        // pairs a panel with its label. Attribute-only updates do not move
        // positions, so `start` stays valid.
        const start = childStart(index);
        if (start !== undefined && index < node.childCount) {
          const child = node.child(index);
          tr.setNodeMarkup(start, undefined, { ...child.attrs, value: label });
        }

        return true;
      })
      .run();
  };

  const addTab = () => {
    const pos = getPos();
    if (pos === undefined) return;
    const label = `Tab ${count + 1}`;

    editor
      .chain()
      .insertContentAt(pos + node.nodeSize - 1, {
        type: 'tabItem',
        attrs: { value: label },
        content: [{ type: 'paragraph' }],
      })
      .command(({ tr }) => {
        if (!items) return true;
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, items: [...items, label] });
        return true;
      })
      .run();

    setActive(count);
  };

  const removeTab = (index: number) => {
    // `content: tabItem+` needs at least one child, so removing the last tab
    // takes the whole block with it.
    if (node.childCount <= 1) {
      deleteNode();
      return;
    }

    const pos = getPos();
    const start = childStart(index);
    if (pos === undefined || start === undefined || index >= node.childCount) return;
    const size = node.child(index).nodeSize;

    editor
      .chain()
      .deleteRange({ from: start, to: start + size })
      .command(({ tr }) => {
        if (!items) return true;
        const next = [...items];
        next.splice(index, 1);
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, items: next });
        return true;
      })
      .run();

    setActive((current) => Math.max(0, Math.min(current, node.childCount - 2)));
  };

  return (
    <BlockFrame
      label="Tabs"
      selected={selected}
      actions={
        <>
          <ChromeButton title={labels().addTab} onClick={addTab}>
            <Plus className="size-3" />
          </ChromeButton>
          <ChromeButton title={labels().removeTabs} danger onClick={deleteNode}>
            <Trash className="size-3" />
          </ChromeButton>
        </>
      }
    >
      <div className="overflow-hidden rounded-xl border border-fd-border bg-fd-card">
        <div
          className="flex flex-wrap items-center gap-1 border-b border-fd-border bg-fd-muted/40 p-1.5"
          contentEditable={false}
        >
          {Array.from({ length: count }, (_, index) => {
            const label = items?.[index] ?? `Tab ${index + 1}`;
            const isActive = index === activeIndex;

            return (
              <div
                key={index}
                className={cn(
                  'group/tab flex items-center gap-0.5 rounded-md border px-1 py-0.5 text-sm',
                  isActive
                    ? 'border-fd-border bg-fd-background shadow-xs'
                    : 'border-transparent text-fd-muted-foreground hover:bg-fd-accent/60',
                )}
              >
                {items ? (
                  // the label doubles as the tab trigger: focusing it activates
                  // the panel, typing renames the tab
                  <input
                    value={label}
                    onChange={(event) => setLabel(index, event.target.value)}
                    onFocus={() => setActive(index)}
                    onClick={() => setActive(index)}
                    placeholder={`Tab ${index + 1}`}
                    size={Math.max(label.length, 4)}
                    className="min-w-8 rounded-sm bg-transparent px-1 outline-none focus:bg-fd-accent/40"
                  />
                ) : (
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setActive(index)}
                    className="px-1"
                    title={`Show ${label}`}
                  >
                    {label}
                  </button>
                )}

                <button
                  type="button"
                  title={labels().removeTab}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => removeTab(index)}
                  className="rounded-sm p-0.5 text-fd-muted-foreground opacity-0 transition-opacity group-hover/tab:opacity-100 hover:text-fd-error"
                >
                  <X className="size-3" />
                </button>
              </div>
            );
          })}

          {items ? null : (
            <span className="px-1 font-mono text-[10px] text-fd-muted-foreground">
              dynamic items -- kept as written
            </span>
          )}
        </div>

        <div ref={panelsRef}>
          <NodeViewContent className="fd-ed-content p-3" />
        </div>
      </div>
    </BlockFrame>
  );
}

function TabItemView({ node, editor, getPos }: NodeViewProps) {
  const value = typeof node.attrs.value === 'string' ? node.attrs.value : '';

  // `value` is what ties this panel to its tab. While it matches a label in
  // the bar above it repeats what the bar already shows, so it only surfaces
  // when they disagree -- which is exactly when the published page would put
  // the panel on the wrong tab.
  let matched = false;
  if (value) {
    const pos = getPos();
    if (pos !== undefined) {
      const items = readItems(editor.state.doc.resolve(pos).parent.attrs.items);
      matched = items !== null && items.includes(value);
    }
  }

  return (
    <NodeViewWrapper className="fd-ed-tabpanel">
      {value && !matched ? (
        <span
          className="mb-1 block font-mono text-[10px] text-fd-muted-foreground"
          contentEditable={false}
        >
          {`value="${value}"`}
        </span>
      ) : null}
      <NodeViewContent className="fd-ed-content" />
    </NodeViewWrapper>
  );
}

export const TabsNode = Node.create({
  name: 'tabs',
  group: 'block',
  content: 'tabItem+',
  defining: true,

  addAttributes() {
    return {
      items: jsonAttribute('items', []),
      groupId: dataAttribute('groupId'),
      persist: dataAttribute('persist'),
      defaultIndex: jsonAttribute('defaultIndex'),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-tabs]' }];
  },

  renderHTML() {
    return ['div', { 'data-tabs': '' }, 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(TabsView);
  },
});

export const TabItemNode = Node.create({
  name: 'tabItem',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      value: dataAttribute('value'),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-tab]' }];
  },

  renderHTML() {
    return ['div', { 'data-tab': '' }, 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(TabItemView);
  },
});
