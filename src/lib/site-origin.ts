import 'server-only';

import { headers } from 'next/headers';
import { metadataBaseFor, type SiteConfig } from './site-config';

/**
 * The site's address, for the files that must spell it out in full --
 * `sitemap.xml` and `robots.txt`: the one in Settings, or, if that cannot be
 * read as a URL, the one this request came in on.
 */
export async function siteOrigin(config: SiteConfig): Promise<URL> {
  const configured = metadataBaseFor(config);
  if (configured) return configured;

  const request = await headers();
  const host = request.get('x-forwarded-host') ?? request.get('host') ?? 'localhost:3000';
  const protocol = request.get('x-forwarded-proto') ?? 'http';

  return new URL(`${protocol}://${host}`);
}
