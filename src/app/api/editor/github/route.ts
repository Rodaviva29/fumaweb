import { ContentError } from '@/lib/editor/content';
import {
  githubConfigured,
  githubStatus,
  publishToGithub,
  pullFromGithub,
} from '@/lib/editor/github';
import { handler, readBody, requireString } from '@/lib/editor/respond';
import { readSiteConfig } from '@/lib/site-config';

export const dynamic = 'force-dynamic';

/**
 * What would be published, what GitHub has that this copy does not, and what
 * changed on both. Without a token or a repository there is nothing to ask
 * GitHub, and the answer says which is missing instead of failing.
 */
export const GET = handler(async () => {
  const { mode, repository } = readSiteConfig().publishing;

  if (mode !== 'github') return { configured: false, missing: 'mode' };
  if (!process.env.GITHUB_TOKEN?.trim()) return { configured: false, missing: 'token' };
  if (!githubConfigured()) return { configured: false, missing: 'repository', repository };

  return githubStatus();
});

/** `publish`: commit this copy's changes. `pull`: bring GitHub's here. */
export const POST = handler(async (request) => {
  if (readSiteConfig().publishing.mode !== 'github') {
    throw new ContentError('Publishing to GitHub is off in Settings > Publishing.', 400);
  }

  const body = await readBody(request);
  const action = requireString(body, 'action');

  if (action === 'publish') {
    return publishToGithub({
      message: requireString(body, 'message', { optional: true }),
      overwrite: body.overwrite === true,
    });
  }

  if (action === 'pull') return pullFromGithub({ takeTheirs: body.takeTheirs === true });

  throw new ContentError('"action" must be "publish" or "pull".', 400);
});
