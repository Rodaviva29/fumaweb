'use client';

import { folderSlugFor } from '@/lib/slug';
import { useStrings } from '../strings';
import { askConfirm, askText } from './dialogs';
import {
  ChevronDown,
  Copy,
  FilePlus,
  FileText,
  Folder,
  FolderPlus,
  Pencil,
  Smile,
  Trash,
  X,
} from 'lucide-react';
import { IconPicker } from './IconPicker';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import type { TreeEntry } from '../api';
import { api } from '../api';
import { useEditorStore } from '../store';

type DropPosition = 'before' | 'after' | 'inside';

interface DropTarget {
  path: string;
  position: DropPosition;
}

/** Drag state shared by every row, threaded through the recursive tree. */
interface Dnd {
  dragging: TreeEntry | null;
  setDragging: (entry: TreeEntry | null) => void;
  dropTarget: DropTarget | null;
  setDropTarget: (target: DropTarget | null) => void;
}

function parentOf(path: string): string {
  const index = path.lastIndexOf('/');
  return index === -1 ? '' : path.slice(0, index);
}

function nameOf(entry: TreeEntry): string {
  return entry.kind === 'folder' ? entry.name : entry.name.replace(/\.mdx?$/i, '');
}

export function Sidebar() {
  const t = useStrings();
  const tree = useEditorStore((state) => state.tree);
  const loading = useEditorStore((state) => state.loadingTree);
  const createEntry = useEditorStore((state) => state.createEntry);
  const renameRoot = useEditorStore((state) => state.renameRoot);

  const [dragging, setDragging] = useState<TreeEntry | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);

  const addAtRoot = async (kind: 'page' | 'folder') => {
    const name = await askText({
      title: kind === 'page' ? t.editor.newPage : t.editor.newFolder,
      label: t.editor.name,
      placeholder: kind === 'page' ? 'getting-started' : 'guides',
      confirmLabel: t.editor.create,
    });
    if (name === null) return;
    await createEntry({ kind, dir: '', name });
  };

  // The root has no row of its own to hang a rename on, so it lives up here
  // with the other root actions. Its current title is read when asked for:
  // the tree does not carry it, and it is wanted only at this moment.
  const renameRootTitle = async () => {
    const current = await api
      .readMeta('')
      .then(({ meta }) => meta.title ?? '')
      .catch(() => '');

    const next = await askText({
      title: t.editor.renameRoot,
      label: t.editor.name,
      initial: current,
      placeholder: t.home.docsTitle,
      confirmLabel: t.editor.rename,
      hint: () => t.editor.renameRootHint,
    });
    if (next === null) return;
    await renameRoot(next);
  };

  return (
    <aside className="flex w-80 shrink-0 flex-col border-e border-fd-border bg-fd-card/40">
      <header className="flex h-11 items-center gap-1 border-b border-fd-border px-3">
        <h2 className="flex-1 text-xs font-medium tracking-wide text-fd-muted-foreground uppercase">
          {t.editor.pages}
        </h2>
        <button
          type="button"
          title={t.editor.renameRoot}
          onClick={() => void renameRootTitle()}
          className="rounded-md p-1 text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground"
        >
          <Pencil className="size-4" />
        </button>
        <button
          type="button"
          title={t.editor.newPageRoot}
          onClick={() => addAtRoot('page')}
          className="rounded-md p-1 text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground"
        >
          <FilePlus className="size-4" />
        </button>
        <button
          type="button"
          title={t.editor.newFolderRoot}
          onClick={() => addAtRoot('folder')}
          className="rounded-md p-1 text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground"
        >
          <FolderPlus className="size-4" />
        </button>
      </header>

      <nav
        className="flex-1 overflow-y-auto p-2"
        // dropping on empty space moves an entry to the root
        onDragOver={(event) => {
          if (dragging) event.preventDefault();
        }}
        onDrop={() => {
          setDropTarget(null);
          setDragging(null);
        }}
      >
        {loading ? (
          <p className="px-2 py-1 text-sm text-fd-muted-foreground">{t.editor.loading}</p>
        ) : tree.length === 0 ? (
          <p className="px-2 py-1 text-sm text-fd-muted-foreground">{t.editor.noPagesHint}</p>
        ) : (
          <TreeList
            entries={tree}
            depth={0}
            dnd={{ dragging, setDragging, dropTarget, setDropTarget }}
          />
        )}
      </nav>

      <footer className="flex h-9 items-center border-t border-fd-border px-3 text-[11px] text-fd-muted-foreground">
        {t.editor.reorderHint}
      </footer>
    </aside>
  );
}

