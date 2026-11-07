'use client';

import { Extension, type Editor, type Range } from '@tiptap/core';
import { ReactRenderer } from '@tiptap/react';
import Suggestion, { type SuggestionProps } from '@tiptap/suggestion';
import {
  ChevronDown,
  Code,
  FolderTree,
  Heading1,
  Heading2,
  Heading3,
  IdCard,
  Image,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Rows3,
  SquareCode,
  Table,
  Type,
  type LucideIcon,
} from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { cn } from '@/lib/cn';
import type { Strings } from '@/lib/strings';
import { editorStrings } from '../strings';

/** Key into `blocks.items`, which holds the title and hint in each language. */
type BlockId = keyof Strings['blocks']['items'];

export interface SlashItem {
  id: BlockId;
  group: 'basic' | 'components';
  icon: LucideIcon;
  /**
   * Extra words that should match this item. Markdown-flavoured mnemonics
   * (`h1`, `ul`, `hr`) rather than prose, so they are the same in every
   * language; the translated title and hint are matched as well.
   */
  keywords?: string[];
  run: (editor: Editor, range: Range) => void;
}

function labelOf(item: SlashItem): { title: string; hint: string } {
  return editorStrings().blocks.items[item.id];
}

/** Replace the typed `/query` with a node. */
function insert(content: Record<string, unknown>) {
  return (editor: Editor, range: Range) => {
    editor.chain().focus().deleteRange(range).insertContent(content).run();
  };
}

const paragraph = { type: 'paragraph' };

export const SLASH_ITEMS: SlashItem[] = [
  {
    id: 'text',
    group: 'basic',
    icon: Type,
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).setNode('paragraph').run(),
  },
  {
    id: 'h1',
    group: 'basic',
    icon: Heading1,
    keywords: ['h1', 'title'],
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).setNode('heading', { level: 1 }).run(),
  },
  {
    id: 'h2',
    group: 'basic',
    icon: Heading2,
    keywords: ['h2'],
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).setNode('heading', { level: 2 }).run(),
  },
  {
    id: 'h3',
    group: 'basic',
    icon: Heading3,
    keywords: ['h3'],
    run: (editor, range) =>
      editor.chain().focus().deleteRange(range).setNode('heading', { level: 3 }).run(),
  },
  {
    id: 'bulletList',
    group: 'basic',
    icon: List,
    keywords: ['ul'],
    run: (editor, range) => editor.chain().focus().deleteRange(range).toggleBulletList().run(),
  },
  {
    id: 'numberedList',
    group: 'basic',
    icon: ListOrdered,
    keywords: ['ol'],
    run: (editor, range) => editor.chain().focus().deleteRange(range).toggleOrderedList().run(),
  },
  {
    id: 'taskList',
    group: 'basic',
    icon: ListChecks,
    keywords: ['todo', 'checkbox'],
    run: (editor, range) => editor.chain().focus().deleteRange(range).toggleTaskList().run(),
  },
  {
    id: 'quote',
    group: 'basic',
    icon: Quote,
    run: (editor, range) => editor.chain().focus().deleteRange(range).toggleBlockquote().run(),
  },
  {
    id: 'codeBlock',
    group: 'basic',
    icon: Code,
    keywords: ['fence', 'pre'],
    run: insert({ type: 'codeBlock', attrs: { language: 'ts' } }),
  },
  {
    id: 'divider',
    group: 'basic',
    icon: Minus,
    keywords: ['hr', 'rule'],
    run: (editor, range) => editor.chain().focus().deleteRange(range).setHorizontalRule().run(),
  },
  {
    id: 'table',
    group: 'basic',
    icon: Table,
    run: (editor, range) =>
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run(),
  },
  {
    id: 'image',
    group: 'basic',
    icon: Image,
    keywords: ['picture', 'img'],
    run: insert({ type: 'paragraph', content: [{ type: 'image', attrs: { src: '', alt: '' } }] }),
  },

  {
    id: 'callout',
    group: 'components',
    icon: IdCard,
    keywords: ['note', 'warning', 'admonition', 'aside'],
    run: insert({ type: 'callout', attrs: { type: 'info' }, content: [paragraph] }),
  },
  {
    id: 'cards',
    group: 'components',
    icon: Rows3,
    keywords: ['grid', 'links'],
    run: (editor, range) => {
      const seeds = editorStrings().blocks.seeds;
      insert({
        type: 'cards',
        content: [
          { type: 'card', attrs: { title: seeds.firstCard, href: '/docs' } },
          { type: 'card', attrs: { title: seeds.secondCard, href: '/docs' } },
        ],
      })(editor, range);
    },
  },
  {
    id: 'tabs',
    group: 'components',
    icon: Table,
    keywords: ['tab', 'panels'],
    run: insert({
      type: 'tabs',
      attrs: { items: ['npm', 'pnpm'] },
      content: [
        { type: 'tabItem', attrs: { value: 'npm' }, content: [paragraph] },
        { type: 'tabItem', attrs: { value: 'pnpm' }, content: [paragraph] },
      ],
    }),
  },
  {
    id: 'steps',
    group: 'components',
    icon: ListOrdered,
    keywords: ['guide', 'walkthrough', 'tutorial'],
    run: insert({
      type: 'steps',
      content: [
        { type: 'step', content: [paragraph] },
        { type: 'step', content: [paragraph] },
      ],
    }),
  },
  {
    id: 'accordions',
    group: 'components',
    icon: ChevronDown,
    keywords: ['faq', 'collapse', 'details'],
    run: (editor, range) =>
      insert({
        type: 'accordions',
        content: [
          {
            type: 'accordion',
            attrs: { title: editorStrings().blocks.seeds.firstQuestion },
            content: [paragraph],
          },
        ],
      })(editor, range),
  },
  {
    id: 'files',
    group: 'components',
    icon: FolderTree,
    keywords: ['files', 'folder', 'tree', 'structure'],
    run: insert({
      type: 'files',
      content: [
        {
          type: 'folder',
          attrs: { name: 'app', defaultOpen: true },
          content: [{ type: 'file', attrs: { name: 'page.tsx' } }],
        },
        { type: 'file', attrs: { name: 'package.json' } },
      ],
    }),
  },
  {
    id: 'typeTable',
    group: 'components',
    icon: Table,
    keywords: ['props', 'api', 'reference', 'types'],
    run: (editor, range) =>
      insert({
        type: 'typeTable',
        attrs: {
          type: {
            name: {
              type: 'string',
              description: editorStrings().nodes.propertyDescription,
              required: true,
            },
          },
        },
      })(editor, range),
  },
  {
    id: 'rawMdx',
    group: 'components',
    icon: SquareCode,
    keywords: ['jsx', 'custom', 'component', 'html', 'import'],
    run: insert({ type: 'mdxBlock', attrs: { value: '<MyComponent />' } }),
  },
];

