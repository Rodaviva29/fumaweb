import { readSiteConfig, writeSiteConfig } from '@/lib/site-config';
import { handler, readBody } from '@/lib/editor/respond';

export const dynamic = 'force-dynamic';

/** Publication settings for the docs site, stored in `docs.config.json`. */
export const GET = handler(async () => ({ config: readSiteConfig() }));

/**
 * The payload is normalised before it is written, so a malformed field falls
 * back to its default instead of breaking the site build.
 */
export const PUT = handler(async (request) => {
  const body = await readBody(request);
  return { config: writeSiteConfig(body.config) };
});
