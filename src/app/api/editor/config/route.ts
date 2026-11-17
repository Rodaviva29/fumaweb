import { authConfig } from '@/lib/auth/options';
import { readSiteConfig, writeSiteConfig } from '@/lib/site-config';
import { handler, readBody } from '@/lib/editor/respond';
import { invalidateContent } from '@/lib/source';

export const dynamic = 'force-dynamic';

/** Publication settings for the docs site, stored in `docs.config.json`. */
export const GET = handler(async () => ({
  config: readSiteConfig(),
  // Not a setting: whether a reader's Discord roles can be read at all, which
  // takes the Discord app and the guild in the environment. The Access tab
  // says so when they cannot, rather than letting roles be set up for nothing.
  discordRoles: authConfig.configured && authConfig.guildId !== null,
}));

/**
 * The payload is normalised before it is written, so a malformed field falls
 * back to its default instead of breaking the site build.
 */
export const PUT = handler(async (request) => {
  const body = await readBody(request);
  const config = writeSiteConfig(body.config);

  // Page URLs are derived from the settings -- the `/docs` prefix is one --
  // and the page tree caches them, so it is rebuilt along with the save.
  await invalidateContent();

  return { config };
});
