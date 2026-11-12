import { readTree } from '@/lib/editor/content';
import { handler } from '@/lib/editor/respond';
import { docsBaseFor, docsIndexFor, readSiteConfig } from '@/lib/site-config';

export const dynamic = 'force-dynamic';

export const GET = handler(async () => {
  const config = readSiteConfig();
  return { tree: await readTree(docsBaseFor(config), docsIndexFor(config)) };
});
