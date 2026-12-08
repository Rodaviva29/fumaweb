import type { MetadataRoute } from 'next';
import { fileUpdatedAt } from '@/lib/page-meta';
import { keepsHome, readSiteConfig } from '@/lib/site-config';
import { siteOrigin } from '@/lib/site-origin';
import { sitemapEntries } from '@/lib/sitemap';
import { getSource } from '@/lib/source';

// The pages are read at request time, so a prerender would freeze the build's
// list into this file -- and a page written in the editor would never appear.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const config = readSiteConfig();

  // While the site shows the maintenance notice there is nothing for a
  // crawler to record; the layout tells it not to index the notice either.
  if (config.maintenance.enabled) return [];

  // The public site, whoever asks: never a page restricted to Discord roles,
  // even for a signed-in editor, and never a draft -- both are dropped from
  // the source before it gets here.
  const source = await getSource();

  return sitemapEntries({
    origin: await siteOrigin(config),
    pages: source.getPages(),
    i18n: config.i18n,
    hasHome: !config.home.redirect && (!config.home.docsAtRoot || keepsHome(config)),
    updatedAt: fileUpdatedAt,
  });
}
