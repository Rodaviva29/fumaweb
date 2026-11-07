import { source } from '@/lib/source';
import { notFound } from 'next/navigation';
import { generateOGImage } from 'fumadocs-ui/og';
import { getPageImageUrl } from '@/lib/shared';
import { readSiteConfig } from '@/lib/site-config';

export const revalidate = false;

export async function GET(_req: Request, { params }: RouteContext<'/og/docs/[...slug]'>) {
  const { slug } = await params;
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

export function generateStaticParams() {
  return source.getPages().map((page) => ({
    lang: page.locale,
    slug: getPageImageUrl(page).segments,
  }));
}
