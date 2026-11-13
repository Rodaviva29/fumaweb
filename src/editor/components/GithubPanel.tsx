'use client';

import { CloudDownload, CloudUpload, Loader2, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { ApiError, api, type GithubChange, type GithubStatusResponse } from '../api';
import { useEditorStore } from '../store';
import { useStrings } from '../strings';
import { askConfirm } from './dialogs';

/**
 * The editor's copy against the repository: what Publish would send, what
 * GitHub has that is not here yet, and what changed on both sides.
 *
 * The list is what makes one commit for everything safe -- it is read before
 * the button is pressed, not discovered in the repository afterwards.
 */
export function GithubPanel({ onClose }: { onClose: () => void }) {
  const strings = useStrings();
  const t = strings.github;
  const loadTree = useEditorStore((state) => state.loadTree);
  const loadConfig = useEditorStore((state) => state.loadConfig);

  const [status, setStatus] = useState<GithubStatusResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<'status' | 'publish' | 'pull' | null>('status');
  const [feedback, setFeedback] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setBusy('status');
    setError(null);
    try {
      setStatus(await api.githubStatus());
    } catch (reason) {
      setError(reason instanceof ApiError || reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // what came down from GitHub changes the sidebar, and maybe the settings
  const reloadEditor = async (pulled: GithubChange[]) => {
    if (pulled.length === 0) return;
    await loadTree();
    if (pulled.some((change) => change.path === 'docs.config.json')) await loadConfig();
  };

  const run = async (kind: 'publish' | 'pull', action: () => Promise<string>) => {
    setBusy(kind);
    setError(null);
    setFeedback(null);
    try {
      setFeedback(await action());
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setBusy(null);
    }
  };

  const publish = (overwrite: boolean) =>
    run('publish', async () => {
      const result = await api.githubPublish(message, overwrite);
      await reloadEditor(result.pulled);
      setMessage('');
      return result.commit ? t.published(result.published.length, result.commit.slice(0, 7)) : t.nothingToPublish;
    });

  const pull = (takeTheirs: boolean) =>
    run('pull', async () => {
      const result = await api.githubPull(takeTheirs);
      await reloadEditor(result.pulled);
      return result.pulled.length > 0 ? t.pulled(result.pulled.length) : t.nothingToPull;
    });

  const ready = status?.configured === true ? status : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label={t.title}
        className="flex max-h-[min(85vh,40rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-fd-border bg-fd-background shadow-xl"
      >
        <header className="flex items-center gap-2 border-b border-fd-border px-5 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">{t.title}</h2>
            <p className="truncate font-mono text-xs text-fd-muted-foreground">
              {ready ? `${ready.repository}@${ready.branch} · ${ready.headCommit.slice(0, 7)}` : t.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={busy !== null}
            title={t.refresh}
            className="rounded-md p-1 text-fd-muted-foreground hover:bg-fd-accent disabled:opacity-40"
          >
            <RefreshCw className={cn('size-4', busy === 'status' && 'animate-spin')} />
          </button>
          <button
            type="button"
            onClick={onClose}
            title={strings.editor.close}
            className="rounded-md p-1 text-fd-muted-foreground hover:bg-fd-accent"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 text-sm">
          {error ? (
            <p className="mb-3 rounded-lg border border-fd-error/30 bg-fd-error/10 px-3 py-2 text-fd-error">{error}</p>
          ) : null}

          {status && !status.configured ? (
            <p className="text-fd-muted-foreground">{t.missing[status.missing]}</p>
          ) : null}

          {!status && busy === 'status' ? (
            <p className="flex items-center gap-2 text-fd-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              {t.checking}
            </p>
          ) : null}

          {ready ? (
            <div className="space-y-5">
              {!ready.syncedCommit ? (
                <p className="rounded-lg border border-fd-warning/30 bg-fd-warning/10 px-3 py-2 text-xs text-fd-warning">
                  {t.neverSynced}
                </p>
              ) : null}

              {ready.conflicts.length > 0 ? (
                <ChangeList
                  title={t.conflicts(ready.conflicts.length)}
                  hint={t.conflictsHint}
                  changes={ready.conflicts.map((path) => ({ path, kind: 'modified' }))}
                  tone="error"
                />
              ) : null}

              <ChangeList
                title={t.changes(ready.changes.length)}
                hint={ready.changes.length === 0 ? t.noChanges : undefined}
                changes={ready.changes}
              />

              {ready.incoming.length > 0 ? (
                <ChangeList title={t.incoming(ready.incoming.length)} hint={t.incomingHint} changes={ready.incoming} />
              ) : null}
            </div>
          ) : null}

          {feedback ? <p className="mt-4 text-xs text-fd-muted-foreground">{feedback}</p> : null}
        </div>

        {ready ? (
          <footer className="space-y-2 border-t border-fd-border px-5 py-3">
            <input
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={t.messagePlaceholder}
              aria-label={t.message}
              className="w-full rounded-lg border border-fd-border bg-fd-background px-2.5 py-1.5 text-sm outline-none focus:border-fd-primary/50"
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              {ready.conflicts.length > 0 ? (
                <>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={async () => {
                      if (await askConfirm({ title: t.takeTheirs, message: t.takeTheirsConfirm, confirmLabel: t.takeTheirs, danger: true })) {
                        void pull(true);
                      }
                    }}
                    className="rounded-lg border border-fd-border px-3 py-1.5 text-sm hover:bg-fd-accent disabled:opacity-40"
                  >
                    {t.takeTheirs}
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={async () => {
                      if (await askConfirm({ title: t.keepMine, message: t.keepMineConfirm, confirmLabel: t.keepMine, danger: true })) {
                        void publish(true);
                      }
                    }}
                    className="rounded-lg border border-fd-border px-3 py-1.5 text-sm hover:bg-fd-accent disabled:opacity-40"
                  >
                    {t.keepMine}
                  </button>
                </>
              ) : null}

              <button
                type="button"
                disabled={busy !== null || ready.incoming.length === 0}
                onClick={() => void pull(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-fd-border px-3 py-1.5 text-sm hover:bg-fd-accent disabled:opacity-40"
              >
                {busy === 'pull' ? <Loader2 className="size-3.5 animate-spin" /> : <CloudDownload className="size-3.5" />}
                {t.pull}
              </button>
              <button
                type="button"
                disabled={busy !== null || ready.changes.length === 0 || ready.conflicts.length > 0}
                onClick={() => void publish(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-fd-primary px-3 py-1.5 text-sm font-medium text-fd-primary-foreground disabled:opacity-40"
              >
                {busy === 'publish' ? <Loader2 className="size-3.5 animate-spin" /> : <CloudUpload className="size-3.5" />}
                {t.publish}
              </button>
            </div>
          </footer>
        ) : null}
      </div>
    </div>
  );
}

function ChangeList({
  title,
  hint,
  changes,
  tone,
}: {
  title: string;
  hint?: string;
  changes: GithubChange[];
  tone?: 'error';
}) {
  const t = useStrings().github;

  return (
    <section>
      <h3 className={cn('text-xs font-medium tracking-wide uppercase', tone === 'error' ? 'text-fd-error' : 'text-fd-muted-foreground')}>
        {title}
      </h3>
      {hint ? <p className="mt-1 text-xs text-fd-muted-foreground">{hint}</p> : null}
      {changes.length > 0 ? (
        <ul className="mt-2 divide-y divide-fd-border rounded-lg border border-fd-border">
          {changes.map((change) => (
            <li key={change.path} className="flex items-center gap-2 px-3 py-1.5">
              <span
                className={cn(
                  'w-16 shrink-0 text-[10px] font-medium tracking-wide uppercase',
                  change.kind === 'added' && 'text-fd-success',
                  change.kind === 'deleted' && 'text-fd-error',
                  change.kind === 'modified' && 'text-fd-warning',
                )}
              >
                {t.kinds[change.kind]}
              </span>
              <span className="min-w-0 truncate font-mono text-xs" title={change.path}>
                {change.path}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
