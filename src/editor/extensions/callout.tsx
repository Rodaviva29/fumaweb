'use client';

import { Node } from '@tiptap/core';
import { NodeViewContent, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { CalloutContainer, CalloutTitle } from 'fumadocs-ui/components/callout';
import { Trash } from 'lucide-react';
import { cn } from '@/lib/cn';
import { BlockFrame, ChromeButton, dataAttribute, jsonAttribute } from './shared';
import { editorStrings } from '../strings';

/** The chrome's words, read per render so they follow the editor's language. */
const labels = () => editorStrings().nodes;


const CALLOUT_TYPES = ['info', 'warn', 'error', 'success', 'idea'] as const;

function CalloutView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const type = String(node.attrs.type ?? 'info');
  const title = typeof node.attrs.title === 'string' ? node.attrs.title : '';

  return (
    <BlockFrame
      label="Callout"
      selected={selected}
      actions={
        <ChromeButton title={labels().removeCallout} danger onClick={deleteNode}>
          <Trash className="size-3" />
        </ChromeButton>
      }
    >
      <CalloutContainer type={type as 'info'}>
        <div className="flex items-center gap-1" contentEditable={false}>
          {/* a segmented control, so the visual result is one click away */}
          <div className="flex rounded-md border border-fd-border bg-fd-background p-0.5">
            {CALLOUT_TYPES.map((option) => (
              <button
                key={option}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => updateAttributes({ type: option })}
                className={cn(
                  'rounded-sm px-1.5 py-0.5 font-mono text-[10px] leading-none capitalize',
                  type === option
                    ? 'bg-fd-primary text-fd-primary-foreground'
                    : 'text-fd-muted-foreground hover:bg-fd-accent',
                )}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <CalloutTitle>
          <input
            value={title}
            placeholder={labels().calloutTitle}
            contentEditable={false}
            onChange={(event) => updateAttributes({ title: event.target.value || null })}
            className="w-full rounded-md border border-transparent bg-transparent px-1 outline-none hover:border-fd-border focus:border-fd-primary/50 placeholder:font-normal placeholder:text-fd-muted-foreground/60"
          />
        </CalloutTitle>

        <NodeViewContent className="fd-ed-content text-fd-muted-foreground" />
      </CalloutContainer>
    </BlockFrame>
  );
}

export const CalloutNode = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      type: dataAttribute('type', 'info'),
      title: dataAttribute('title'),
      // `icon={<Hat />}` is kept verbatim as `{ expr }`
      icon: jsonAttribute('icon'),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-callout]' }];
  },

  renderHTML() {
    return ['div', { 'data-callout': '' }, 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutView);
  },
});
