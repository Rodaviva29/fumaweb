import 'server-only';

import fs from 'node:fs';
import path from 'node:path';
import type { ReactNode } from 'react';
import type * as PageTree from 'fumadocs-core/page-tree';
import { sourceLocale } from './locale';
import { fileUpdatedAt } from './page-meta';
import { docsIndexFor, readSiteConfig } from './site-config';
import { getViewerSource } from './auth/viewer';
import type { getSource } from './source';
import { strings } from './strings';

type Source = Awaited<ReturnType<typeof getSource>>;

/** The language to read the content in, as the loader names it: `undefined` with one language. */
function contentLocale(locale?: string | null): string | undefined {
  return sourceLocale(locale ?? readSiteConfig().i18n.defaultLocale);
}

/** The docs index as a reader of `locale` reaches it -- `/en/docs`, not the main language's `/docs`. */
function indexUrlFor(source: Source, locale?: string | null): string {
  return source.getPage([], contentLocale(locale))?.url ?? docsIndexFor(readSiteConfig());
}

/**
 * The data behind the wiki home page.
 *
 * Everything here is derived from the same page tree the docs sidebar uses, so
 * the hub follows the content: add a folder under `content/docs` and it shows
 * up as a section, with its pages as cards and a live article count. Nothing
 * on the home page is a hand-maintained list.
 *
 * Read as whoever is asking: a page restricted to Discord roles is a card,
 * a recent page or an article in a count only for a reader who may open it.
 */

export interface WikiCard {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  url: string;
  /** Pages underneath, for the "N articles" line. `1` for a single page. */
  articles: number;
}

export interface WikiSection {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  /** Where "Browse all" points, when the section has a landing page. */
  url?: string;
  cards: WikiCard[];
}

export interface RecentPage {
  title: ReactNode;
  url: string;
  /** The section it belongs to, shown under the title. */
  section?: ReactNode;
  updatedAt: number | null;
}

function isPage(node: PageTree.Node): node is PageTree.Item {
  return node.type === 'page';
}

function isFolder(node: PageTree.Node): node is PageTree.Folder {
  return node.type === 'folder';
}

/** Pages beneath a node, counting a folder's own index page once. */
function countPages(node: PageTree.Node): number {
  if (isPage(node)) return 1;
  if (!isFolder(node)) return 0;

  const own = node.index ? 1 : 0;
  return own + node.children.reduce((total, child) => total + countPages(child), 0);
}

/** The first thing a reader can open inside a folder. */
function entryUrl(folder: PageTree.Folder): string | undefined {
  if (folder.index) return folder.index.url;

  for (const child of folder.children) {
    if (isPage(child)) return child.url;
    if (isFolder(child)) {
      const nested = entryUrl(child);
      if (nested) return nested;
    }
  }

  return undefined;
}

function toCard(node: PageTree.Node): WikiCard | null {
  if (isPage(node)) {
    return {
      title: node.name,
      description: node.description,
      icon: node.icon,
      url: node.url,
      articles: 1,
    };
  }

  if (!isFolder(node)) return null;

  const url = entryUrl(node);
  if (!url) return null;

  return {
    title: node.name,
    description: node.description ?? node.index?.description,
    icon: node.icon ?? node.index?.icon,
    url,
    articles: countPages(node),
  };
}

/**
 * What the documentation as a whole is called: the heading over the loose
 * pages, the first navbar link, the first footer column.
 *
 * The root `meta.json` title when somebody wrote one -- it is theirs, and is
 * shown as written in every language. Without one the page tree falls back
 * to a fixed English word, which is how a Portuguese site came to say
 * "Documentation"; the fallback here is the interface's own word for it, in
 * the language being read.
 */
function rootTitle(tree: PageTree.Root, locale?: string | null): ReactNode {
  const language = locale ?? readSiteConfig().i18n.defaultLocale;

  try {
    const file = path.join(/*turbopackIgnore: true*/ process.cwd(), 'content', 'docs', 'meta.json');
    const meta: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    const title = (meta as { title?: unknown } | null)?.title;

    if (typeof title === 'string' && title.trim() !== '') return tree.name;
  } catch {
    // no root meta.json, or not JSON: there is no title of the author's
  }

  return strings(language).home.docsTitle;
}

