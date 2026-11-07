'use client';

import { Node } from '@tiptap/core';
import { NodeViewContent, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Link2, Plus, Trash } from 'lucide-react';
import { BlockFrame, ChromeButton, InlineField, dataAttribute, jsonAttribute } from './shared';
import { editorStrings } from '../strings';

/** The chrome's words, read per render so they follow the editor's language. */
const labels = () => editorStrings().nodes;


function CardsView({ node, editor, getPos, deleteNode, selected }: NodeViewProps) {
  const addCard = () => {
    const pos = getPos();
    if (pos === undefined) return;
    // append a fresh card at the end of this grid
    editor
      .chain()
      .focus()
      .insertContentAt(pos + node.nodeSize - 1, {
        type: 'card',
        attrs: { title: editorStrings().blocks.seeds.newCard },
      })
      .run();
  };

  return (
    <BlockFrame
      label="Cards"
      selected={selected}
      actions={
        <>
          <ChromeButton title={labels().addCard} onClick={addCard}>
            <Plus className="size-3" />
          </ChromeButton>
          <ChromeButton title={labels().removeCards} danger onClick={deleteNode}>
            <Trash className="size-3" />
          </ChromeButton>
        </>
      }
    >
      <NodeViewContent className="grid grid-cols-1 gap-3 sm:grid-cols-2" />
    </BlockFrame>
  );
}

function CardView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const title = typeof node.attrs.title === 'string' ? node.attrs.title : '';
  const href = typeof node.attrs.href === 'string' ? node.attrs.href : '';
  const description =
    typeof node.attrs.description === 'string' ? node.attrs.description : '';

  return (
    <BlockFrame
      label="Card"
      variant="child"
      selected={selected}
      className="my-0"
      actions={
        <ChromeButton title={labels().removeCard} danger onClick={deleteNode}>
          <Trash className="size-3" />
        </ChromeButton>
      }
    >
      <div className="rounded-lg border border-fd-border bg-fd-card p-4 text-fd-card-foreground transition-colors hover:bg-fd-accent/40">
        <InlineField
          value={title}
          onChange={(value) => updateAttributes({ title: value || null })}
          placeholder={labels().cardTitle}
          className="font-medium"
        />

        <InlineField
          value={description}
          onChange={(value) => updateAttributes({ description: value || null })}
          placeholder={labels().cardDescription}
          className="text-sm text-fd-muted-foreground"
        />

        <div
          className="mt-1 flex items-center gap-1 text-fd-muted-foreground"
          contentEditable={false}
        >
          <Link2 className="size-3 shrink-0" />
          <InlineField
            value={href}
            onChange={(value) => updateAttributes({ href: value || null })}
            placeholder="/docs/target"
            monospace
          />
        </div>

        {/* Optional card body: Fumadocs renders children below the title. */}
        <NodeViewContent className="fd-ed-content mt-1 text-sm text-fd-muted-foreground empty:hidden" />
      </div>
    </BlockFrame>
  );
}

export const CardsNode = Node.create({
  name: 'cards',
  group: 'block',
  content: 'card+',
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-cards]' }];
  },

  renderHTML() {
    return ['div', { 'data-cards': '' }, 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CardsView);
  },
});

export const CardNode = Node.create({
  name: 'card',
  content: 'block*',
  defining: true,

  addAttributes() {
    return {
      title: dataAttribute('title'),
      href: dataAttribute('href'),
      description: dataAttribute('description'),
      external: dataAttribute('external'),
      icon: jsonAttribute('icon'),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-card]' }];
  },

  renderHTML() {
    return ['div', { 'data-card': '' }, 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CardView);
  },
});
