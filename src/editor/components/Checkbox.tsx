'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * A checkbox drawn by the app rather than by the operating system.
 *
 * The real `<input>` is still there, just transparent and stretched over the
 * box: it keeps the semantics, the keyboard behaviour and the label
 * association that a `<div role="checkbox">` would have to reimplement, while
 * the square beside it is ours to style. `accent-color` could only tint the
 * native control, which kept its platform shape and sat oddly against the
 * rounded, bordered fields around it.
 */
export function Checkbox({
  checked,
  onChange,
  className,
  disabled,
  'aria-label': ariaLabel,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
  /** Shown as it is and not changeable: a box decided by another one. */
  disabled?: boolean;
  'aria-label'?: string;
}) {
  return (
    <span className={cn('relative inline-flex size-[1.125rem] shrink-0', className)}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.checked)}
        className="peer absolute inset-0 m-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none grid size-full place-items-center rounded-[0.3rem] border transition-colors',
          'border-fd-border bg-fd-background',
          'peer-hover:border-fd-primary/60',
          'peer-checked:border-fd-primary peer-checked:bg-fd-primary',
          // the tick is a child, not a sibling, so it needs the arbitrary
          // variant to follow the input's state
          'peer-checked:[&>svg]:scale-100',
          'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-fd-primary/60',
        )}
      >
        <Check
          className="size-3 scale-0 text-fd-primary-foreground transition-transform duration-100"
          strokeWidth={3}
        />
      </span>
    </span>
  );
}
