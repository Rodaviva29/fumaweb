'use client';

import { askConfirm } from './components/dialogs';
import type { Editor } from '@tiptap/core';
import { create } from 'zustand';
import {
  ApiError,
  api,
  reorderFolder,
  type PublishResult,
  type SiteConfig,
  type TreeEntry,
} from './api';
import { documentToMdx, mdxToDocument, type Frontmatter, type TiptapNode } from './mdx';
import { editorStrings } from './strings';

/**
 * The Tiptap instance is deliberately kept out of reactive state: it is a
 * mutable object that changes on every keystroke, and nothing should re-render
 * because of it. The canvas binds it once on mount.
 */
let editorInstance: Editor | null = null;
/** Set while content is pushed in programmatically, so it does not look like an edit. */
let applyingContent = false;

/**
 * Which page's content the canvas is actually holding.
 *
 * `activePath` says which page is *open*; this says which page the Tiptap
 * document contains. They can part company, because the store outlives the
 * canvas: when the shell remounts -- a hot reload in development does this --
 * Tiptap comes back empty while the store still reports the same open page
 * and no unsaved changes. A save at that moment serialises the empty canvas
 * with the stored frontmatter and writes a page down to its `---` block.
 *
 * So every write checks the two agree. That is the invariant: the canvas
 * holds the active page, or nothing is written.
 */
let canvasPath: string | null = null;

export function bindEditor(editor: Editor | null): void {
  editorInstance = editor;
  // a fresh instance starts empty, whatever the surviving store believes
  canvasPath = null;
}

export function getEditor(): Editor | null {
  return editorInstance;
}

/* -------------------------------------------------------------------------- */
/*  Autosave                                                                  */
/* -------------------------------------------------------------------------- */

const AUTOSAVE_DELAY_MS = 1500;
const AUTOSAVE_KEY = 'fumaweb:autosave';

let autosaveTimer: ReturnType<typeof setTimeout> | null = null;

function cancelAutosave(): void {
  if (autosaveTimer === null) return;
  clearTimeout(autosaveTimer);
  autosaveTimer = null;
}

function scheduleAutosave(): void {
  cancelAutosave();

  autosaveTimer = setTimeout(() => {
    autosaveTimer = null;
    const state = useEditorStore.getState();
    if (state.autosave && state.dirty && !state.saving && state.activePath) void state.save();
  }, AUTOSAVE_DELAY_MS);
}

function readAutosavePreference(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(AUTOSAVE_KEY) !== 'off';
  } catch {
    return true;
  }
}

/* -------------------------------------------------------------------------- */
/*  Store                                                                     */
/* -------------------------------------------------------------------------- */

interface EditorStore {
  tree: TreeEntry[];
  loadingTree: boolean;

  activePath: string | null;
  loadingFile: boolean;

  frontmatter: Frontmatter;
  dirty: boolean;
  saving: boolean;
  savedAt: number | null;
  error: string | null;

  /** Bumped whenever the document changes, so views can recompute lazily. */
  revision: number;

  autosave: boolean;
  siteConfig: SiteConfig | null;
  /** Whether the server can read a reader's Discord roles; `null` until the settings load. */
  discordRoles: boolean | null;

  loadTree: () => Promise<void>;
  open: (path: string) => Promise<void>;
  /** Re-read the open page from disk, discarding unsaved edits. */
  reload: () => Promise<void>;
  setFrontmatter: (patch: Frontmatter) => void;
  noteEdit: () => void;
  save: () => Promise<void>;
  setAutosave: (enabled: boolean) => void;

  /** `draft: true` keeps the page off the published site. */
  setPublished: (published: boolean) => Promise<void>;

  /**
   * The same flag, on many pages at once.
   *
   * The server edits the frontmatter of each file in place, so pages that
   * are not open are never loaded into the canvas and reserialised on the
   * way back out. Resolves to what happened to each one, or `null` if the
   * request itself failed.
   */
  setPublishedMany: (paths: string[], published: boolean) => Promise<PublishResult | null>;

  createEntry: (input: {
    kind: 'page' | 'folder';
    dir: string;
    name: string;
    /** A page's language, when it is created inside that language's group. */
    locale?: string;
  }) => Promise<string | null>;
  duplicateEntry: (path: string) => Promise<void>;
  /**
   * Restrict a page or a folder to Discord roles; none opens it to everyone.
   * Written by the server into the file, like `setPublishedMany`, so a page
   * that is not open is not loaded to be changed. Resolves to whether it was.
   */
  setAccess: (path: string, roles: string[]) => Promise<boolean>;
  /** Start a page's translation into `locale` and open it. */
  translateEntry: (path: string, locale: string) => Promise<void>;
  renameEntry: (from: string, name: string) => Promise<void>;
  /** With another language's `locale`, only that language's title changes. */
  renameFolder: (from: string, title: string, locale?: string) => Promise<void>;
  /** The root `meta.json` title: what the documentation as a whole is called. */
  renameRoot: (title: string) => Promise<void>;
  /** Set, or with `undefined` clear, the icon in a folder's `meta.json`. */
  setFolderIcon: (path: string, icon: string | undefined) => Promise<void>;
  /** Set, or with an empty string clear, the description in a folder's `meta.json`. */
  setFolderDescription: (path: string, description: string, locale?: string) => Promise<void>;
  deleteEntry: (path: string) => Promise<void>;
  reorder: (dir: string, orderedNames: string[]) => Promise<void>;
  moveInto: (from: string, dir: string) => Promise<void>;

