import {
  importDestinations,
  planImport,
  runImport,
  type ImportOptions,
} from '@/lib/editor/import';
import {
  handler,
  readBody,
  requireBoolean,
  requireString,
  requireStringArray,
} from '@/lib/editor/respond';

export const dynamic = 'force-dynamic';

/**
 * Magic Import: read another documentation site's `llms.txt` and write its
 * pages into `content/docs`.
 *
 * Split across two methods because the two halves are not alike. `POST`
 * fetches one small index and reports what *would* be written -- it changes
 * nothing, and the panel calls it on every keystroke's worth of settings.
 * `PUT` is the one that writes.
 */

/**
 * Fetching forty pages from somebody else's server takes longer than a
 * default serverless timeout allows, and the failure mode without this is the
 * worst kind: a half-finished import with no report of what landed.
 */
export const maxDuration = 300;

/** `GET` lists the folders an import can be pointed at. */
export const GET = handler(async () => ({ destinations: await importDestinations() }));

/** Preview: what this address would import, and where each page would land. */
export const POST = handler(async (request) => {
  const body = await readBody(request);
  return { plan: await planImport(optionsFrom(body)) };
});

/** Run it. `pages` selects a subset; omitted, everything in the plan. */
export const PUT = handler(async (request) => {
  const body = await readBody(request);

  return {
    result: await runImport({
      ...optionsFrom(body),
      pages: body.pages === undefined ? undefined : requireStringArray(body, 'pages'),
    }),
  };
});

function optionsFrom(body: Record<string, unknown>): ImportOptions {
  return {
    url: requireString(body, 'url'),
    sourceLocale: requireString(body, 'sourceLocale', { optional: true }),
    dir: requireString(body, 'dir', { optional: true }),
    overwrite: body.overwrite === undefined ? false : requireBoolean(body, 'overwrite'),
  };
}
