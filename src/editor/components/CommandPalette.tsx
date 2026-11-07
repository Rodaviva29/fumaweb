'use client';

import { askText } from './dialogs';
import {
  Copy,
  ExternalLink,
  FilePlus,
  FileText,
  Globe,
  ListChecks,
  LogOut,
  Save,
  Settings,
  Timer,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { signOut } from '@/lib/auth/client';
import type { TreeEntry } from '../api';
import { findEntry, useEditorStore } from '../store';
import { useStrings } from '../strings';

interface Command {
  id: string;
  label: string;
  hint?: string;
  /** The heading it sits under; the words come from the dictionary. */
  group: 'pages' | 'actions';
  icon: typeof FileText;
  run: () => void | Promise<void>;
}

function flatten(entries: TreeEntry[], trail: string[] = []): { entry: TreeEntry; trail: string[] }[] {
  return entries.flatMap((entry) =>
    entry.kind === 'page'
      ? [{ entry, trail }]
      : flatten(entry.children ?? [], [...trail, entry.title]),
  );
}

/**
 * Ctrl/Cmd+K. One box for jumping between pages and running the actions that
 * would otherwise be spread across the toolbar, the sidebar and the header.
 */
export function CommandPalette({
  open,
  onClose,
  onOpenSettings,
  onOpenPublishing,
  canSignOut,
}: {
  open: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  onOpenPublishing: () => void;
  canSignOut: boolean;
}) {
  const strings = useStrings();
  const t = strings.palette;
  const tree = useEditorStore((state) => state.tree);
  const activePath = useEditorStore((state) => state.activePath);
  const autosave = useEditorStore((state) => state.autosave);

  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const activeEntry = findEntry(tree, activePath);

  const commands = useMemo<Command[]>(() => {
    const store = useEditorStore.getState();

    const pages: Command[] = flatten(tree).map(({ entry, trail }) => ({
      id: `page:${entry.path}`,
      label: entry.title,
      hint:
        [...trail, entry.draft ? strings.editor.draft : null].filter(Boolean).join(' / ') ||
        undefined,
      group: 'pages',
      icon: FileText,
      run: () => store.open(entry.path),
    }));

    const actions: Command[] = [
      {
        id: 'save',
        label: t.save,
        hint: t.saveHint,
        group: 'actions',
        icon: Save,
        run: () => store.save(),
      },
      {
        id: 'publish',
        label: activeEntry?.draft ? t.publish : t.unpublish,
        hint: activeEntry?.draft ? t.publishHint : t.unpublishHint,
        group: 'actions',
        icon: Globe,
        run: () => store.setPublished(Boolean(activeEntry?.draft)),
      },
      {
        id: 'publishing',
        label: t.publishing,
        hint: t.publishingHint,
        group: 'actions',
        icon: ListChecks,
        run: onOpenPublishing,
      },
      {
        id: 'duplicate',
        label: t.duplicate,
        group: 'actions',
        icon: Copy,
        run: () => (activePath ? store.duplicateEntry(activePath) : undefined),
      },
      {
        id: 'new',
        label: t.newPage,
        group: 'actions',
        icon: FilePlus,
        run: () => {
          void askText({
            title: strings.editor.newPage,
            label: strings.editor.name,
            placeholder: 'getting-started',
            confirmLabel: strings.editor.create,
          }).then((name) => {
            if (name !== null) void store.createEntry({ kind: 'page', dir: '', name });
          });
        },
      },
      {
        id: 'autosave',
        label: autosave ? t.autosaveOff : t.autosaveOn,
        group: 'actions',
        icon: Timer,
        run: () => store.setAutosave(!autosave),
      },
      {
        id: 'settings',
        label: t.settings,
        hint: t.settingsHint,
        group: 'actions',
        icon: Settings,
        run: onOpenSettings,
      },
    ];

    if (activeEntry?.url) {
      actions.push({
        id: 'view',
        label: t.view,
        hint: activeEntry.url,
        group: 'actions',
        icon: ExternalLink,
        run: () => {
          window.open(activeEntry.url, '_blank', 'noopener');
        },
      });
    }

    if (canSignOut) {
      actions.push({
        id: 'signout',
        label: t.signOut,
        group: 'actions',
        icon: LogOut,
        run: async () => {
          await signOut();
          window.location.reload();
        },
      });
    }

    return [...pages, ...actions];
  }, [
    tree,
    activeEntry,
    activePath,
    autosave,
    onOpenSettings,
    onOpenPublishing,
    canSignOut,
    t,
    strings.editor,
  ]);

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return commands;

    return commands.filter((command) =>
      `${command.label} ${command.hint ?? ''}`.toLowerCase().includes(needle),
    );
  }, [commands, query]);

  // reopening should start clean, not where the last search left off
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelected(0);
    inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    setSelected((current) => (current >= matches.length ? 0 : current));
  }, [matches.length]);

  useEffect(() => {
    listRef.current
      ?.querySelector('[data-selected="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  if (!open) return null;

  const choose = async (index: number) => {
    const command = matches[index];
    if (!command) return;
    onClose();
    await command.run();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelected((current) => (current + 1) % Math.max(matches.length, 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelected((current) => (current - 1 + matches.length) % Math.max(matches.length, 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      void choose(selected);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };

  let lastGroup: string | null = null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-6 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label={t.label}
        className="mt-[12vh] flex max-h-[60vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-fd-border bg-fd-popover text-fd-popover-foreground shadow-xl"
      >
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t.placeholder}
          className="border-b border-fd-border bg-transparent px-4 py-3 outline-none placeholder:text-fd-muted-foreground"
        />

        <div ref={listRef} className="flex-1 overflow-y-auto p-1">
          {matches.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-fd-muted-foreground">{t.empty}</p>
          ) : null}

          {matches.map((command, index) => {
            const showGroup = command.group !== lastGroup;
            lastGroup = command.group;
            const Icon = command.icon;

            return (
              <div key={command.id}>
                {showGroup ? (
                  <p className="px-3 pt-2 pb-1 text-[10px] font-medium tracking-wide text-fd-muted-foreground uppercase">
                    {command.group === 'pages' ? t.pages : t.actions}
                  </p>
                ) : null}

                <button
                  type="button"
                  data-selected={index === selected}
                  onMouseEnter={() => setSelected(index)}
                  onClick={() => void choose(index)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left',
                    index === selected ? 'bg-fd-accent text-fd-accent-foreground' : '',
                  )}
                >
                  <Icon className="size-4 shrink-0 text-fd-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{command.label}</span>
                    {command.hint ? (
                      <span className="block truncate text-xs text-fd-muted-foreground">
                        {command.hint}
                      </span>
                    ) : null}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
