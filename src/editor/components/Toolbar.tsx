'use client';

import { askText, showMessage } from './dialogs';
import { Select } from './Select';
import type { Editor } from '@tiptap/core';
import { useEditorState } from '@tiptap/react';
import {
  Bold,
  Code,
  Image as ImageIcon,
  Italic,
  Link2,
  Link2Off,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Strikethrough,
  Underline,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { api } from '../api';
import { useStrings } from '../strings';

const BLOCK_VALUES = ['paragraph', 'h1', 'h2', 'h3', 'h4'] as const;

type BlockValue = (typeof BLOCK_VALUES)[number];

function currentBlock(editor: Editor): BlockValue {
  for (const level of [1, 2, 3, 4] as const) {
    if (editor.isActive('heading', { level })) return `h${level}` as BlockValue;
  }
  return 'paragraph';
}

export function Toolbar({ editor }: { editor: Editor }) {
  const strings = useStrings();
  const t = strings.toolbar;
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const blockOptions = BLOCK_VALUES.map((value) => ({
    value,
    label: value === 'paragraph' ? t.paragraph : t.heading(Number(value.slice(1))),
  }));

  // The shell re-renders on `dirty`, which flips true on the first edit and
  // then never changes -- so every `isActive` below froze after one keystroke
  // and the toolbar stopped reflecting where the caret was. This subscribes
  // to the editor itself, and only re-renders when one of these flips.
  const active = useEditorState({
    editor,
    selector: ({ editor: instance }) => ({
      block: currentBlock(instance),
      bold: instance.isActive('bold'),
      italic: instance.isActive('italic'),
      strike: instance.isActive('strike'),
      underline: instance.isActive('underline'),
      code: instance.isActive('code'),
      link: instance.isActive('link'),
      bulletList: instance.isActive('bulletList'),
      orderedList: instance.isActive('orderedList'),
      taskList: instance.isActive('taskList'),
      blockquote: instance.isActive('blockquote'),
    }),
  });

  const setBlock = (value: BlockValue) => {
    if (value === 'paragraph') {
      editor.chain().focus().setNode('paragraph').run();
      return;
    }
    const level = Number(value.slice(1)) as 1 | 2 | 3 | 4;
    editor.chain().focus().setNode('heading', { level }).run();
  };

  const toggleLink = async () => {
    if (editor.isActive('link')) {
      editor.chain().focus().unsetLink().run();
      return;
    }

    const previous = String(editor.getAttributes('link').href ?? '');
    const href = await askText({
      title: t.link,
      label: t.linkTarget,
      initial: previous || '/docs',
      confirmLabel: t.link,
    });
    if (href === null) return;

    editor.chain().focus().setLink({ href }).run();
  };

  const pickImage = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const { src } = await api.upload(file);
      editor.chain().focus().setImage({ src, alt: file.name }).run();
    } catch (error) {
      void showMessage({
        title: t.uploadFailed,
        message: error instanceof Error ? error.message : t.uploadFailedBody,
      });
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  return (
    // `min-h-11` rather than padding: the sidebar header next to it is the
    // same height, and matching two bars by tuning their padding only holds
    // until one of their controls changes size.
    //
    // Solid rather than translucent: `backdrop-filter` creates a stacking
    // context, which would trap the block dropdown inside this bar.
    <div className="flex min-h-11 flex-wrap items-center gap-1 border-b border-fd-border bg-fd-background px-3 py-1.5">
      <Select
        value={active.block}
        options={blockOptions}
        onChange={setBlock}
        label={t.blockType}
        className="w-36"
      />

      <Divider />

      <ToolButton
        active={active.bold}
        title={t.bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold className="size-4" />
      </ToolButton>
      <ToolButton
        active={active.italic}
        title={t.italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic className="size-4" />
      </ToolButton>
      <ToolButton
        active={active.strike}
        title={t.strikethrough}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <Strikethrough className="size-4" />
      </ToolButton>
      <ToolButton
        active={active.underline}
        title={t.underline}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <Underline className="size-4" />
      </ToolButton>
      <ToolButton
        active={active.code}
        title={t.inlineCode}
        onClick={() => editor.chain().focus().toggleCode().run()}
      >
        <Code className="size-4" />
      </ToolButton>
      <ToolButton active={active.link} title={t.link} onClick={toggleLink}>
        {active.link ? <Link2Off className="size-4" /> : <Link2 className="size-4" />}
      </ToolButton>

      <Divider />

      <ToolButton
        active={active.bulletList}
        title={t.bulletList}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List className="size-4" />
      </ToolButton>
      <ToolButton
        active={active.orderedList}
        title={t.numberedList}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="size-4" />
      </ToolButton>
      <ToolButton
        active={active.taskList}
        title={t.taskList}
        onClick={() => editor.chain().focus().toggleTaskList().run()}
      >
        <ListChecks className="size-4" />
      </ToolButton>
      <ToolButton
        active={active.blockquote}
        title={t.quote}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <Quote className="size-4" />
      </ToolButton>
      <ToolButton
        title={t.divider}
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
      >
        <Minus className="size-4" />
      </ToolButton>

      <Divider />

      <ToolButton
        title={uploading ? t.uploading : t.image}
        onClick={() => fileInput.current?.click()}
      >
        <ImageIcon className={cn('size-4', uploading && 'animate-pulse')} />
      </ToolButton>
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp,image/avif,image/svg+xml"
        hidden
        onChange={(event) => void pickImage(event.target.files?.[0])}
      />

      <span className="ms-auto hidden text-xs text-fd-muted-foreground sm:inline">
        {strings.editor.pressKey}{' '}
        <kbd className="rounded border border-fd-border px-1">/</kbd>{' '}
        {strings.editor.blocksHint}
      </span>
    </div>
  );
}

function Divider() {
  return <span className="mx-1 h-5 w-px bg-fd-border" />;
}

function ToolButton({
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
        'rounded-md p-1.5 text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground',
        active && 'bg-fd-primary/10 text-fd-primary',
      )}
    >
      {children}
    </button>
  );
}
