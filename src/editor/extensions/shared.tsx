'use client';

import type { Attribute } from '@tiptap/core';
import { NodeViewWrapper } from '@tiptap/react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * An attribute whose value is a structured object (`['a','b']`, `{ expr }`,
 * a TypeTable definition...). ProseMirror only round-trips attributes through
 * the DOM for copy/paste, so we encode those as JSON on a data attribute.
 */
export function jsonAttribute(name: string, defaultValue: unknown = null): Attribute {
  const dataName = `data-${name.toLowerCase()}`;

  return {
    default: defaultValue,
    parseHTML: (element) => {
      const raw = element.getAttribute(dataName);
      if (raw === null) return defaultValue;
      try {
        return JSON.parse(raw);
      } catch {
        return defaultValue;
      }
    },
    renderHTML: (attributes) => {
      const value = attributes[name];
      if (value === null || value === undefined) return {};
      return { [dataName]: JSON.stringify(value) };
    },
  };
}

/** A plain string/boolean attribute stored on a data attribute. */
export function dataAttribute(name: string, defaultValue: unknown = null): Attribute {
  const dataName = `data-${name.toLowerCase()}`;

  return {
    default: defaultValue,
    parseHTML: (element) => element.getAttribute(dataName) ?? defaultValue,
    renderHTML: (attributes) => {
      const value = attributes[name];
      if (value === null || value === undefined || value === '') return {};
      return { [dataName]: String(value) };
    },
  };
}

export interface BlockFrameProps {
  /** Component name shown in the hover chrome, e.g. `Callout`. */
  label: string;
  selected?: boolean;
  /** Buttons rendered on the right of the chrome bar. */
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
  /** Set for nodes with no editable content, so clicks select the node. */
  atom?: boolean;
  /**
   * `container` names itself in a pill above its top-right corner.
   *
   * `child` is for a row inside a container -- a Step in Steps, a Card in
   * Cards -- and shows only its actions, inside its own right edge. Repeating
   * the parent's name once per row says nothing the container has not already
   * said, and stacking a label per nesting level is what made a Steps block
   * read as a pile of chips.
   */
  variant?: 'container' | 'child';
}

/**
 * Shared chrome for every component block: a floating label that names the
 * component, inline actions, and a selection ring. Keeping it in one place is
 * what makes the different blocks feel like one editor.
 */
export function BlockFrame({
  label,
  selected,
  actions,
  className,
  children,
  atom,
  variant = 'container',
}: BlockFrameProps) {
  const isChild = variant === 'child';

  return (
    <NodeViewWrapper
      className={cn(
        'fd-ed-block group/block relative my-4 rounded-xl transition-colors',
        'outline-2 outline-offset-2 outline-transparent',
        selected && 'outline-fd-primary/60',
        className,
      )}
      data-block={label}
      {...(atom ? { 'data-atom': 'true' } : {})}
    >
      <div
        className={cn(
          // Visibility is in CSS, not `group-hover`: a Tailwind group matches
          // any ancestor, so hovering one Step revealed the Steps chrome and
          // every sibling's chrome at once. See `.fd-ed-chrome` in global.css.
          'fd-ed-chrome pointer-events-none absolute z-20 flex items-center opacity-0 transition-opacity',
          'focus-within:pointer-events-auto focus-within:opacity-100',
          selected && 'pointer-events-auto opacity-100',
          isChild
            ? // inside its own row, at the right -- the left belongs to step
              // numbers and list markers
              'top-1 right-1 gap-0.5'
            : // one pill above the top-right corner, clear of the content
              'fd-ed-chrome-pill -top-3 right-3 gap-0.5 rounded-lg border border-fd-border bg-fd-card p-0.5 shadow-xs',
        )}
        contentEditable={false}
      >
        {isChild ? null : (
          <span className="px-1 font-mono text-[10px] leading-none text-fd-muted-foreground">
            {label}
          </span>
        )}
        {actions}
      </div>
      {children}
    </NodeViewWrapper>
  );
}

/** Compact button used inside block chrome and inline toolbars. */
export function ChromeButton({
  children,
  onClick,
  title,
  danger,
}: {
  children: ReactNode;
  onClick: () => void;
  title: string;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      // keep the editor selection intact when the chrome is clicked
      onMouseDown={(event) => event.preventDefault()}
      className={cn(
        'flex size-5 items-center justify-center rounded-md border border-fd-border bg-fd-card text-fd-muted-foreground shadow-xs',
        'hover:bg-fd-accent hover:text-fd-accent-foreground',
        danger && 'hover:border-fd-error/40 hover:text-fd-error',
      )}
    >
      {children}
    </button>
  );
}

/**
 * A small text field used for attributes edited directly on the block
 * (a card title, a tab label, a file name).
 */
export function InlineField({
  value,
  onChange,
  placeholder,
  className,
  monospace,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  monospace?: boolean;
}) {
  return (
    <input
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      contentEditable={false}
      className={cn(
        'w-full min-w-0 rounded-md border border-transparent bg-transparent px-1 py-0.5 outline-none',
        'hover:border-fd-border focus:border-fd-primary/50 focus:bg-fd-background',
        'placeholder:text-fd-muted-foreground/60',
        monospace && 'font-mono text-xs',
        className,
      )}
    />
  );
}
