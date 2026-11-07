'use client';

import { askText } from './dialogs';
import type { Editor } from '@tiptap/core';
import { EditorContent } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import { Bold, Code, Italic, Link2, Link2Off, Strikethrough } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useStrings } from '../strings';

/**
 * The editing surface. It carries the Fumadocs prose styles so a heading,
 * a list or a callout looks the way it will on the published page.
 */
export function EditorCanvas({ editor }: { editor: Editor }) {
  const t = useStrings().toolbar;

  const toggleLink = async () => {
    if (editor.isActive('link')) {
      editor.chain().focus().unsetLink().run();
      return;
    }

    const href = await askText({
      title: t.link,
      label: t.linkTarget,
      initial: '/docs',
      confirmLabel: t.link,
    });
    if (href === null) return;
    editor.chain().focus().setLink({ href }).run();
  };

  return (
    // the surrounding column owns the scrolling
    <div>
      <BubbleMenu
        editor={editor}
        className="flex items-center gap-0.5 rounded-xl border border-fd-border bg-fd-popover p-1 text-fd-popover-foreground shadow-lg"
        // a selection inside a code block is code, not prose
        shouldShow={({ editor: instance, from, to }) =>
          from !== to && !instance.isActive('codeBlock')
        }
      >
        <BubbleButton
          active={editor.isActive('bold')}
          title={t.bold}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="size-4" />
        </BubbleButton>
        <BubbleButton
          active={editor.isActive('italic')}
          title={t.italic}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="size-4" />
        </BubbleButton>
        <BubbleButton
          active={editor.isActive('strike')}
          title={t.strikethrough}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <Strikethrough className="size-4" />
        </BubbleButton>
        <BubbleButton
          active={editor.isActive('code')}
          title={t.inlineCode}
          onClick={() => editor.chain().focus().toggleCode().run()}
        >
          <Code className="size-4" />
        </BubbleButton>
        <BubbleButton active={editor.isActive('link')} title={t.link} onClick={toggleLink}>
          {editor.isActive('link') ? (
            <Link2Off className="size-4" />
          ) : (
            <Link2 className="size-4" />
          )}
        </BubbleButton>
      </BubbleMenu>

      <EditorContent
        editor={editor}
        className="fd-ed-canvas prose max-w-none py-8"
      />
    </div>
  );
}

function BubbleButton({
  children,
  title,
  onClick,
  active,
}: {
  children: React.ReactNode;
  title: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        'rounded-lg p-1.5 text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground',
        active && 'bg-fd-primary/10 text-fd-primary',
      )}
    >
      {children}
    </button>
  );
}