  loadConfig: () => Promise<void>;
  saveConfig: (config: SiteConfig) => Promise<boolean>;

  dismissError: () => void;
}

/** Read a page into the canvas. Shared by `open` and `reload`. */
async function loadFile(
  set: (partial: Partial<EditorStore>) => void,
  get: () => EditorStore,
  path: string,
): Promise<void> {
  set({ loadingFile: true, error: null });

  try {
    const { mdx } = await api.read(path);
    const { frontmatter, doc } = mdxToDocument(mdx);

    applyingContent = true;
    editorInstance?.commands.setContent(doc as never);
    applyingContent = false;

    // only if there was an instance to put it in -- with none, the page is
    // open in the store but nowhere on screen, and must not be written back
    canvasPath = editorInstance ? path : null;

    set({
      activePath: path,
      frontmatter,
      dirty: false,
      loadingFile: false,
      revision: get().revision + 1,
    });
  } catch (error) {
    applyingContent = false;
    set({ loadingFile: false, error: messageOf(error) });
    handleAuthError(error);
  }
}

function parentDir(filePath: string): string {
  const index = filePath.lastIndexOf('/');
  return index === -1 ? '' : filePath.slice(0, index);
}

function baseName(filePath: string): string {
  const index = filePath.lastIndexOf('/');
  return index === -1 ? filePath : filePath.slice(index + 1);
}

/**
 * A page and its translations: the pages beside it that share its name in
 * every language. Renaming or moving one language alone would break the pair
 * the site joins them by, so these go together.
 */
function withTranslations(tree: TreeEntry[], target: string): TreeEntry[] {
  const entry = findEntry(tree, target);
  if (!entry) return [];
  if (entry.kind !== 'page' || !entry.key) return [entry];

  const dir = parentDir(target);
  const siblings = dir ? (findEntry(tree, dir)?.children ?? []) : tree;
  return siblings.filter((sibling) => sibling.kind === 'page' && sibling.key === entry.key);
}

/** `.en` in `essencial.en.mdx`: what follows the shared name, before the extension. */
function languagePart(entry: TreeEntry): string {
  const stem = entry.name.replace(/\.mdx?$/i, '');
  return entry.key && stem.startsWith(entry.key) ? stem.slice(entry.key.length) : '';
}

/**
 * Move several files, then reload the tree and follow the open page if it was
 * one of them. The tree is reloaded even when a move fails part-way, so the
 * sidebar shows what actually happened rather than what was asked for.
 */
async function moveAll(
  moves: { from: string; to: string }[],
  set: (partial: Partial<EditorStore>) => void,
  get: () => EditorStore,
): Promise<void> {
  const moved = new Map<string, string>();

  try {
    for (const move of moves) {
      const { path } = await api.move(move.from, move.to);
      moved.set(move.from, path);
    }
  } finally {
    const { tree } = await api.tree();
    set({ tree });

    // the canvas still holds this page, only its name changed
    const active = get().activePath;
    const next = active ? moved.get(active) : undefined;
    if (active && next) {
      if (canvasPath === active) canvasPath = next;
      set({ activePath: next });
    }
  }
}

/** First page found in the tree, used as the initial selection. */
function firstPage(entries: TreeEntry[]): TreeEntry | null {
  for (const entry of entries) {
    if (entry.kind === 'page') return entry;
    const nested = entry.children ? firstPage(entry.children) : null;
    if (nested) return nested;
  }
  return null;
}

