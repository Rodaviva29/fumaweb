'use client';

import { askText, showMessage } from './dialogs';
import { Select } from './Select';
import type { Editor } from '@tiptap/core';
import { useEditorState } from '@tiptap/react';
import {
  Baseline,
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
  TextAlignCenter,
  TextAlignEnd,
  TextAlignJustify,
  TextAlignStart,
  Underline,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { COLOR_PRESETS, safeColor, type TextAlign } from '@/lib/text-style';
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
      underlineColor: String(instance.getAttributes('underline').color ?? ''),
      textColor: String(instance.getAttributes('textColor').color ?? ''),
      align: String(
        instance.getAttributes('paragraph').textAlign ??
          instance.getAttributes('heading').textAlign ??
          'left',
      ),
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

  // Alignment belongs to the block the caret is in, whichever kind it is; the
  // one that is not there simply ignores the update. Left is the absence of
  // an alignment rather than a value, so it clears the attribute.
  const setAlign = (align: TextAlign) => {
    const textAlign = align === 'left' ? null : align;
    editor
      .chain()
      .focus()
      .updateAttributes('paragraph', { textAlign })
      .updateAttributes('heading', { textAlign })
      .run();
  };

  const setTextColor = (color: string | null) => {
    if (color) editor.chain().focus().setMark('textColor', { color }).run();
    else editor.chain().focus().unsetMark('textColor').run();
  };

  // Choosing a colour underlines the selection in it; removing the colour
  // leaves the underline, which has its own button to take off.
  const setUnderlineColor = (color: string | null) => {
    editor.chain().focus().setMark('underline', { color }).run();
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
      <ColorMenu
        title={t.underlineColor}
        value={active.underlineColor}
        onChange={setUnderlineColor}
        icon={<Underline className="size-4" />}
      />
      <ColorMenu
        title={t.textColor}
        value={active.textColor}
        onChange={setTextColor}
        icon={<Baseline className="size-4" />}
      />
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
        active={active.align === 'left'}
        title={t.alignLeft}
        onClick={() => setAlign('left')}
      >
        <TextAlignStart className="size-4" />
      </ToolButton>
      <ToolButton
        active={active.align === 'center'}
        title={t.alignCenter}
        onClick={() => setAlign('center')}
      >
        <TextAlignCenter className="size-4" />
      </ToolButton>
      <ToolButton
        active={active.align === 'right'}
        title={t.alignRight}
        onClick={() => setAlign('right')}
      >
        <TextAlignEnd className="size-4" />
      </ToolButton>
      <ToolButton
        active={active.align === 'justify'}
        title={t.alignJustify}
        onClick={() => setAlign('justify')}
      >
        <TextAlignJustify className="size-4" />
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

/**
 * A toolbar button that opens a palette: swatches, a field for any other
 * colour, and a way to take the colour off again.
 *
 * The button wears the current colour as a bar under its icon, so the bar
 * says what the selection has without the palette being opened. Everything
 * in the panel but the text field refuses focus -- `preventDefault` on
 * mousedown -- so picking a swatch leaves the selection in the document
 * exactly where it was, which is what the colour is about to be applied to.
 */
function ColorMenu({
  title,
  value,
  onChange,
  icon,
}: {
  title: string;
  /** The colour at the caret, or '' for none. */
  value: string;
  onChange: (color: string | null) => void;
  icon: React.ReactNode;
}) {
  const t = useStrings().toolbar;
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    setCustom(value);

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onEscape);
    };
    // `value` is read once, when the panel opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const choose = (color: string | null) => {
    setOpen(false);
    onChange(color);
  };

  const typed = safeColor(custom);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        title={title}
        aria-label={title}
        aria-haspopup="dialog"
        aria-expanded={open}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          'flex flex-col items-center rounded-md px-1.5 pt-1 pb-0.5 text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground',
          (open || value) && 'text-fd-foreground',
        )}
      >
        {icon}
        <span
          aria-hidden
          className="mt-0.5 h-0.5 w-4 rounded-full"
          style={{ background: safeColor(value) ?? 'var(--color-fd-border)' }}
        />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={title}
          // above block chrome (z-20), below the dialogs (z-50)
          className="absolute start-0 z-40 mt-1 w-52 rounded-xl border border-fd-border bg-fd-popover p-2 text-fd-popover-foreground shadow-lg"
        >
          <div className="grid grid-cols-9 gap-1">
            {COLOR_PRESETS.map((color) => (
              <button
                key={color}
                type="button"
                title={color}
                aria-label={color}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(color)}
                className={cn(
                  'size-5 rounded-md ring-1 ring-black/10',
                  color === value && 'outline-2 outline-offset-1 outline-fd-primary',
                )}
                style={{ background: color }}
              />
            ))}
          </div>

          <div className="mt-2 flex items-center gap-1">
            <input
              value={custom}
              onChange={(event) => setCustom(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                if (typed) choose(typed);
              }}
              placeholder="#2563eb"
              aria-label={t.customColor}
              title={t.customColor}
              spellCheck={false}
              className="w-full min-w-0 rounded-md border border-fd-border bg-fd-background px-2 py-1 font-mono text-xs outline-none focus:border-fd-primary/50"
            />
            <button
              type="button"
              disabled={!typed}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => typed && choose(typed)}
              className="shrink-0 rounded-md border border-fd-border px-2 py-1 text-xs hover:bg-fd-accent disabled:opacity-40"
            >
              {t.applyColor}
            </button>
          </div>

          {value ? (
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(null)}
              className="mt-2 flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-xs text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground"
            >
              <X className="size-3.5" />
              {t.removeColor}
            </button>
          ) : null}
        </div>
      ) : null}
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
