import type { MetadataRoute } from 'next';
import { readSiteConfig } from '@/lib/site-config';
import { siteOrigin } from '@/lib/site-origin';

// The site's address is a setting, which can change while the server runs.
export const dynamic = 'force-dynamic';

/**
 * Where crawlers find the sitemap, and the two places they have no use for:
 * the editor, which is a sign-in screen to them, and the API.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = await siteOrigin(readSiteConfig());

  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/editor', '/api/'] },
    sitemap: new URL('/sitemap.xml', origin).toString(),
  };
}
