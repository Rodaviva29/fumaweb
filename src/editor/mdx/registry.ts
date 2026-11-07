import type { ComponentSpec } from './types';

/**
 * The single source of truth for which Fumadocs components the visual editor
 * understands, and how each one maps between MDX JSX and a Tiptap node.
 *
 * Adding a component here teaches *both* directions of the bridge at once.
 * A component that is **not** listed still round-trips perfectly -- it just
 * shows up as a raw MDX block instead of a rich editable widget.
 */
export const COMPONENTS: ComponentSpec[] = [
  {
    jsx: 'Callout',
    node: 'callout',
    attrs: {
      type: { kind: 'string', default: 'info' },
      title: { kind: 'string' },
      icon: { kind: 'expr' },
    },
    children: 'blocks',
  },
  {
    jsx: 'Cards',
    node: 'cards',
    attrs: {},
    children: 'blocks',
  },
  {
    jsx: 'Card',
    node: 'card',
    attrs: {
      title: { kind: 'string' },
      href: { kind: 'string' },
      description: { kind: 'string' },
      icon: { kind: 'expr' },
      external: { kind: 'bool' },
    },
    children: 'blocks',
  },
  {
    jsx: 'Tabs',
    node: 'tabs',
    attrs: {
      items: { kind: 'json' },
      groupId: { kind: 'string' },
      persist: { kind: 'bool' },
      defaultIndex: { kind: 'json' },
    },
    children: 'blocks',
  },
  {
    jsx: 'Tab',
    node: 'tabItem',
    attrs: {
      value: { kind: 'string' },
    },
    children: 'blocks',
  },
  {
    jsx: 'Steps',
    node: 'steps',
    attrs: {},
    children: 'blocks',
  },
  {
    jsx: 'Step',
    node: 'step',
    attrs: {},
    children: 'blocks',
  },
  {
    jsx: 'Accordions',
    node: 'accordions',
    attrs: {
      type: { kind: 'string' },
      defaultValue: { kind: 'string' },
    },
    children: 'blocks',
  },
  {
    jsx: 'Accordion',
    node: 'accordion',
    attrs: {
      title: { kind: 'string' },
      id: { kind: 'string' },
    },
    children: 'blocks',
  },
  {
    jsx: 'Files',
    node: 'files',
    attrs: {},
    children: 'blocks',
  },
  {
    jsx: 'Folder',
    node: 'folder',
    attrs: {
      name: { kind: 'string' },
      defaultOpen: { kind: 'bool' },
    },
    children: 'blocks',
  },
  {
    jsx: 'File',
    node: 'file',
    attrs: {
      name: { kind: 'string' },
      icon: { kind: 'expr' },
    },
    children: 'none',
  },
  {
    jsx: 'TypeTable',
    node: 'typeTable',
    attrs: {
      type: { kind: 'json', default: {} },
    },
    children: 'none',
  },
];

const BY_JSX = new Map(COMPONENTS.map((spec) => [spec.jsx, spec]));
const BY_NODE = new Map(COMPONENTS.map((spec) => [spec.node, spec]));

export function specByJsx(name: string | null | undefined): ComponentSpec | undefined {
  return name ? BY_JSX.get(name) : undefined;
}

export function specByNode(name: string): ComponentSpec | undefined {
  return BY_NODE.get(name);
}

/** Tiptap node names that are managed by the registry. */
export const REGISTRY_NODE_NAMES = COMPONENTS.map((spec) => spec.node);

/**
 * Children that may only appear inside a specific parent. Used when inserting
 * from the slash menu, and to decide whether a stray node should be wrapped.
 */
export const CONTAINER_CHILDREN: Record<string, string[]> = {
  cards: ['card'],
  tabs: ['tabItem'],
  steps: ['step'],
  accordions: ['accordion'],
  files: ['file', 'folder'],
  folder: ['file', 'folder'],
};
