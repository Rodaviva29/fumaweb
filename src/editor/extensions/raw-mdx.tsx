'use client';

import { Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Trash } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { BlockFrame, ChromeButton, dataAttribute } from './shared';
import { editorStrings } from '../strings';

/** The chrome's words, read per render so they follow the editor's language. */
const labels = () => editorStrings().nodes;


/**
 * The editor's escape hatch. Anything the visual editor does not model --
 * imports, JSX comments, custom components, raw HTML -- lands here with its
 * original source text, stays editable as code, and is written back out
 * unchanged. This is what makes opening an arbitrary Fumadocs page safe.
 */
function MdxBlockView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const value = typeof node.attrs.value === 'string' ? node.attrs.value : '';
  const [draft, setDraft] = useState(value);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // adopt external changes (undo, a reload) without clobbering local typing
  useEffect(() => setDraft(value), [value]);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
  }, [draft]);

  return (
    <BlockFrame
      label="MDX"
      selected={selected}
      atom
      actions={
        <ChromeButton title={labels().removeBlock} danger onClick={deleteNode}>
          <Trash className="size-3" />
        </ChromeButton>
      }
    >
      <div
        className="overflow-hidden rounded-xl border border-dashed border-fd-border bg-fd-muted/30"
        contentEditable={false}
      >
        <textarea
          ref={textareaRef}
          value={draft}
          spellCheck={false}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => {
            if (draft !== value) updateAttributes({ value: draft });
          }}
          rows={1}
          className="block w-full resize-none bg-transparent p-3 font-mono text-xs leading-relaxed outline-none"
        />
      </div>
    </BlockFrame>
  );
}

function MdxInlineView({ node, updateAttributes, selected }: NodeViewProps) {
  const value = typeof node.attrs.value === 'string' ? node.attrs.value : '';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => setDraft(value), [value]);

  const commit = () => {
    setEditing(false);
    if (draft !== value) updateAttributes({ value: draft });
  };

  return (
    <NodeViewWrapper as="span" className="inline">
      {editing ? (
        <input
          autoFocus
          value={draft}
          spellCheck={false}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit();
            if (event.key === 'Escape') {
              setDraft(value);
              setEditing(false);
            }
          }}
          size={Math.max(draft.length, 6)}
          className="rounded-md border border-fd-primary/50 bg-fd-background px-1 font-mono text-[0.85em] outline-none"
        />
      ) : (
        <span
          role="button"
          tabIndex={0}
          title={labels().inlineMdx}
          onClick={() => setEditing(true)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') setEditing(true);
          }}
          className={cn(
            'cursor-text rounded-md border border-dashed border-fd-border bg-fd-muted/50 px-1 font-mono text-[0.85em] text-fd-muted-foreground',
            selected && 'border-fd-primary/60 bg-fd-primary/10',
          )}
        >
          {value}
        </span>
      )}
    </NodeViewWrapper>
  );
}

export const MdxBlockNode = Node.create({
  name: 'mdxBlock',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      value: dataAttribute('value', ''),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-mdx-block]' }];
  },

  renderHTML() {
    return ['div', { 'data-mdx-block': '' }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MdxBlockView);
  },
});

export const MdxInlineNode = Node.create({
  name: 'mdxInline',
  group: 'inline',
  inline: true,
  atom: true,

  addAttributes() {
    return {
      value: dataAttribute('value', ''),
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-mdx-inline]' }];
  },

  renderHTML() {
    return ['span', { 'data-mdx-inline': '' }];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MdxInlineView);
  },
});