function TreeList({
  entries,
  depth,
  dnd,
}: {
  entries: TreeEntry[];
  depth: number;
  dnd: Dnd;
}) {
  return (
    <ul className="flex flex-col">
      {entries.map((entry) => (
        <TreeNode key={entry.path} entry={entry} siblings={entries} depth={depth} dnd={dnd} />
      ))}
    </ul>
  );
}

function TreeNode({
  entry,
  siblings,
  depth,
  dnd,
}: {
  entry: TreeEntry;
  siblings: TreeEntry[];
  depth: number;
  dnd: Dnd;
}) {
  const t = useStrings();
  const { dragging, setDragging, dropTarget, setDropTarget } = dnd;
  const activePath = useEditorStore((state) => state.activePath);
  const open = useEditorStore((state) => state.open);
  const renameEntry = useEditorStore((state) => state.renameEntry);
  const renameFolder = useEditorStore((state) => state.renameFolder);
  const setFolderIcon = useEditorStore((state) => state.setFolderIcon);
  const setFolderDescription = useEditorStore((state) => state.setFolderDescription);
  const [pickingIcon, setPickingIcon] = useState(false);
  const deleteEntry = useEditorStore((state) => state.deleteEntry);
  const createEntry = useEditorStore((state) => state.createEntry);
  const duplicateEntry = useEditorStore((state) => state.duplicateEntry);
  const reorder = useEditorStore((state) => state.reorder);
  const moveInto = useEditorStore((state) => state.moveInto);

  const [expanded, setExpanded] = useState(true);

  const isFolder = entry.kind === 'folder';
  const isActive = activePath === entry.path;
  const marker = dropTarget?.path === entry.path ? dropTarget.position : null;

  const handleDragOver = (event: React.DragEvent) => {
    if (!dragging || dragging.path === entry.path) return;
    // never drop a folder into its own subtree
    if (entry.path.startsWith(`${dragging.path}/`)) return;

    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientY - box.top) / box.height;

    const position: DropPosition =
      isFolder && ratio > 0.25 && ratio < 0.75 ? 'inside' : ratio < 0.5 ? 'before' : 'after';

    setDropTarget({ path: entry.path, position });
  };

  const handleDrop = async (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();

    const source = dragging;
    const position = dropTarget?.position;
    setDragging(null);
    setDropTarget(null);

    if (!source || !position || source.path === entry.path) return;

    if (position === 'inside') {
      await moveInto(source.path, entry.path);
      return;
    }

    const targetDir = parentOf(entry.path);

    // moving across folders first, so the reorder below runs on one folder
    if (parentOf(source.path) !== targetDir) {
      await moveInto(source.path, targetDir);
    }

    const order = siblings.filter((item) => item.path !== source.path).map(nameOf);
    const index = order.indexOf(nameOf(entry));
    const at = position === 'before' ? index : index + 1;
    order.splice(Math.max(at, 0), 0, nameOf(source));

    await reorder(targetDir, order);
  };

  const rename = async () => {
    // A folder is renamed by its title -- the name people read, accents and
    // all -- and the hint shows the directory that goes with it.
    if (isFolder) {
      const next = await askText({
        title: t.editor.rename,
        label: t.editor.name,
        initial: entry.title,
        confirmLabel: t.editor.rename,
        hint: (value) => `/${folderSlugFor(entry, value.trim())}`,
      });
      if (next === null) return;
      await renameFolder(entry.path, next);
      return;
    }

    const extension = isFolder ? '' : (/\.mdx?$/i.exec(entry.name)?.[0] ?? '');
    const next = await askText({
      title: t.editor.rename,
      label: t.editor.name,
      initial: nameOf(entry),
      confirmLabel: t.editor.rename,
      // the extension is kept for you, so show what will actually be written
      hint: (value) => `${value.trim().replace(/\.mdx?$/i, '') || '…'}${extension}`,
    });
    if (next === null) return;
    await renameEntry(entry.path, next);
  };

  const remove = async () => {
    const what = isFolder ? t.editor.deleteFolder(entry.name) : t.editor.deletePage(entry.title);
    const ok = await askConfirm({
      title: t.editor.delete,
      message: t.editor.deleteMessage(what),
      confirmLabel: t.editor.delete,
      danger: true,
    });
    if (!ok) return;
    await deleteEntry(entry.path);
  };

  const addChild = async (kind: 'page' | 'folder') => {
    const name = await askText({
      title: kind === 'page' ? t.editor.newPage : t.editor.newFolder,
      label: t.editor.nameInside(entry.name),
      placeholder: kind === 'page' ? 'getting-started' : 'guides',
      confirmLabel: t.editor.create,
    });
    if (name === null) return;
    await createEntry({ kind, dir: entry.path, name });
    setExpanded(true);
  };

  return (
    <li>
      {pickingIcon ? (
        <FolderIconDialog
          entry={entry}
          onPick={(icon) => void setFolderIcon(entry.path, icon)}
          onDescribe={(description) => setFolderDescription(entry.path, description)}
          onClose={() => setPickingIcon(false)}
        />
      ) : null}
      <div
        draggable
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', entry.path);
          setDragging(entry);
        }}
        onDragEnd={() => {
          setDragging(null);
          setDropTarget(null);
        }}
        onDragOver={handleDragOver}
        onDragLeave={() => {
          if (dropTarget?.path === entry.path) setDropTarget(null);
        }}
        onDrop={handleDrop}
        style={{ paddingInlineStart: `${depth * 12 + 4}px` }}
        className={cn(
          'group/row relative flex items-center gap-1 rounded-md py-1 pe-1 text-sm',
          isActive ? 'bg-fd-primary/10 text-fd-primary' : 'hover:bg-fd-accent/60',
          marker === 'inside' && 'ring-2 ring-fd-primary/50 ring-inset',
        )}
      >
        {marker === 'before' ? <DropLine className="top-0" /> : null}
        {marker === 'after' ? <DropLine className="bottom-0" /> : null}

        {isFolder ? (
          <button
            type="button"
            title={expanded ? t.editor.collapse : t.editor.expand}
            onClick={() => setExpanded((value) => !value)}
            className="shrink-0 rounded-sm p-0.5 text-fd-muted-foreground hover:bg-fd-accent"
          >
            <ChevronDown className={expanded ? 'size-3.5' : 'size-3.5 -rotate-90'} />
          </button>
        ) : (
          <span className="w-4.5 shrink-0" />
        )}

        {isFolder ? (
          <Folder className="size-4 shrink-0 text-fd-muted-foreground" />
        ) : (
          <FileText className="size-4 shrink-0 text-fd-muted-foreground" />
        )}

        <button
          type="button"
          onClick={() => {
            if (isFolder) setExpanded((value) => !value);
            else void open(entry.path);
          }}
          // Wrapped, not cut: a title ending in "..." had to be opened to be
          // read, and two pages that begin alike could not be told apart.
          className="min-w-0 flex-1 text-start leading-snug [overflow-wrap:anywhere]"
          title={entry.path}
        >
          {entry.title}
        </button>

        {entry.draft ? (
          <span
            title={t.editor.draftBadgeHint}
            className="shrink-0 rounded bg-fd-warning/15 px-1 py-0.5 text-[9px] font-medium tracking-wide text-fd-warning uppercase"
          >
            {t.editor.draft}
          </span>
        ) : null}

        {/* Laid over the end of the row rather than given a place in it. They
            were only invisible before, and still held their five buttons'
            worth of the row -- which is what was cutting the titles short.
            Over, not beside: making room on hover would re-wrap the title and
            move every row below it as the pointer passed. */}
        <span className="pointer-events-none absolute inset-y-0 end-1 flex items-center opacity-0 transition-opacity group-hover/row:pointer-events-auto group-hover/row:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100">
          <span className="flex items-center rounded-md bg-fd-background shadow-sm ring-1 ring-fd-border">
          {isFolder ? (
            <>
              <RowButton title={t.editor.newPageHere} onClick={() => addChild('page')}>
                <FilePlus className="size-3.5" />
              </RowButton>
              <RowButton title={t.editor.newFolderHere} onClick={() => addChild('folder')}>
                <FolderPlus className="size-3.5" />
              </RowButton>
            </>
          ) : null}
          {!isFolder ? (
            <RowButton title={t.editor.duplicate} onClick={() => void duplicateEntry(entry.path)}>
              <Copy className="size-3.5" />
            </RowButton>
          ) : null}
          {isFolder ? (
            <RowButton title={t.editor.folderIcon} onClick={() => setPickingIcon(true)}>
              <Smile className="size-3.5" />
            </RowButton>
          ) : null}
          <RowButton title={t.editor.rename} onClick={rename}>
            <Pencil className="size-3.5" />
          </RowButton>
          <RowButton title={t.editor.delete} danger onClick={remove}>
            <Trash className="size-3.5" />
          </RowButton>
          </span>
        </span>
      </div>

      {isFolder && expanded && entry.children && entry.children.length > 0 ? (
        <TreeList entries={entry.children} depth={depth + 1} dnd={dnd} />
      ) : null}
    </li>
  );
}

