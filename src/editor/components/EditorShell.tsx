'use client';

import { useEditor } from '@tiptap/react';
import {
  ExternalLink,
  Globe,
  ListChecks,
  Loader2,
  LogOut,
  PanelRightClose,
  PanelRightOpen,
  Save,
  History,
  Settings,
  ShieldAlert,
  X,
  CloudUpload,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { LogomarkOutline } from '@/components/site/logo';
import { cn } from '@/lib/cn';
import type { Strings } from '@/lib/strings';
import type { EditorIdentity } from '@/lib/auth/access';
import { signOut } from '@/lib/auth/client';
import { createExtensions } from '../extensions';
import { bindEditor, findEntry, useEditorStore } from '../store';
import { CommandPalette } from './CommandPalette';
import { EditorCanvas } from './EditorCanvas';
import { FrontmatterBar } from './FrontmatterBar';
import { MdxPanel } from './MdxPanel';
import { StringsProvider, useStrings } from '../strings';
import { DialogHost } from './dialogs';
import { GithubPanel } from './GithubPanel';
import { HistoryPanel } from './HistoryPanel';
import { PublishPanel } from './PublishPanel';
import { SettingsDialog } from './SettingsDialog';
import { Sidebar } from './Sidebar';
import { StatusBar } from './StatusBar';
import { Toolbar } from './Toolbar';

export function EditorShell({
  identity,
  locale,
}: {
  identity: EditorIdentity | null;
  /** The main language from the settings; `/editor` has no locale in its URL. */
  locale: string;
}) {
  return (
    <StringsProvider locale={locale}>
      <Shell identity={identity} />
    </StringsProvider>
  );
}

function Shell({ identity }: { identity: EditorIdentity | null }) {
  const t = useStrings();
  const activePath = useEditorStore((state) => state.activePath);
  const dirty = useEditorStore((state) => state.dirty);
  const saving = useEditorStore((state) => state.saving);
  const error = useEditorStore((state) => state.error);
  const loadingFile = useEditorStore((state) => state.loadingFile);
  const tree = useEditorStore((state) => state.tree);
  const dismissError = useEditorStore((state) => state.dismissError);

  const [showMdx, setShowMdx] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showPublishing, setShowPublishing] = useState(false);
  const [showGithub, setShowGithub] = useState(false);
  const githubMode = useEditorStore((state) => state.siteConfig?.publishing.mode === 'github');
  const [showPalette, setShowPalette] = useState(false);
  const bootstrapped = useRef(false);

  const editor = useEditor({
    extensions: createExtensions(),
    // Next renders this on the server first; Tiptap must wait for the client.
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: 'outline-none min-h-[60vh]',
        spellcheck: 'true',
      },
    },
    onUpdate: () => useEditorStore.getState().noteEdit(),
  });

  useEffect(() => {
    if (!editor) return;

    bindEditor(editor);
    if (!bootstrapped.current) {
      bootstrapped.current = true;
      void useEditorStore.getState().loadTree();
      void useEditorStore.getState().loadConfig();
    }

    return () => bindEditor(null);
  }, [editor]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const meta = event.metaKey || event.ctrlKey;
      if (!meta) return;

      const key = event.key.toLowerCase();
      if (key === 's') {
        event.preventDefault();
        void useEditorStore.getState().save();
      } else if (key === 'k') {
        event.preventDefault();
        setShowPalette((open) => !open);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Closing the tab with unsaved work should ask first.
  useEffect(() => {
    if (!dirty) return;

    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const activeEntry = findEntry(tree, activePath);
  const isDraft = activeEntry?.draft === true;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-fd-background text-fd-foreground">
      <header className="flex items-center gap-2 border-b border-fd-border px-3 py-2">
        <Link
          href="/docs"
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium hover:bg-fd-accent"
        >
          <LogomarkOutline />
          Fuma Editor UI
        </Link>

        <button
          type="button"
          onClick={() => setShowPalette(true)}
          className="hidden items-center gap-2 rounded-md border border-fd-border px-2 py-1 text-xs text-fd-muted-foreground hover:bg-fd-accent sm:flex"
        >
          {t.editor.search}
          <kbd className="rounded border border-fd-border px-1 font-sans">Ctrl K</kbd>
        </button>

        {isDraft ? (
          <span className="rounded-md bg-fd-warning/15 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-fd-warning uppercase">
            {t.editor.draft}
          </span>
        ) : null}

        <span className="ms-auto flex items-center gap-2">
          {activePath ? (
            <button
              type="button"
              onClick={() => void useEditorStore.getState().setPublished(isDraft)}
              title={isDraft ? t.editor.publishHint : t.editor.unpublishHint}
              className="flex items-center gap-1 rounded-md border border-fd-border px-2 py-1 text-sm hover:bg-fd-accent"
            >
              <Globe className="size-3.5" />
              {isDraft ? t.editor.publish : t.editor.unpublish}
            </button>
          ) : null}

          {activeEntry?.url && !isDraft ? (
            <Link
              href={activeEntry.url}
              target="_blank"
              title={t.editor.viewHint}
              className="flex items-center gap-1 rounded-md border border-fd-border px-2 py-1 text-sm hover:bg-fd-accent"
            >
              <ExternalLink className="size-3.5" />
              {t.editor.view}
            </Link>
          ) : null}

          <button
            type="button"
            title={showMdx ? t.editor.hideMdx : t.editor.showMdx}
            onClick={() => setShowMdx((value) => !value)}
            className="flex items-center gap-1 rounded-md border border-fd-border px-2 py-1 text-sm hover:bg-fd-accent"
          >
            {showMdx ? (
              <PanelRightClose className="size-3.5" />
            ) : (
              <PanelRightOpen className="size-3.5" />
            )}
            {t.editor.mdx}
          </button>

          {githubMode ? (
            <button
              type="button"
              title={t.github.buttonHint}
              onClick={() => setShowGithub(true)}
              className="flex items-center gap-1 rounded-md border border-fd-border px-2 py-1 text-sm hover:bg-fd-accent"
            >
              <CloudUpload className="size-3.5" />
              {t.github.button}
            </button>
          ) : null}

          <button
            type="button"
            title={t.publish.title}
            onClick={() => setShowPublishing(true)}
            className="rounded-md border border-fd-border p-1.5 hover:bg-fd-accent"
          >
            <ListChecks className="size-3.5" />
          </button>

          <button
            type="button"
            title={t.editor.history}
            disabled={!activePath}
            onClick={() => setShowHistory(true)}
            className="rounded-md border border-fd-border p-1.5 hover:bg-fd-accent disabled:opacity-40"
          >
            <History className="size-3.5" />
          </button>

          <button
            type="button"
            title={t.editor.settings}
            onClick={() => setShowSettings(true)}
            className="rounded-md border border-fd-border p-1.5 hover:bg-fd-accent"
          >
            <Settings className="size-3.5" />
          </button>

          <button
            type="button"
            disabled={!activePath || saving || !dirty}
            onClick={() => void useEditorStore.getState().save()}
            className={cn(
              'flex items-center gap-1.5 rounded-md bg-fd-primary px-3 py-1 text-sm font-medium text-fd-primary-foreground',
              'disabled:opacity-40',
            )}
          >
            {saving ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Save className="size-3.5" />
            )}
            {t.editor.save}
          </button>

          <UserChip identity={identity} strings={t} />
        </span>
      </header>

      {identity?.unprotected ? (
        <div className="flex items-center gap-2 border-b border-fd-border bg-fd-warning/10 px-3 py-1.5 text-xs text-fd-warning">
          <ShieldAlert className="size-3.5 shrink-0" />
          <span>{t.editor.unprotected('DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'FUMAWEB_EDITOR_TOKENS')}</span>
        </div>
      ) : null}

      {error ? (
        <div className="flex items-start gap-2 border-b border-fd-border bg-fd-error/10 px-3 py-2 text-sm text-fd-error">
          <span className="flex-1">{error}</span>
          <button type="button" onClick={dismissError} title={t.editor.dismiss}>
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        <Sidebar />

        <main className="relative flex min-w-0 flex-1 flex-col">
          {!editor ? (
            <Placeholder>{t.editor.starting}</Placeholder>
          ) : !activePath ? (
            <Placeholder>{t.editor.pickPage}</Placeholder>
          ) : (
            <>
              <Toolbar editor={editor} />
              <div className="min-h-0 flex-1 overflow-y-auto">
                {/* one column, so the title and the body share a left edge */}
                <div className="mx-auto w-full max-w-3xl px-6">
                  <FrontmatterBar />
                  <EditorCanvas editor={editor} />
                </div>
              </div>
              <StatusBar path={`content/docs/${activePath}`} />
            </>
          )}

          {loadingFile ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Loader2 className="size-6 animate-spin text-fd-muted-foreground" />
            </div>
          ) : null}
        </main>

        {showMdx ? <MdxPanel /> : null}
      </div>

      <CommandPalette
        open={showPalette}
        onClose={() => setShowPalette(false)}
        onOpenSettings={() => setShowSettings(true)}
        onOpenPublishing={() => setShowPublishing(true)}
        canSignOut={Boolean(identity && !identity.unprotected)}
      />

      {showSettings ? <SettingsDialog onClose={() => setShowSettings(false)} /> : null}

      {showPublishing ? <PublishPanel onClose={() => setShowPublishing(false)} /> : null}

      {showGithub ? <GithubPanel onClose={() => setShowGithub(false)} /> : null}

      {showHistory && activePath ? (
        <HistoryPanel path={activePath} onClose={() => setShowHistory(false)} />
      ) : null}

      {/* renames, new pages, delete confirmations and upload errors; the
          native prompt/confirm/alert are not available in every browser the
          editor runs in, and throw outright in some */}
      <DialogHost />
    </div>
  );
}

function UserChip({
  identity,
  strings,
}: {
  identity: EditorIdentity | null;
  strings: Strings;
}) {
  const [busy, setBusy] = useState(false);
  if (!identity) return null;

  if (identity.unprotected) {
    return (
      <span className="hidden rounded-md border border-dashed border-fd-border px-2 py-1 text-xs text-fd-muted-foreground lg:inline">
        {strings.editor.local}
      </span>
    );
  }

  const leave = async () => {
    setBusy(true);
    await signOut();
    window.location.reload();
  };

  return (
    <span className="flex items-center gap-1.5 rounded-md border border-fd-border py-0.5 pe-0.5 ps-1.5">
      {identity.image ? (
        // a plain img: the Discord CDN is not in the Next image config
        // eslint-disable-next-line @next/next/no-img-element
        <img src={identity.image} alt="" className="size-5 rounded-full" />
      ) : (
        <span className="size-5 rounded-full bg-fd-muted" />
      )}
      <span className="hidden max-w-28 truncate text-xs lg:inline">{identity.name}</span>
      <button
        type="button"
        onClick={leave}
        disabled={busy}
        title={strings.editor.signOut}
        className="rounded p-1 text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground disabled:opacity-50"
      >
        <LogOut className="size-3.5" />
      </button>
    </span>
  );
}

function Placeholder({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 items-center justify-center p-8 text-sm text-fd-muted-foreground">
      {children}
    </div>
  );
}
