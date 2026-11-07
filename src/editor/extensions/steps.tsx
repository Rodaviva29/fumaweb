'use client';

import { Node } from '@tiptap/core';
import { NodeViewContent, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Plus, Trash } from 'lucide-react';
import { BlockFrame, ChromeButton } from './shared';
import { editorStrings } from '../strings';

/** The chrome's words, read per render so they follow the editor's language. */
const labels = () => editorStrings().nodes;


function StepsView({ node, editor, getPos, deleteNode, selected }: NodeViewProps) {
  const addStep = () => {
    const pos = getPos();
    if (pos === undefined) return;
    editor
      .chain()
      .focus()
      .insertContentAt(pos + node.nodeSize - 1, {
        type: 'step',
        content: [{ type: 'paragraph' }],
      })
      .run();
  };

  return (
    <BlockFrame
      label="Steps"
      selected={selected}
      actions={
        <>
          <ChromeButton title={labels().addStep} onClick={addStep}>
            <Plus className="size-3" />
          </ChromeButton>
          <ChromeButton title={labels().removeSteps} danger onClick={deleteNode}>
            <Trash className="size-3" />
          </ChromeButton>
        </>
      }
    >
      {/* `fd-steps` drives the numbering with a CSS counter, so steps
          renumber themselves as they are added, removed or reordered. */}
      <NodeViewContent className="fd-steps" />
    </BlockFrame>
  );
}

function StepView({ deleteNode, selected }: NodeViewProps) {
  return (
    <BlockFrame
      label="Step"
      variant="child"
      selected={selected}
      className="fd-step my-0 py-1"
      actions={
        <ChromeButton title={labels().removeStep} danger onClick={deleteNode}>
          <Trash className="size-3" />
        </ChromeButton>
      }
    >
      <NodeViewContent className="fd-ed-content" />
    </BlockFrame>
  );
}

export const StepsNode = Node.create({
  name: 'steps',
  group: 'block',
  content: 'step+',
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-steps]' }];
  },

  renderHTML() {
    return ['div', { 'data-steps': '' }, 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(StepsView);
  },
});

export const StepNode = Node.create({
  name: 'step',
  content: 'block+',
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-step]' }];
  },

  renderHTML() {
    return ['div', { 'data-step': '' }, 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(StepView);
  },
});