function DropLine({ className }: { className?: string }) {
  return (
    <span
      className={cn('pointer-events-none absolute inset-x-0 h-0.5 rounded-full bg-fd-primary', className)}
    />
  );
}

function RowButton({
  children,
  title,
  onClick,
  danger,
}: {
  children: React.ReactNode;
  title: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={cn(
        'rounded-sm p-1 text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground',
        danger && 'hover:text-fd-error',
      )}
    >
      {children}
    </button>
  );
}

/**
 * Choose a folder's icon.
 *
 * A dialog over the page rather than a popover in the row: the sidebar is a
 * narrow scrolling column, and the icon grid is wider than it, so anything
 * anchored to the row is cut off at the column's edge.
 */
function FolderIconDialog({
  entry,
  onPick,
  onDescribe,
  onClose,
}: {
  entry: TreeEntry;
  onPick: (icon: string | undefined) => void;
  onDescribe: (description: string) => Promise<void>;
  onClose: () => void;
}) {
  const t = useStrings().editor;
  // Shown at once: saving is a read, a write and a tree reload, and the field
  // would otherwise sit on the old icon until all three came back.
  const [value, setValue] = useState(entry.icon ?? '');
  const [description, setDescription] = useState(entry.description ?? '');
  const [saved, setSaved] = useState(false);
  const unchanged = description.trim() === (entry.description ?? '');

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-6 pt-[18vh] backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label={t.folderIcon}
        // no `overflow-hidden`: the picker's grid opens below the field and
        // has to be allowed out of the card
        className="w-full max-w-sm rounded-2xl border border-fd-border bg-fd-background p-4 shadow-xl"
      >
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
            {t.folderIcon}: {entry.title}
          </h2>
          <button
            type="button"
            title={t.close}
            onClick={onClose}
            className="rounded-md p-1 text-fd-muted-foreground hover:bg-fd-accent"
          >
            <X className="size-4" />
          </button>
        </div>
        <p className="mt-1 mb-3 text-xs text-fd-muted-foreground">{t.folderIconHint}</p>

        <IconPicker
          value={value}
          onChange={(icon) => {
            setValue(icon ?? '');
            onPick(icon);
          }}
        />

        <label className="mt-4 block text-xs font-medium" htmlFor="folder-description">
          {t.folderDescription}
        </label>
        <p className="mt-1 mb-2 text-xs text-fd-muted-foreground">{t.folderDescriptionHint}</p>
        <textarea
          id="folder-description"
          rows={3}
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            setSaved(false);
          }}
          className="w-full resize-y rounded-md border border-fd-border bg-fd-background px-2.5 py-1.5 text-sm outline-none focus:border-fd-primary"
        />
        <div className="mt-2 flex items-center justify-end gap-2">
          {saved ? <span className="text-xs text-fd-muted-foreground">{t.folderDescriptionSaved}</span> : null}
          <button
            type="button"
            disabled={unchanged}
            onClick={() => {
              void onDescribe(description).then(() => setSaved(true));
            }}
            className="rounded-md bg-fd-primary px-3 py-1.5 text-xs font-medium text-fd-primary-foreground disabled:opacity-50"
          >
            {t.folderDescriptionSave}
          </button>
        </div>
      </div>
    </div>
  );
}
