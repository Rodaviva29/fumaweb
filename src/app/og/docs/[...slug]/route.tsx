import { getSource } from '@/lib/source';
import { notFound } from 'next/navigation';
import { cardResponse } from '@/lib/og-card';
import { readSiteConfig } from '@/lib/site-config';

// Drawn from a page that may have been written a second ago, so this cannot
// be baked at build time any more.
export const dynamic = 'force-dynamic';

interface TreeNode {
  type: string;
  name?: unknown;
  url?: string;
  index?: TreeNode;
  children?: TreeNode[];
}

/**
 * The names of the folders a page sits in, outermost first, or `null` when
 * the page is not in the tree.
 */
function foldersOf(nodes: TreeNode[], url: string, trail: string[] = []): string[] | null {
  for (const node of nodes) {
    if (node.type === 'page' && node.url === url) return trail;
    if (node.type !== 'folder') continue;

    const inside = typeof node.name === 'string' ? [...trail, node.name] : trail;
    if (node.index?.url === url) return inside;

    const found = foldersOf(node.children ?? [], url, inside);
    if (found) return found;
  }

  return null;
}

export async function GET(_req: Request, { params }: RouteContext<'/og/docs/[...slug]'>) {
  const { slug } = await params;
  const source = await getSource();
  const page = source.getPage(slug.slice(0, -1));
  if (!page) notFound();

  const config = readSiteConfig();
  const { title } = page.data;

  // The folder the page is filed under, which is what places it for somebody
  // who has not opened the link. A folder's own index page carries the
  // folder's name as its title, so the nearest name that would not just say
  // the title twice is used, and the site's when there is none.
  const tree = source.getPageTree(page.locale) as unknown as { children: TreeNode[] };
  const folders = foldersOf(tree.children, page.url) ?? [];
  const eyebrow = folders.findLast((name) => name !== title) ?? config.site.name;

  return cardResponse({
    eyebrow: eyebrow === title ? undefined : eyebrow,
    title,
    // The same accent the page is drawn in, so a shared link looks like the
    // site it leads to.
    accent: config.theme.accentColor,
  });
}