export const useEditorStore = create<EditorStore>((set, get) => ({
  tree: [],
  loadingTree: true,
  activePath: null,
  loadingFile: false,
  frontmatter: {},
  dirty: false,
  saving: false,
  savedAt: null,
  error: null,
  revision: 0,
  autosave: readAutosavePreference(),
  siteConfig: null,
  discordRoles: null,

  loadTree: async () => {
    set({ loadingTree: true });
    try {
      const { tree } = await api.tree();
      set({ tree, loadingTree: false });

      if (!get().activePath) {
        const initial = firstPage(tree);
        if (initial) await get().open(initial.path);
      }
    } catch (error) {
      set({ loadingTree: false, error: messageOf(error) });
      handleAuthError(error);
    }
  },

  open: async (path) => {
    // already open *and* on the canvas; if only the first is true the canvas
    // lost it and has to be filled again
    if (path === get().activePath && canvasPath === path) return;
    if (get().dirty && !get().autosave && !(await confirmDiscard())) return;

    // a pending autosave belongs to the page we are leaving
    if (get().dirty && get().autosave) await get().save();
    cancelAutosave();

    await loadFile(set, get, path);
  },

  /**
   * Re-read the open page from disk, discarding whatever is on the canvas.
   *
   * Used after a restore: the file changed underneath the editor, and the
   * canvas would otherwise still hold -- and on the next save, write back --
   * the version that was just replaced.
   */
  reload: async () => {
    const path = get().activePath;
    if (!path) return;

    cancelAutosave();
    await loadFile(set, get, path);
  },

  setFrontmatter: (patch) => {
    set((state) => ({ frontmatter: { ...state.frontmatter, ...patch }, dirty: true }));
    scheduleAutosave();
  },

  noteEdit: () => {
    if (applyingContent) return;
    set((state) => ({ dirty: true, revision: state.revision + 1 }));
    scheduleAutosave();
  },

  save: async () => {
    const { activePath, frontmatter, saving } = get();
    if (!activePath || saving || !editorInstance) return;

    // The canvas is not holding this page -- see `canvasPath`. Writing would
    // replace the file with whatever the empty editor serialises to, so put
    // the page back on screen instead. Nothing is lost: a canvas that never
    // received the page has no edits to keep.
    if (canvasPath !== activePath) {
      cancelAutosave();
      await loadFile(set, get, activePath);
      return;
    }

    cancelAutosave();
    set({ saving: true, error: null });

    try {
      const mdx = documentToMdx(editorInstance.getJSON() as TiptapNode, frontmatter);
      await api.write(activePath, mdx);
      set({ saving: false, dirty: false, savedAt: Date.now() });

      // a renamed title or a draft toggle should show in the sidebar at once
      const { tree } = await api.tree();
      set({ tree });
    } catch (error) {
      set({ saving: false, error: messageOf(error) });
      handleAuthError(error);
    }
  },

  setAutosave: (enabled) => {
    set({ autosave: enabled });
    try {
      window.localStorage.setItem(AUTOSAVE_KEY, enabled ? 'on' : 'off');
    } catch {
      /* private browsing: the preference just will not persist */
    }
    if (enabled && get().dirty) scheduleAutosave();
    else cancelAutosave();
  },

  setPublished: async (published) => {
    // `draft` is ordinary frontmatter, so publishing is a save like any other
    get().setFrontmatter({ draft: published ? undefined : true });
    await get().save();
  },

  setPublishedMany: async (paths, published) => {
    if (paths.length === 0) return null;

    try {
      const result = await api.publish(paths, published);

      const { tree } = await api.tree();
      set({ tree });

      // The open page may have been one of them. What is on the canvas is
      // still current -- only the flag moved -- so the stored frontmatter is
      // brought into line instead of the page being re-read, which would
      // throw away whatever is half-written. Not marked dirty: the file on
      // disk already says this.
      const active = get().activePath;
      if (active && result.updated.includes(active)) {
        set((state) => ({
          frontmatter: { ...state.frontmatter, draft: published ? undefined : true },
        }));
      }

      return result;
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
      return null;
    }
  },

  setAccess: async (path, roles) => {
    try {
      // what is on the canvas first: the server rewrites the file, and a
      // save still pending would put the old one back over it
      if (get().dirty) await get().save();

      const result = await api.setAccess(path, roles);

      const { tree } = await api.tree();
      set({ tree });

      // the open page may be the one written -- the page itself, or the
      // main-language page of the translation that was asked about
      if (get().activePath === result.path) {
        set((state) => ({
          frontmatter: {
            ...state.frontmatter,
            roles: result.roles.length > 0 ? result.roles : undefined,
          },
        }));
      }

      return true;
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
      return false;
    }
  },

  createEntry: async ({ kind, dir, name, locale }) => {
    try {
      const { path } = await api.create({ kind, dir, name, title: name, locale });
      const { tree } = await api.tree();
      set({ tree });

      if (kind === 'page') await get().open(path);
      return path;
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
      return null;
    }
  },

  duplicateEntry: async (path) => {
    try {
      const result = await api.duplicate(path);
      const { tree } = await api.tree();
      set({ tree });
      await get().open(result.path);
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
    }
  },

  translateEntry: async (path, locale) => {
    try {
      const result = await api.translate(path, locale);
      const { tree } = await api.tree();
      set({ tree });
      await get().open(result.path);
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
    }
  },

  setFolderDescription: async (path, description, locale) => {
    try {
      const { meta } = await api.readMeta(path, locale);
      const { description: _previous, ...rest } = meta;
      const text = description.trim();
      await api.writeMeta(path, text ? { ...rest, description: text } : rest, locale);

      const { tree } = await api.tree();
      set({ tree });
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
    }
  },

  setFolderIcon: async (path, icon) => {
    try {
      // the rest of the file -- title, page order -- is kept as it is
      const { meta } = await api.readMeta(path);
      const { icon: _previous, ...rest } = meta;
      await api.writeMeta(path, icon ? { ...rest, icon } : rest);

      const { tree } = await api.tree();
      set({ tree });
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
    }
  },

  renameRoot: async (title) => {
    try {
      const { meta } = await api.readMeta('');
      await api.writeMeta('', { ...meta, title });
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
    }
  },

  renameFolder: async (from, title, locale) => {
    try {
      const { path } = await api.renameFolder(from, title, locale);
      const { tree } = await api.tree();
      set({ tree });

      // the open page may live under the folder that just moved
      const active = get().activePath;
      if (path !== from && active?.startsWith(`${from}/`)) {
        const moved = `${path}${active.slice(from.length)}`;
        if (canvasPath === active) canvasPath = moved;
        set({ activePath: moved });
      }
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
    }
  },

  renameEntry: async (from, name) => {
    try {
      const dir = parentDir(from);
      // the field holds the name without its extension, but someone typing
      // `guide.mdx` means the same file, not `guide.mdx.mdx`
      const stem = name.replace(/\.mdx?$/i, '');
      const pages = withTranslations(get().tree, from);
      const moves = (pages.length > 0 ? pages : [{ path: from, name: baseName(from) } as TreeEntry])
        .map((page) => {
          const extension = /\.mdx?$/i.exec(page.name)?.[0] ?? '';
          // each translation keeps its own language suffix
          return { from: page.path, to: [dir, `${stem}${languagePart(page)}${extension}`].filter(Boolean).join('/') };
        })
        .filter((move) => move.to !== move.from);
      if (moves.length === 0) return;

      await moveAll(moves, set, get);
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
    }
  },

  deleteEntry: async (path) => {
    try {
      await api.remove(path);
      const { tree } = await api.tree();
      set({ tree });

      if (get().activePath === path || get().activePath?.startsWith(`${path}/`)) {
        cancelAutosave();
        set({ activePath: null, dirty: false });
        const next = firstPage(tree);
        if (next) await get().open(next.path);
      }
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
    }
  },

  reorder: async (dir, orderedNames) => {
    try {
      await reorderFolder(dir, orderedNames);
      const { tree } = await api.tree();
      set({ tree });
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
    }
  },

  moveInto: async (from, dir) => {
    try {
      const entries = withTranslations(get().tree, from);
      const moves = (entries.length > 0 ? entries.map((entry) => entry.path) : [from])
        .map((path) => ({ from: path, to: [dir, baseName(path)].filter(Boolean).join('/') }))
        .filter((move) => move.to !== move.from);
      if (moves.length === 0) return;

      await moveAll(moves, set, get);
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
    }
  },

  loadConfig: async () => {
    try {
      const { config, discordRoles } = await api.readConfig();
      set({ siteConfig: config, discordRoles });
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
    }
  },

  saveConfig: async (config) => {
    try {
      const saved = await api.writeConfig(config);
      set({ siteConfig: saved.config });
      // which language a file is in depends on the languages just saved
      const { tree } = await api.tree();
      set({ tree });
      return true;
    } catch (error) {
      set({ error: messageOf(error) });
      handleAuthError(error);
      return false;
    }
  },

  dismissError: () => set({ error: null }),
}));

/** Current page's entry in the tree, for its draft state and published URL. */
export function findEntry(entries: TreeEntry[], target: string | null): TreeEntry | null {
  if (!target) return null;

  for (const entry of entries) {
    if (entry.path === target) return entry;
    const nested = entry.children ? findEntry(entry.children, target) : null;
    if (nested) return nested;
  }

  return null;
}

function confirmDiscard(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(true);
  const t = editorStrings().editor;

  return askConfirm({
    title: t.unsavedTitle,
    message: t.unsavedMessage,
    confirmLabel: t.discard,
    danger: true,
  });
}

/**
 * A session can expire while the editor is open. Reloading hands the request
 * back to the server gate, which shows the sign-in or access-denied screen
 * instead of leaving the editor in a state where nothing can be saved.
 */
function handleAuthError(error: unknown): void {
  if (!(error instanceof ApiError)) return;
  if (error.code !== 'unauthenticated' && error.code !== 'forbidden') return;

  window.setTimeout(() => window.location.reload(), 1200);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : editorStrings().editor.somethingWrong;
}
