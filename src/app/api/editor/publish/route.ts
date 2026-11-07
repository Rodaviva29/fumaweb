import { setPagesDraft } from '@/lib/editor/publish';
import { handler, readBody, requireBoolean, requireStringArray } from '@/lib/editor/respond';

export const dynamic = 'force-dynamic';

/**
 * Publish or unpublish several pages at once.
 *
 * `published: true` removes the `draft` flag, `false` adds it -- the request
 * says what the pages should end up as, rather than which flag to set, so a
 * caller never has to reason about the inversion.
 */
export const PATCH = handler(async (request) => {
  const body = await readBody(request);
  const published = requireBoolean(body, 'published');

  return setPagesDraft(requireStringArray(body, 'paths'), !published);
});
