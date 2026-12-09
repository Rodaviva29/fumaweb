'use client';

import { Loader2, RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { api, type Version } from '../api';
import { collapse, diffLines, summarise, type DiffLine } from '../diff';
import { useEditorStore } from '../store';
import { useLocale, useStrings } from '../strings';
import { askConfirm } from './dialogs';

/**
 * "3 minutes ago", falling back to a date once that stops being useful.
 *
 * `Intl` does the counting as well as the wording: it knows that Portuguese
 * puts the "há" in front and which plural a number takes, which a dictionary
 * of English sentences with a number dropped into them never would.
 */
export function ago(timestamp: number, locale: string, justNow: string): string {
  const seconds = Math.round((Date.now() - timestamp) / 1000);
  if (seconds < 60) return justNow;

  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return relative.format(-minutes, 'minute');

  const hours = Math.round(minutes / 60);
  if (hours < 24) return relative.format(-hours, 'hour');

  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp);
}

/**
 * The versions of the open page, and a way back to one.
 *
 * A version is shown as a diff against the page as it stands, not as a wall
 * of MDX: the question being asked is "what would restoring this change?",
 * and a copy of the file does not answer it.
 */
export function HistoryPanel({ path, onClose }: { path: string; onClose: () => void }) {
  const strings = useStrings();
  const t = strings.history;
  const locale = useLocale();
  const when = (timestamp: number) => ago(timestamp, locale, t.justNow);

  const reasonLabel: Record<Version['reason'], string> = {
    save: t.reasonSave,
    restore: t.reasonRestore,
    delete: t.reasonDelete,
  };

  const [versions, setVersions] = useState<Version[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [diff, setDiff] = useState<DiffLine[] | null>(null);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    void api
      .versions(path)
      .then((data) => {
        if (cancelled) return;
        setVersions(data.versions);
        setSelected(data.versions[0]?.id ?? null);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : t.loadFailed);
      });

    return () => {
      cancelled = true;
    };
  }, [path, t.loadFailed]);

  useEffect(() => {
    if (!selected) {
      setDiff(null);
      return;
    }

    let cancelled = false;
    setLoadingDiff(true);
    void api
      .version(path, selected)
      .then((data) => {
        if (cancelled) return;
        // old on the left, the page as it stands on the right
        setDiff(diffLines(data.content, data.current ?? ''));
      })
      .catch(() => {
        if (!cancelled) setDiff(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDiff(false);
      });

    return () => {
      cancelled = true;
    };
  }, [path, selected]);

  const restore = async () => {
    if (!selected) return;

    const version = versions?.find((entry) => entry.id === selected);
    const ok = await askConfirm({
      title: t.confirmTitle,
      message: t.confirmMessage(version ? when(version.savedAt) : t.confirmFallback),
      confirmLabel: strings.editor.restore,
    });
    if (!ok) return;

    setRestoring(true);
    try {
      await api.restore(path, selected);
      // reload the page from disk so the canvas shows what was written
      await useEditorStore.getState().reload();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.restoreFailed);
    } finally {
      setRestoring(false);
    }
  };

  const summary = diff ? summarise(diff) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {/* centred, like the settings panel: both are fixed-height, so an
          offset from the top only puts them off balance */}
      <div
        role="dialog"
        aria-label={strings.editor.history}
        className="flex h-[min(85vh,40rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-fd-border bg-fd-background shadow-xl"
      >
        <header className="flex items-center gap-2 border-b border-fd-border px-5 py-3">
          <h2 className="font-semibold">{strings.editor.history}</h2>
          <span className="flex-1 truncate font-mono text-xs text-fd-muted-foreground">{path}</span>
          <button
            type="button"
            onClick={onClose}
            title={strings.editor.close}
            className="rounded-md p-1 text-fd-muted-foreground hover:bg-fd-accent"
          >
            <X className="size-4" />
          </button>
        </header>

        {error ? (
          <p className="border-b border-fd-error/30 bg-fd-error/10 px-5 py-2 text-sm text-fd-error">
            {error}
          </p>
        ) : null}

        <div className="flex min-h-0 flex-1">
          <nav className="w-60 shrink-0 overflow-y-auto border-e border-fd-border bg-fd-muted/30 p-2">
            {versions === null ? (
              <p className="flex items-center justify-center p-6 text-fd-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
              </p>
            ) : versions.length === 0 ? (
              <p className="p-3 text-xs leading-relaxed text-fd-muted-foreground">{t.empty}</p>
            ) : (
              <ul className="flex flex-col gap-0.5">
                {versions.map((version) => (
                  <li key={version.id}>
                    <button
                      type="button"
                      onClick={() => setSelected(version.id)}
                      className={cn(
                        'w-full rounded-lg px-2.5 py-1.5 text-start transition-colors',
                        version.id === selected
                          ? 'bg-fd-primary/10 text-fd-primary'
                          : 'hover:bg-fd-accent hover:text-fd-accent-foreground',
                      )}
                    >
                      <span className="block text-sm">{when(version.savedAt)}</span>
                      <span
                        className={cn(
                          'block text-[11px]',
                          version.id === selected
                            ? 'text-fd-primary/80'
                            : 'text-fd-muted-foreground',
                        )}
                      >
                        {reasonLabel[version.reason]}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </nav>

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center gap-3 border-b border-fd-border px-4 py-2 text-xs">
              {summary ? (
                <>
                  <span className="text-fd-muted-foreground">
                    {summary.added === 0 && summary.removed === 0 ? t.noChange : t.would}
                  </span>
                  {summary.removed > 0 ? (
                    <span className="font-medium text-fd-success">
                      {t.bringBack(summary.removed)}
                    </span>
                  ) : null}
                  {summary.added > 0 ? (
                    <span className="font-medium text-fd-error">{t.drop(summary.added)}</span>
                  ) : null}
                </>
              ) : (
                <span className="text-fd-muted-foreground">{t.pick}</span>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-auto bg-fd-card/30 font-mono text-xs leading-relaxed">
              {loadingDiff ? (
                <p className="flex items-center justify-center p-10 text-fd-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                </p>
              ) : diff ? (
                <DiffView lines={diff} unchanged={t.unchanged} />
              ) : null}
            </div>
          </div>
        </div>

        <footer className="flex items-center gap-2 border-t border-fd-border px-5 py-3">
          <span className="flex-1 text-xs text-fd-muted-foreground">{t.undoNote}</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-sm hover:bg-fd-accent"
          >
            {strings.editor.close}
          </button>
          <button
            type="button"
            onClick={() => void restore()}
            disabled={!selected || restoring}
            className="flex items-center gap-1.5 rounded-lg bg-fd-primary px-3 py-1.5 text-sm font-medium text-fd-primary-foreground disabled:opacity-50"
          >
            {restoring ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RotateCcw className="size-3.5" />
            )}
            {strings.editor.restore}
          </button>
        </footer>
      </div>
    </div>
  );
}

function DiffView({
  lines,
  unchanged,
}: {
  lines: DiffLine[];
  unchanged: (count: number) => string;
}) {
  const rows = collapse(lines, 3);

  return (
    <table className="w-full border-collapse">
      <tbody>
        {rows.map((row, index) =>
          row.kind === 'gap' ? (
            <tr key={`gap-${index}`}>
              <td colSpan={2} className="px-4 py-1 text-center text-fd-muted-foreground/60">
                ··· {unchanged(row.count)} ···
              </td>
            </tr>
          ) : (
            <tr
              key={index}
              className={cn(
                row.kind === 'removed' && 'bg-fd-diff-add',
                row.kind === 'added' && 'bg-fd-diff-remove',
              )}
            >
              <td className="w-10 shrink-0 select-none px-2 text-end align-top text-fd-muted-foreground/60">
                {row.kind === 'removed' ? '+' : row.kind === 'added' ? '−' : ''}
              </td>
              <td className="py-px pe-4 align-top break-all whitespace-pre-wrap">
                {row.text || ' '}
              </td>
            </tr>
          ),
        )}
      </tbody>
    </table>
  );
}
