import 'server-only';

import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { requiredRoles } from '@/lib/access-rules';
import { pageLanguage, type TreeEntry } from '@/lib/editor/content';

/**
 * Which pages and folders are private, for an API key without
 * `pages:private`: what the site keeps from a reader who holds no role.
 *
 * A page is private when it is a draft, or when any level on the way to it
 * is restricted to Discord roles -- the page itself (a translation going by
 * its main-language page, as the site does) or any folder it is in. Read
 * from the editor's page tree, which already carries both.
 */

interface PageFacts {
  draft: boolean;
  /** Restricted by its own roles, or its main-language page's. */
  restricted: boolean;
}

/** `a/b/c.mdx` -> `a/b`; the root is `''`. */
function parentOf(relative: string): string {
  const parent = path.posix.dirname(relative);
  return parent === '.' ? '' : parent;
}

export class Privacy {
  private readonly restrictedFolders = new Set<string>();
  private readonly pages = new Map<string, PageFacts>();

  constructor(tree: TreeEntry[]) {
    const walk = (entries: TreeEntry[]) => {
      for (const entry of entries) {
        if (entry.kind === 'folder') {
          if (entry.roles) this.restrictedFolders.add(entry.path);
          walk(entry.children ?? []);
        } else {
          this.pages.set(entry.path, { draft: entry.draft === true, restricted: Boolean(entry.roles) });
        }
      }
    };
    walk(tree);
  }

  /** A folder restricted itself, or inside one that is. The root never is. */
  folderIsPrivate(dir: string): boolean {
    for (let current = dir; current !== ''; current = parentOf(current)) {
      if (this.restrictedFolders.has(current)) return true;
    }
    return false;
  }

  /**
   * Why a page is private, if it is. A path with no page yet gets what a page
   * written there would inherit: its folders, and, for a translation, its
   * main-language page.
   */
  page(relative: string): PageFacts {
    const inFolder = this.folderIsPrivate(parentOf(relative));
    const known = this.pages.get(relative);
    if (known) return { draft: known.draft, restricted: known.restricted || inFolder };

    const { key, extension } = pageLanguage(path.posix.basename(relative));
    const main = this.pages.get(path.posix.join(parentOf(relative), `${key}${extension}`));
    return { draft: false, restricted: inFolder || main?.restricted === true };
  }

  isPrivatePage(relative: string): boolean {
    const facts = this.page(relative);
    return facts.draft || facts.restricted;
  }

  /** Whether anything private is at or under a path: a private page, or a folder that is or holds one. */
  holdsPrivate(relative: string): boolean {
    if (this.pages.has(relative)) return this.isPrivatePage(relative);
    if (this.folderIsPrivate(relative)) return true;

    const prefix = `${relative}/`;
    for (const folder of this.restrictedFolders) if (folder.startsWith(prefix)) return true;
    for (const page of this.pages.keys()) if (page.startsWith(prefix) && this.isPrivatePage(page)) return true;
    return false;
  }
}

/**
 * Whether a page's source would make it private by itself: `draft: true`, or
 * roles of its own. Frontmatter that cannot be read counts as private -- the
 * site hides such a page -- though `write_page` refuses it before this.
 */
export function mdxMakesPrivate(mdx: string): boolean {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(mdx);
  if (!block) return false;

  let data: unknown;
  try {
    data = parseYaml(block[1]);
  } catch {
    return true;
  }
  if (!data || typeof data !== 'object') return false;

  const { draft, roles } = data as { draft?: unknown; roles?: unknown };
  return draft === true || requiredRoles(roles) !== null;
}

/** Whether a folder's meta.json would restrict it to Discord roles. */
export function metaMakesPrivate(meta: Record<string, unknown>): boolean {
  return requiredRoles(meta.roles) !== null;
}