function matches(item: SlashItem, query: string): boolean {
  if (!query) return true;
  const needle = query.toLowerCase();
  const { title, hint } = labelOf(item);
  if (title.toLowerCase().includes(needle)) return true;
  if (hint.toLowerCase().includes(needle)) return true;
  return (item.keywords ?? []).some((keyword) => keyword.includes(needle));
}

interface MenuState {
  items: SlashItem[];
  selected: number;
}

/**
 * The menu reads its state from here instead of having props pushed in.
 * `ReactRenderer.updateProps` re-renders through the editor's content
 * component, which React rejects while it is mid-render; an external store
 * lets the component pull updates at a safe time instead.
 */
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

type MenuStore = ReturnType<typeof createMenuStore>;

interface MenuProps {
  store: MenuStore;
  onSelect: (index: number) => void;
}

function SlashMenuList({ store, onSelect }: MenuProps) {
  const { items, selected } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );

  const t = editorStrings().blocks;

  if (items.length === 0) {
    return (
      <div className="w-72 rounded-xl border border-fd-border bg-fd-popover p-3 text-sm text-fd-muted-foreground shadow-lg">
        {t.noMatch}
      </div>
    );
  }

  let lastGroup: string | null = null;

  return (
    <div className="max-h-80 w-72 overflow-y-auto overscroll-contain rounded-xl border border-fd-border bg-fd-popover p-1 text-fd-popover-foreground shadow-lg">
      {items.map((item, index) => {
        const showGroup = item.group !== lastGroup;
        lastGroup = item.group;
        const Icon = item.icon;
        const { title, hint } = t.items[item.id];

        return (
          <div key={item.id}>
            {showGroup ? (
              <p className="px-2 pt-2 pb-1 text-[10px] font-medium tracking-wide text-fd-muted-foreground uppercase">
                {item.group === 'basic' ? t.basic : t.components}
              </p>
            ) : null}

            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onSelect(index)}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left',
                index === selected ? 'bg-fd-accent text-fd-accent-foreground' : 'hover:bg-fd-accent/50',
              )}
            >
              <Icon className="size-4 shrink-0 text-fd-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{title}</span>
                <span className="block truncate text-xs text-fd-muted-foreground">{hint}</span>
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}

/**
 * The `/` block inserter. Positioning is delegated to the suggestion plugin's
 * own floating-ui mount, so it stays anchored while the page scrolls.
 */
export const SlashMenu = Extension.create({
  name: 'slashMenu',

  addProseMirrorPlugins() {
    return [
      Suggestion<SlashItem>({
        editor: this.editor,
        char: '/',
        startOfLine: false,
        allowSpaces: false,

        items: ({ query }) => SLASH_ITEMS.filter((item) => matches(item, query)),

        render: () => {
          const store = createMenuStore();
          let renderer: ReactRenderer<unknown, MenuProps> | null = null;
          let unmount: (() => void) | undefined;
          let current: SuggestionProps<SlashItem> | null = null;
          let selected = 0;

          const pick = (index: number) => {
            const item = current?.items[index];
            if (!item || !current) return;
            item.run(current.editor, current.range);
          };

          return {
            onStart: (props) => {
              current = props;
              selected = 0;
              store.setState({ items: props.items, selected: 0 });

              // Creating the renderer writes into the editor's content
              // component, so let the current ProseMirror update finish first.
              queueMicrotask(() => {
                if (!current || renderer) return;

                renderer = new ReactRenderer(SlashMenuList, {
                  editor: props.editor,
                  props: { store, onSelect: pick },
                });
                // The plugin mounts this on <body> and positions it, but gives
                // it no z-index, so block chrome (z-20) painted over the menu.
                const element = renderer.element as HTMLElement;
                element.classList.add('fd-ed-suggestion');
                unmount = props.mount(element);
              });
            },

            onUpdate: (props) => {
              current = props;
              // keep the highlight inside the filtered list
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
