'use client';

import { Extension } from '@tiptap/core';
import { PluginKey } from '@tiptap/pm/state';
import { ReactRenderer } from '@tiptap/react';
import Suggestion, { type SuggestionProps } from '@tiptap/suggestion';
import { FileText } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { cn } from '@/lib/cn';
import type { TreeEntry } from '../api';
import { useEditorStore } from '../store';
import { editorStrings } from '../strings';

/**
 * `[[` links to another page of the site: type it, pick the page by name,
 * and a link to it is written with the page's title as its text.
 *
 * The alternative is knowing the address -- opening the page in another tab
 * to copy it -- which is why internal links tend not to get written at all.
 */

interface PageItem {
  title: string;
  url: string;
  /** The file, shown under the title to tell two pages of one name apart. */
  path: string;
}

const LIMIT = 8;

function pagesIn(entries: TreeEntry[], locale: string | undefined, out: PageItem[] = []): PageItem[] {
  for (const entry of entries) {
    if (entry.kind === 'page' && entry.url && (!locale || !entry.locale || entry.locale === locale)) {
      out.push({ title: entry.title, url: entry.url, path: entry.path });
    }
    if (entry.children) pagesIn(entry.children, locale, out);
  }

  return out;
}

function localeOf(entries: TreeEntry[], path: string | null): string | undefined {
  for (const entry of entries) {
    if (entry.path === path) return entry.locale;
    const nested = entry.children ? localeOf(entry.children, path) : undefined;
    if (nested) return nested;
  }

  return undefined;
}

function search(query: string): PageItem[] {
  const { tree, activePath } = useEditorStore.getState();
  // a page links to pages in its own language
  const pages = pagesIn(tree, localeOf(tree, activePath));
  const needle = query.trim().toLowerCase();
  if (!needle) return pages.slice(0, LIMIT);

  // a title that starts with what was typed, before one that only holds it
  const rank = (page: PageItem) => {
    const title = page.title.toLowerCase();
    if (title.startsWith(needle)) return 0;
    if (title.includes(needle)) return 1;
    return page.path.toLowerCase().includes(needle) ? 2 : 3;
  };

  return pages
    .map((page) => ({ page, rank: rank(page) }))
    .filter((entry) => entry.rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, LIMIT)
    .map((entry) => entry.page);
}

interface MenuState {
  items: PageItem[];
  selected: number;
}

/** Pulled rather than pushed, for the reason given in the slash menu. */
function createMenuStore() {
  let state: MenuState = { items: [], selected: 0 };
  const listeners = new Set<() => void>();

  return {
    getSnapshot: () => state,
    setState: (patch: Partial<MenuState>) => {
      state = { ...state, ...patch };
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

interface MenuProps {
  store: ReturnType<typeof createMenuStore>;
  onSelect: (index: number) => void;
}

function PageLinkList({ store, onSelect }: MenuProps) {
  const { items, selected } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );

  if (items.length === 0) {
    return (
      <div className="w-72 rounded-xl border border-fd-border bg-fd-popover p-3 text-sm text-fd-muted-foreground shadow-lg">
        {editorStrings().blocks.noPage}
      </div>
    );
  }

  return (
    <div className="max-h-80 w-72 overflow-y-auto overscroll-contain rounded-xl border border-fd-border bg-fd-popover p-1 text-fd-popover-foreground shadow-lg">
      {items.map((item, index) => (
        <button
          key={item.path}
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onSelect(index)}
          className={cn(
            'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left',
            index === selected ? 'bg-fd-accent text-fd-accent-foreground' : 'hover:bg-fd-accent/50',
          )}
        >
          <FileText className="size-4 shrink-0 text-fd-muted-foreground" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm">{item.title}</span>
            <span className="block truncate font-mono text-[11px] text-fd-muted-foreground">
              {item.url}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

export const PageLink = Extension.create({
  name: 'pageLink',

  addProseMirrorPlugins() {
    return [
      Suggestion<PageItem>({
        editor: this.editor,
        // its own key: the slash menu holds the default one
        pluginKey: new PluginKey('pageLink'),
        char: '[[',
        // titles have spaces in them
        allowSpaces: true,
        // code is where `[[` is most often meant literally
        allow: ({ editor }) => !editor.isActive('codeBlock') && !editor.isActive('code'),

        // Once there is a space and nothing matches, this is prose that
        // happens to hold `[[`, and the menu gets out of its way.
        shouldShow: ({ query }) => !query.includes(' ') || search(query).length > 0,

        items: ({ query }) => search(query),

        command: ({ editor, range, props }) => {
          editor
            .chain()
            .focus()
            // The link mark does not extend to what is typed after it, so
            // nothing is added to end it -- a trailing space would be written
            // to the file as `&#x20;` whenever the link closed a paragraph.
            .insertContentAt(range, {
              type: 'text',
              text: props.title,
              marks: [{ type: 'link', attrs: { href: props.url } }],
            })
            .run();
        },

        render: () => {
          const store = createMenuStore();
          let renderer: ReactRenderer<unknown, MenuProps> | null = null;
          let unmount: (() => void) | undefined;
          let current: SuggestionProps<PageItem> | null = null;
          let selected = 0;

          const pick = (index: number) => {
            const item = current?.items[index];
            if (item) current?.command(item);
          };

          return {
            onStart: (props) => {
              current = props;
              selected = 0;
              store.setState({ items: props.items, selected: 0 });

              // see the slash menu: the renderer cannot be made mid-update
              queueMicrotask(() => {
                if (!current || renderer) return;

                renderer = new ReactRenderer(PageLinkList, {
                  editor: props.editor,
                  props: { store, onSelect: pick },
                });
                const element = renderer.element as HTMLElement;
                element.classList.add('fd-ed-suggestion');
                unmount = props.mount(element);
              });
            },

            onUpdate: (props) => {
              current = props;
              if (selected >= props.items.length) selected = 0;
              store.setState({ items: props.items, selected });
            },

            onKeyDown: ({ event }) => {
              const count = current?.items.length ?? 0;
              if (count === 0) return false;

              if (event.key === 'ArrowDown') {
                selected = (selected + 1) % count;
                store.setState({ selected });
                return true;
              }
              if (event.key === 'ArrowUp') {
                selected = (selected - 1 + count) % count;
                store.setState({ selected });
                return true;
              }
              if (event.key === 'Enter' || event.key === 'Tab') {
                pick(selected);
                return true;
              }
              return false;
            },

            onExit: () => {
              unmount?.();
              unmount = undefined;
              renderer?.destroy();
              renderer = null;
              current = null;
            },
          };
        },
      }),
    ];
  },
});
