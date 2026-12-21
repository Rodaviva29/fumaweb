'use client';

import { CodeBlock } from '@tiptap/extension-code-block';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Trash } from 'lucide-react';
import { ChromeButton, dataAttribute } from './shared';
import { editorStrings } from '../strings';

/** The chrome's words, read per render so they follow the editor's language. */
const labels = () => editorStrings().nodes;


/** Offered in the picker; any other language Fumadocs highlights can still be typed in. */
const LANGUAGES = [
  'ts',
  'tsx',
  'js',
  'jsx',
  'json',
  'bash',
  'sh',
  'css',
  'html',
  'mdx',
  'md',
  'python',
  'go',
  'rust',
  'sql',
  'yaml',
  'diff',
];

function CodeBlockView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const language = typeof node.attrs.language === 'string' ? node.attrs.language : '';
  const title = typeof node.attrs.title === 'string' ? node.attrs.title : '';
  const meta = typeof node.attrs.meta === 'string' ? node.attrs.meta : '';

  return (
    <NodeViewWrapper
      className={`fd-ed-block group/block relative my-4 overflow-hidden rounded-xl border bg-fd-card outline-2 outline-offset-2 outline-transparent ${
        selected ? 'outline-fd-primary/60 border-fd-border' : 'border-fd-border'
      }`}
    >
      <div
        className="flex items-center gap-1 border-b border-fd-border bg-fd-muted/40 px-2 py-1 text-xs"
        contentEditable={false}
      >
        <input
          value={title}
          onChange={(event) => updateAttributes({ title: event.target.value || null })}
          placeholder={labels().filename}
          className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 py-0.5 font-mono outline-none hover:border-fd-border focus:border-fd-primary/50 focus:bg-fd-background placeholder:text-fd-muted-foreground/60"
        />

        {meta ? (
          <span
            title={labels().fenceMeta}
            className="rounded-md bg-fd-muted px-1.5 py-0.5 font-mono text-[10px] text-fd-muted-foreground"
          >
            {meta}
          </span>
        ) : null}

        <input
          list="fd-ed-languages"
          value={language}
          onChange={(event) => updateAttributes({ language: event.target.value || null })}
          placeholder="lang"
          size={8}
          className="w-20 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-right font-mono outline-none hover:border-fd-border focus:border-fd-primary/50 focus:bg-fd-background placeholder:text-fd-muted-foreground/60"
        />
        <datalist id="fd-ed-languages">
          {LANGUAGES.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>

        <ChromeButton title={labels().removeCodeBlock} danger onClick={deleteNode}>
          <Trash className="size-3" />
        </ChromeButton>
      </div>

      <pre className="m-0! overflow-x-auto bg-transparent! p-3 text-sm">
        {/* `NodeViewContent` blocks inference from `as`, so name the tag type */}
        <NodeViewContent<'code'> as="code" className="font-mono" />
      </pre>
    </NodeViewWrapper>
  );
}

/**
 * The stock code block plus the two things Fumadocs encodes in the fence meta:
 * a `title` (shown as a filename tab) and any remaining meta, which we keep
 * verbatim so flags like `twoslash` survive a save.
 */
export const CodeBlockNode = CodeBlock.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      title: dataAttribute('title'),
      meta: dataAttribute('meta'),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  },
});
