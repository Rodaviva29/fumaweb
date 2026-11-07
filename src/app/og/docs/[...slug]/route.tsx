import { getSource } from '@/lib/source';
import { notFound } from 'next/navigation';
import { generateOGImage } from 'fumadocs-ui/og';
import { readSiteConfig } from '@/lib/site-config';

// Drawn from a page that may have been written a second ago, so this cannot
// be baked at build time any more.
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: RouteContext<'/og/docs/[...slug]'>) {
  const { slug } = await params;
  const source = await getSource();
  const page = source.getPage(slug.slice(0, -1));
  if (!page) notFound();

  const config = readSiteConfig();
  const { accentColor } = config.theme;

  return generateOGImage({
    title: page.data.title,
    description: page.data.description,
    site: config.site.name,
    // The same accent the page is drawn in, so a shared link looks like the
    // site it leads to instead of the library's default pink.
    ...(accentColor ? { primaryColor: accentColor, primaryTextColor: accentColor } : {}),
  });
}
