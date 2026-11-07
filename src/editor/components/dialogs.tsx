'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { cn } from '@/lib/cn';
import { useStrings } from '../strings';

/**
 * In-app replacements for `window.prompt`, `confirm` and `alert`.
 *
 * The native ones are not available everywhere -- this app runs in contexts
 * where `prompt()` throws outright -- and even where they work they block the
 * event loop and cannot be styled or tested. These are promise-based, so a
 * caller still reads top to bottom:
 *
 *     const name = await askText({ title: 'Rename', initial: current });
 *     if (name === null) return;
 *
 * The queue lives outside React so non-component code (the editor store) can
 * ask a question too.
 */

interface TextOptions {
  title: string;
  label?: string;
  initial?: string;
  placeholder?: string;
  confirmLabel?: string;
  /** Shown under the field; a function gets the current value, so the caller
      can preview what will actually be written. */
  hint?: string | ((value: string) => string);
}

interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  danger?: boolean;
}

interface MessageOptions {
  title: string;
  message?: string;
}

type Request =
  | ({ id: number; kind: 'text'; resolve: (value: string | null) => void } & TextOptions)
  | ({ id: number; kind: 'confirm'; resolve: (value: boolean) => void } & ConfirmOptions)
  | ({ id: number; kind: 'message'; resolve: () => void } & MessageOptions);

let nextId = 1;
let current: Request | null = null;
const queue: Request[] = [];
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function enqueue(request: Request): void {
  queue.push(request);
  if (current === null) advance();
  else emit();
}

function advance(): void {
  current = queue.shift() ?? null;
  emit();
}

const store = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot: () => current,
  getServerSnapshot: () => null,
};

/** Ask for a line of text. Resolves `null` when dismissed. */
export function askText(options: TextOptions): Promise<string | null> {
  return new Promise((resolve) => {
    enqueue({ id: nextId++, kind: 'text', ...options, resolve });
  });
}

/** Ask a yes/no question. Resolves `false` when dismissed. */
export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    enqueue({ id: nextId++, kind: 'confirm', ...options, resolve });
  });
}

/** Tell the reader something. Resolves once acknowledged. */
export function showMessage(options: MessageOptions): Promise<void> {
  return new Promise((resolve) => {
    enqueue({ id: nextId++, kind: 'message', ...options, resolve: () => resolve() });
  });
}

/** Rendered once, near the root of the editor. */
export function DialogHost() {
  const request = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );

  if (!request) return null;

  // keyed so the text field resets between questions
  return <Dialog key={request.id} request={request} />;
}

function Dialog({ request }: { request: Request }) {
  const t = useStrings().editor;
  const [value, setValue] = useState(request.kind === 'text' ? (request.initial ?? '') : '');
  const inputRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (request.kind === 'text') {
      inputRef.current?.focus();
      // the whole name selected, so typing replaces it the way a rename should
      inputRef.current?.select();
    } else {
      confirmRef.current?.focus();
    }
  }, [request.kind]);

  const dismiss = () => {
    if (request.kind === 'text') request.resolve(null);
    else if (request.kind === 'confirm') request.resolve(false);
    else request.resolve();
    advance();
  };

  const accept = () => {
    if (request.kind === 'text') {
      const trimmed = value.trim();
      if (!trimmed) return; // nothing to submit; the field stays open
      request.resolve(trimmed);
    } else if (request.kind === 'confirm') {
      request.resolve(true);
    } else {
      request.resolve();
    }
    advance();
  };

  const isText = request.kind === 'text';
  const danger = request.kind === 'confirm' && request.danger === true;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-6 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          dismiss();
        }
      }}
    >
      <form
        role="dialog"
        aria-label={request.title}
        aria-modal="true"
        onSubmit={(event) => {
          event.preventDefault();
          accept();
        }}
        className="mt-24 w-full max-w-md overflow-hidden rounded-2xl border border-fd-border bg-fd-background shadow-xl"
      >
        <div className="space-y-3 p-5">
          <h2 className="font-semibold">{request.title}</h2>

          {!isText && request.message ? (
            <p className="text-sm text-fd-muted-foreground">{request.message}</p>
          ) : null}

          {isText ? (
            <label className="block space-y-1.5">
              {request.label ? (
                <span className="text-sm text-fd-muted-foreground">{request.label}</span>
              ) : null}
              <input
                ref={inputRef}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder={request.placeholder}
                className="w-full rounded-lg border border-fd-border bg-fd-card px-3 py-2 text-sm outline-none focus:border-fd-primary/50"
              />
            </label>
          ) : null}

          {isText && request.hint ? (
            <p className="font-mono text-xs text-fd-muted-foreground">
              {typeof request.hint === 'function' ? request.hint(value) : request.hint}
            </p>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-fd-border bg-fd-muted/40 px-5 py-3">
          {request.kind === 'message' ? null : (
            <button
              type="button"
              onClick={dismiss}
              className="rounded-lg border border-fd-border bg-fd-card px-3 py-1.5 text-sm hover:bg-fd-accent"
            >
              {t.cancel}
            </button>
          )}

          <button
            ref={confirmRef}
            type="submit"
            disabled={isText && !value.trim()}
            className={cn(
              'rounded-lg px-3 py-1.5 text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-50',
              danger
                ? 'bg-fd-error text-fd-background'
                : 'bg-fd-primary text-fd-primary-foreground',
            )}
          >
            {request.kind === 'message'
              ? t.ok
              : (request.confirmLabel ?? (isText ? t.save : t.confirm))}
          </button>
        </div>
      </form>
    </div>
  );
}
