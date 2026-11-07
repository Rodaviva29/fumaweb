'use client';

import { Node } from '@tiptap/core';
import { NodeViewContent, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { ChevronDown, Plus, Trash } from 'lucide-react';
import { useState } from 'react';
import { BlockFrame, ChromeButton, InlineField, dataAttribute } from './shared';
import { editorStrings } from '../strings';

/** The chrome's words, read per render so they follow the editor's language. */
const labels = () => editorStrings().nodes;


function AccordionsView({ node, editor, getPos, deleteNode, selected }: NodeViewProps) {
  const addItem = () => {
    const pos = getPos();
    if (pos === undefined) return;
    editor
      .chain()
      .focus()
      .insertContentAt(pos + node.nodeSize - 1, {
        type: 'accordion',
        attrs: { title: editorStrings().blocks.seeds.newQuestion },
        content: [{ type: 'paragraph' }],
      })
      .run();
  };

  return (
    <BlockFrame
      label="Accordions"
      selected={selected}
      actions={
        <>
          <ChromeButton title={labels().addItem} onClick={addItem}>
            <Plus className="size-3" />
          </ChromeButton>
          <ChromeButton title={labels().removeAccordions} danger onClick={deleteNode}>
            <Trash className="size-3" />
          </ChromeButton>
        </>
      }
    >
      <NodeViewContent className="divide-y divide-fd-border overflow-hidden rounded-xl border border-fd-border bg-fd-card" />
    </BlockFrame>
  );
}

function AccordionView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  // Open by default: editing text you cannot see is the main complaint about
  // accordion editors, so the published page collapses, the editor does not.
  const [open, setOpen] = useState(true);
  const title = typeof node.attrs.title === 'string' ? node.attrs.title : '';

  return (
    <BlockFrame
      label="Accordion"
      variant="child"
      selected={selected}
      className="my-0"
      actions={
        <ChromeButton title={labels().removeItem} danger onClick={deleteNode}>
          <Trash className="size-3" />
        </ChromeButton>
      }
    >
      <div className="flex items-center gap-1 px-3 py-2" contentEditable={false}>
        <button
          type="button"
          title={open ? 'Collapse' : 'Expand'}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setOpen((value) => !value)}
          className="shrink-0 rounded-md p-0.5 text-fd-muted-foreground hover:bg-fd-accent"
        >
          <ChevronDown className={open ? 'size-4' : 'size-4 -rotate-90'} />
        </button>

        <InlineField
          value={title}
          onChange={(value) => updateAttributes({ title: value || null })}
          placeholder={labels().question}
          className="font-medium"
        />
      </div>

      <NodeViewContent
        className={open ? 'fd-ed-content px-3 pb-3 ps-10' : 'hidden'}
      />
    </BlockFrame>
  );
}

export const AccordionsNode = Node.create({
  name: 'accordions',
  group: 'block',
  content: 'accordion+',
  defining: true,

  addAttributes() {
    return {
      type: dataAttribute('type'),
      defaultValue: dataAttribute('defaultValue'),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-accordions]' }];
  },

  renderHTML() {
    return ['div', { 'data-accordions': '' }, 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(AccordionsView);
  },
});

export const AccordionNode = Node.create({
  name: 'accordion',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      title: dataAttribute('title'),
      id: dataAttribute('id'),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-accordion]' }];
  },

  renderHTML() {
    return ['div', { 'data-accordion': '' }, 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(AccordionView);
  },
});
