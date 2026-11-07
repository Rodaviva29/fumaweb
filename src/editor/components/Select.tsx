'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/cn';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

/**
 * A dropdown drawn by the app rather than by the operating system.
 *
 * A native `<select>` cannot be styled where it matters: the open list is
 * painted by the platform, so it arrived in the system font with a system
 * highlight, next to fields that look nothing like it.
 *
 * Two details this has to get right in an editor toolbar:
 *
 * - **It must not steal the selection.** Opening it with the pointer calls
 *   `preventDefault` on mousedown, so the caret stays where it was and the
 *   command still applies to the text you had selected.
 * - **It must still work from the keyboard**, which a `<div>` with a click
 *   handler would not: the trigger is a real button and the list is
 *   arrow-navigable, with Enter to choose and Escape to close.
 */
export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  /** `aria-label` for the trigger. */
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const current = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;

    setHighlighted(Math.max(0, options.findIndex((option) => option.value === value)));

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };

    // Opening with the pointer deliberately leaves focus in the editor, so a
    // handler on the trigger would never see this Escape.
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onEscape);
    };
  }, [open, options, value]);

  const choose = (next: T) => {
    setOpen(false);
    onChange(next);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }

    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlighted((index) => (index + 1) % options.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlighted((index) => (index - 1 + options.length) % options.length);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const option = options[highlighted];
      if (option) choose(option.value);
    }
  };

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        // keep the editor's selection: the command applies to it
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={onKeyDown}
        className={cn(
          'flex h-7 w-full items-center gap-1.5 rounded-md border border-fd-border bg-fd-background px-2 text-sm outline-none transition-colors',
          'hover:bg-fd-accent/50',
          open ? 'border-fd-primary/50' : 'focus-visible:border-fd-primary/50',
        )}
      >
        <span className="flex-1 truncate text-start">{current?.label}</span>
        <ChevronDown
          className={cn(
            'size-3.5 shrink-0 text-fd-muted-foreground transition-transform',
            open && 'rotate-180',
          )}
        />
      </button>

      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          // above block chrome (z-20), below the dialogs (z-50)
          className="absolute z-40 mt-1 min-w-full overflow-hidden rounded-lg border border-fd-border bg-fd-popover p-1 text-fd-popover-foreground shadow-lg"
        >
          {options.map((option, index) => (
            <li key={option.value}>
              <button
                type="button"
                role="option"
                aria-selected={option.value === value}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setHighlighted(index)}
                onClick={() => choose(option.value)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md px-2 py-1 text-start text-sm whitespace-nowrap',
                  index === highlighted && 'bg-fd-accent text-fd-accent-foreground',
                )}
              >
                <Check
                  className={cn(
                    'size-3.5 shrink-0 text-fd-primary',
                    option.value === value ? 'opacity-100' : 'opacity-0',
                  )}
                />
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
