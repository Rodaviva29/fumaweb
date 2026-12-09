'use client';

import { Loader2, Search, Smile, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { editorStrings, useStrings } from '../strings';

interface IconResult {
  name: string;
  /** Server-rendered Lucide markup; never user input. */
  svg: string;
}

async function search(params: Record<string, string>): Promise<{ icons: IconResult[]; total: number }> {
  const query = new URLSearchParams(params).toString();
  const response = await fetch(`/api/editor/icons?${query}`);
  if (!response.ok) throw new Error(editorStrings().editor.iconsFailed);
  return response.json();
}

/**
 * Pick a Lucide icon by looking at it.
 *
 * The field used to be a text box you typed a name into, which meant knowing
 * the name and spelling it exactly; a wrong one failed silently at build time
 * with a warning nobody reads. The icons themselves are searched and drawn by
 * the server (`/api/editor/icons`), so picking one does not put two thousand
 * components into the editor bundle.
 */
export function IconPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string | undefined) => void;
}) {
  const t = useStrings().editor;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<IconResult[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [current, setCurrent] = useState<IconResult | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // the trigger draws the chosen icon, so it needs that one rendered too
  useEffect(() => {
    if (!value) {
      setCurrent(null);
      return;
    }

    let cancelled = false;
    void search({ name: value })
      .then((data) => {
        if (!cancelled) setCurrent(data.icons[0] ?? null);
      })
      .catch(() => {
        if (!cancelled) setCurrent(null);
      });

    return () => {
      cancelled = true;
    };
  }, [value]);

  useEffect(() => {
    if (!open) return;

    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', escape);
    inputRef.current?.focus();

    return () => {
      document.removeEventListener('pointerdown', close, true);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  // searching happens on the server; wait for a pause before asking
  useEffect(() => {
    if (!open) return;

    setLoading(true);
    const timer = window.setTimeout(() => {
      void search({ q: query, limit: '72' })
        .then((data) => {
          setResults(data.icons);
          setTotal(data.total);
        })
        .catch(() => {
          setResults([]);
          setTotal(0);
        })
        .finally(() => setLoading(false));
    }, 160);

    return () => window.clearTimeout(timer);
  }, [open, query]);

  return (
    <div ref={rootRef} className="relative">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-haspopup="dialog"
          aria-expanded={open}
          // the toolbar's colour buttons open dialogs too; this is the one
          // the smoke test means
          data-icon-picker=""
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2 rounded-md border border-fd-border bg-fd-background px-2 py-1 text-start outline-none transition-colors',
            'hover:bg-fd-accent/50',
            open && 'border-fd-primary/50',
          )}
        >
          {current ? (
            <span
              aria-hidden="true"
              className="grid size-5 shrink-0 place-items-center text-fd-muted-foreground [&_svg]:size-4"
              // server-rendered Lucide markup, not user input
              dangerouslySetInnerHTML={{ __html: current.svg }}
            />
          ) : (
            <span
              aria-hidden="true"
              className="grid size-5 shrink-0 place-items-center text-fd-muted-foreground"
            >
              <Smile className="size-4 opacity-60" />
            </span>
          )}
          <span
            className={cn(
              'truncate font-mono text-xs',
              value ? 'text-fd-foreground' : 'text-fd-muted-foreground',
            )}
          >
            {value || t.pickIcon}
          </span>
        </button>

        {value ? (
          <button
            type="button"
            title={t.removeIcon}
            onClick={() => onChange(undefined)}
            className="shrink-0 rounded-md p-1 text-fd-muted-foreground hover:text-fd-error"
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div
          role="dialog"
          aria-label={t.pickIcon}
          // above block chrome (z-20), below the dialogs (z-50)
          className="absolute z-40 mt-1 w-[19rem] rounded-xl border border-fd-border bg-fd-popover p-2 text-fd-popover-foreground shadow-lg"
        >
          <div className="flex items-center gap-2 rounded-lg border border-fd-border bg-fd-background px-2">
            <Search className="size-3.5 shrink-0 text-fd-muted-foreground" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t.searchIcons}
              className="w-full bg-transparent py-1.5 text-sm outline-none"
            />
            {loading ? <Loader2 className="size-3.5 shrink-0 animate-spin text-fd-muted-foreground" /> : null}
          </div>

          <div className="mt-2 grid max-h-56 grid-cols-8 gap-1 overflow-y-auto overscroll-contain">
            {results.map((icon) => (
              <button
                key={icon.name}
                type="button"
                title={icon.name}
                onClick={() => {
                  onChange(icon.name);
                  setOpen(false);
                }}
                className={cn(
                  'grid aspect-square place-items-center rounded-md text-fd-muted-foreground transition-colors [&_svg]:size-4',
                  icon.name === value
                    ? 'bg-fd-primary/15 text-fd-primary'
                    : 'hover:bg-fd-accent hover:text-fd-accent-foreground',
                )}
                dangerouslySetInnerHTML={{ __html: icon.svg }}
              />
            ))}
          </div>

          {!loading && results.length === 0 ? (
            <p className="px-1 py-3 text-center text-xs text-fd-muted-foreground">
              {t.noIconMatch(query)}
            </p>
          ) : null}

          {total > results.length ? (
            <p className="px-1 pt-2 text-center text-[11px] text-fd-muted-foreground">
              {t.iconsShown(results.length, total)}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