/**
 * Sections for the home page.
 *
 * Each top-level folder is a section and its children are the cards. Loose
 * pages at the root are collected into a leading section named after the root
 * meta title, so a flat `content/docs` still produces a usable hub.
 */
export async function getWikiSections(locale?: string | null): Promise<WikiSection[]> {
  const source = await getViewerSource();
  const tree = source.getPageTree(contentLocale(locale));
  const sections: WikiSection[] = [];
  const docsRoute = indexUrlFor(source, locale);

  const rootCards = tree.children
    .filter(isPage)
    // the docs index is the section's own landing page, not a card in it
    .filter((node) => node.url !== docsRoute)
    .map(toCard)
    .filter((card): card is WikiCard => card !== null);

  if (rootCards.length > 0) {
    sections.push({
      id: 'root',
      title: rootTitle(tree, locale),
      description: tree.description,
      url: docsRoute,
      cards: rootCards,
    });
  }

  for (const node of tree.children) {
    if (!isFolder(node)) continue;

    const cards = node.children
      .map(toCard)
      .filter((card): card is WikiCard => card !== null);

    if (cards.length === 0) continue;

    sections.push({
      id: typeof node.$id === 'string' ? node.$id : String(sections.length),
      title: node.name,
      description: node.description ?? node.index?.description,
      url: entryUrl(node),
      cards,
    });
  }

  return sections;
}

/**
 * The top-level folders alone, as one section: a card per folder, leading to
 * the first page inside it.
 *
 * The other reading of the same tree as `getWikiSections` -- that one opens
 * every folder into a band of its own; this one stops at the folder. Each
 * card keeps the folder's id, so the home page can leave out the ones
 * switched off in Settings.
 */
export async function getWikiFolders(
  locale?: string | null,
): Promise<WikiSection & { ids: string[] }> {
  const source = await getViewerSource();
  const tree = source.getPageTree(contentLocale(locale));

  const folders = tree.children.filter(isFolder).flatMap((node, index) => {
    const card = toCard(node);
    return card ? [{ id: typeof node.$id === 'string' ? node.$id : String(index), card }] : [];
  });

  return {
    id: 'folders',
    title: rootTitle(tree, locale),
    description: tree.description,
    url: indexUrlFor(source, locale),
    cards: folders.map((folder) => folder.card),
    ids: folders.map((folder) => folder.id),
  };
}

/** Which top-level section a page URL falls under, for the "recent" list. */
function sectionOf(
  tree: PageTree.Root,
  url: string,
  locale?: string | null,
): ReactNode | undefined {
  for (const node of tree.children) {
    if (!isFolder(node)) continue;
    if (node.index?.url === url) return node.name;

    const found = (function search(children: PageTree.Node[]): boolean {
      return children.some((child) => {
        if (isPage(child)) return child.url === url;
        if (isFolder(child)) return child.index?.url === url || search(child.children);
        return false;
      });
    })(node.children);

    if (found) return node.name;
  }

  return rootTitle(tree, locale);
}

/** Pages ordered by when their file last changed. See `fileUpdatedAt`. */
export async function getRecentPages(limit = 5, locale?: string | null): Promise<RecentPage[]> {
  const source = await getViewerSource();
  const tree = source.getPageTree(contentLocale(locale));

  return source
    .getPages(contentLocale(locale))
    .map((page) => {
      return {
        title: page.data.title,
        url: page.url,
        section: sectionOf(tree, page.url, locale),
        updatedAt: fileUpdatedAt(page),
      };
    })
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    .slice(0, limit);
}

/** A handful of pages to offer as shortcuts under the hero search. */
export async function getPopularPages(
  limit = 4,
  locale?: string | null,
): Promise<{ title: ReactNode; url: string }[]> {
  const source = await getViewerSource();
  const docsRoute = indexUrlFor(source, locale);

  return source
    .getPages(contentLocale(locale))
    .filter((page) => page.url !== docsRoute)
    .slice(0, limit)
    .map((page) => ({ title: page.data.title, url: page.url }));
}

export async function totalPages(): Promise<number> {
  return (await getViewerSource()).getPages().length;
}
