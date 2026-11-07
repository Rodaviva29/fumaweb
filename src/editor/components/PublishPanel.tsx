'use client';

import { ExternalLink, Eye, EyeOff, Loader2, Search, SquarePen, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import type { TreeEntry } from '../api';
import { useEditorStore } from '../store';
import { useStrings } from '../strings';
import { Checkbox } from './Checkbox';
import { askConfirm } from './dialogs';

/**
 * Every page in one flat list, with what the site does with it.
 *
 * The sidebar answers "where does this page sit"; this answers "what is
 * actually published", which a tree cannot: the drafts are scattered through
 * it and a page's state is a badge you have to go looking for. Flat, and
 * filterable by state, the question takes one glance -- and once the pages
 * are in front of you, changing a batch of them is a tick and a button
 * rather than opening twelve pages in turn.
 */

type Filter = 'all' | 'published' | 'drafts';

const FILTERS: Filter[] = ['all', 'published', 'drafts'];

interface Row {
  path: string;
  title: string;
  /** Titles of the folders above it: the context a flat list loses. */
  trail: string[];
  draft: boolean;
  url?: string;
}

function flatten(entries: TreeEntry[], trail: string[] = []): Row[] {
  return entries.flatMap((entry) =>
    entry.kind === 'page'
      ? [
          {
            path: entry.path,
            title: entry.title,
            trail,
            draft: entry.draft === true,
            url: entry.url,
          },
        ]
      : flatten(entry.children ?? [], [...trail, entry.title]),
  );
}

export function PublishPanel({ onClose }: { onClose: () => void }) {
  const strings = useStrings();
  const t = strings.publish;

  const tree = useEditorStore((state) => state.tree);
  const includeDrafts = useEditorStore(
    (state) => state.siteConfig?.publishing.includeDrafts === true,
  );

  const rows = useMemo(() => flatten(tree), [tree]);

  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set<string>());
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  /** Where the last click landed, so a shift-click can fill the gap. */
  const anchor = useRef<number | null>(null);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return rows.filter((row) => {
      if (filter === 'published' && row.draft) return false;
      if (filter === 'drafts' && !row.draft) return false;
      if (!needle) return true;

      // the folder trail is searchable too, so typing a section's name is a
      // way to reach everything in it at once
      return `${row.title} ${row.path} ${row.trail.join(' ')}`.toLowerCase().includes(needle);
    });
  }, [rows, filter, query]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // a page can be renamed or deleted from the sidebar while this is open; a
  // tick left behind would send a path the server no longer knows
  useEffect(() => {
    const paths = new Set(rows.map((row) => row.path));

    setSelected((current) => {
      const kept = [...current].filter((path) => paths.has(path));
      return kept.length === current.size ? current : new Set(kept);
    });
  }, [rows]);

  const draftCount = rows.filter((row) => row.draft).length;
  const selectedRows = rows.filter((row) => selected.has(row.path));
  const toPublish = selectedRows.filter((row) => row.draft).map((row) => row.path);
  const toUnpublish = selectedRows.filter((row) => !row.draft).map((row) => row.path);

  const put = (paths: string[], on: boolean) => {
    const next = new Set(selected);
    for (const path of paths) {
      if (on) next.add(path);
      else next.delete(path);
    }

    setSelected(next);
    setFeedback(null);
  };

  const click = (index: number, shift: boolean) => {
    const row = shown[index];
    if (!row) return;

    const on = !selected.has(row.path);
    const from = shift && anchor.current !== null ? anchor.current : index;
    const span = shown.slice(Math.min(from, index), Math.max(from, index) + 1);

    anchor.current = index;
    put(
      span.map((item) => item.path),
      on,
    );
  };

  const allShownSelected = shown.length > 0 && shown.every((row) => selected.has(row.path));

  const apply = async (published: boolean) => {
    const paths = published ? toPublish : toUnpublish;
    if (paths.length === 0) return;

    const ok = await askConfirm({
      title: published ? t.confirmPublishTitle : t.confirmUnpublishTitle,
      message: published ? t.confirmPublish(paths.length) : t.confirmUnpublish(paths.length),
      confirmLabel: published ? t.publishSelected : t.unpublishSelected,
    });
    if (!ok) return;

    setBusy(true);
    setFeedback(null);

    try {
      const result = await useEditorStore.getState().setPublishedMany(paths, published);
      // the request itself failed, and the shell is already showing why
      if (!result) return;

      setFeedback(
        [
          result.updated.length > 0 ? t.done(result.updated.length) : null,
          result.updated.length === 0 && result.unchanged.length > 0 ? t.noChange : null,
          result.failed.length > 0 ? t.someFailed(result.failed.length) : null,
        ]
          .filter(Boolean)
          .join(' '),
      );

      // what went through is no longer what was asked for, so the ticks go
      // with it; anything that failed stays ticked, ready to try again
      const done = new Set(result.updated);
      setSelected((current) => new Set([...current].filter((path) => !done.has(path))));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {/* a fixed height, like the other two panels: the list scrolls inside
          it, so filtering does not make the dialog jump about */}
      <div
        role="dialog"
        aria-label={t.title}
        className="flex h-[min(85vh,40rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-fd-border bg-fd-background shadow-xl"
      >
        <header className="flex items-center gap-2 border-b border-fd-border px-5 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">{t.title}</h2>
            <p className="truncate text-xs text-fd-muted-foreground">
              {rows.length === 0 ? t.subtitle : t.counts(rows.length - draftCount, draftCount)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            title={strings.editor.close}
            className="rounded-md p-1 text-fd-muted-foreground hover:bg-fd-accent"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="flex flex-wrap items-center gap-2 border-b border-fd-border px-5 py-2.5">
          <label className="relative flex min-w-48 flex-1 items-center">
            <Search className="pointer-events-none absolute start-2.5 size-3.5 text-fd-muted-foreground" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t.search}
              aria-label={t.search}
              className="w-full rounded-lg border border-fd-border bg-fd-background py-1.5 pe-2.5 ps-8 text-sm outline-none focus:border-fd-primary/50"
            />
          </label>

          <div className="flex items-center gap-0.5 rounded-lg border border-fd-border p-0.5">
            {FILTERS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs transition-colors',
                  filter === id
                    ? 'bg-fd-primary/10 font-medium text-fd-primary'
                    : 'text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground',
                )}
              >
                {id === 'all' ? t.all : id === 'published' ? t.publishedOnly : t.draftsOnly}
              </button>
            ))}
          </div>
        </div>

        {shown.length > 0 ? (
          <div className="flex items-center gap-2 border-b border-fd-border bg-fd-muted/30 px-5 py-2 text-xs text-fd-muted-foreground">
            <Checkbox
              checked={allShownSelected}
              aria-label={t.selectShown}
              onChange={(on) => {
                anchor.current = null;
                put(
                  shown.map((row) => row.path),
                  on,
                );
              }}
            />
            <span className="flex-1">{t.selectShown}</span>
            <span>{t.selected(selectedRows.length)}</span>
          </div>
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-fd-muted-foreground">{t.noPages}</p>
          ) : shown.length === 0 ? (
            <p className="p-6 text-center text-sm text-fd-muted-foreground">{t.empty}</p>
          ) : (
            <ul className="flex flex-col">
              {shown.map((row, index) => {
                const ticked = selected.has(row.path);

                return (
                  <li
                    key={row.path}
                    className={cn(
                      'group/row flex items-center gap-2 rounded-lg px-2 py-1.5',
                      ticked ? 'bg-fd-primary/5' : 'hover:bg-fd-accent/50',
                    )}
                  >
                    <Checkbox
                      checked={ticked}
                      aria-label={t.selectRow(row.title)}
                      onChange={(on) => {
                        anchor.current = index;
                        put([row.path], on);
                      }}
                    />

                    {/* the row itself selects, so a long list is read down
                        and shift-clicked rather than aimed at a dozen small
                        boxes */}
                    <button
                      type="button"
                      onClick={(event) => click(index, event.shiftKey)}
                      className="min-w-0 flex-1 text-start"
                    >
                      <span className="block truncate text-sm">{row.title}</span>
                      <span className="block truncate text-[11px] text-fd-muted-foreground">
                        {[...row.trail, row.path].join(' / ')}
                      </span>
                    </button>

                    <span
                      className={cn(
                        'flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase',
                        row.draft
                          ? 'bg-fd-warning/15 text-fd-warning'
                          : 'bg-fd-success/15 text-fd-success',
                      )}
                    >
                      {row.draft ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                      {row.draft ? t.statusDraft : t.statusPublished}
                    </span>

                    <span className="flex shrink-0 items-center opacity-0 transition-opacity group-hover/row:opacity-100 focus-within:opacity-100">
                      <button
                        type="button"
                        title={t.openPage}
                        aria-label={t.openPage}
                        onClick={() => {
                          void useEditorStore.getState().open(row.path);
                          onClose();
                        }}
                        className="rounded-sm p-1 text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground"
                      >
                        <SquarePen className="size-3.5" />
                      </button>

                      {row.url && !row.draft ? (
                        <a
                          href={row.url}
                          target="_blank"
                          rel="noreferrer"
                          title={strings.editor.view}
                          aria-label={strings.editor.view}
                          className="rounded-sm p-1 text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground"
                        >
                          <ExternalLink className="size-3.5" />
                        </a>
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {includeDrafts ? (
          <p className="border-t border-fd-border bg-fd-warning/10 px-5 py-2 text-xs text-fd-warning">
            {t.draftsIncludedNote}
          </p>
        ) : null}

        <footer className="flex items-center gap-2 border-t border-fd-border px-5 py-3">
          <span className="min-w-0 flex-1 text-xs text-fd-muted-foreground">
            {feedback ?? (selectedRows.length === 0 ? t.pickSome : t.selected(selectedRows.length))}
          </span>

          <button
            type="button"
            onClick={() => void apply(false)}
            disabled={busy || toUnpublish.length === 0}
            className="flex items-center gap-1.5 rounded-lg border border-fd-border px-3 py-1.5 text-sm hover:bg-fd-accent disabled:opacity-50 disabled:hover:bg-transparent"
          >
            <EyeOff className="size-3.5" />
            {t.unpublishSelected}
            {toUnpublish.length > 0 ? <Count value={toUnpublish.length} /> : null}
          </button>

          <button
            type="button"
            onClick={() => void apply(true)}
            disabled={busy || toPublish.length === 0}
            className="flex items-center gap-1.5 rounded-lg bg-fd-primary px-3 py-1.5 text-sm font-medium text-fd-primary-foreground disabled:opacity-50"
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Eye className="size-3.5" />}
            {t.publishSelected}
            {toPublish.length > 0 ? <Count value={toPublish.length} /> : null}
          </button>
        </footer>
      </div>
    </div>
  );
}

function Count({ value }: { value: number }) {
  return <span className="rounded bg-current/15 px-1 text-[11px] tabular-nums">{value}</span>;
}
