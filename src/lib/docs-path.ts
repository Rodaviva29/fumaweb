import { MAIN_LOCALE_SEGMENT, docsRoute } from './shared';

/**
 * Serving the documentation without the `/docs` prefix.
 *
 * The pages never move: the route is `src/app/[lang]/docs/[[...slug]]` either
 * way, and with the setting on a public address such as `/guides/intro` is
 * mapped back onto `/docs/guides/intro` before routing. Doing it here rather
 * than with a second catch-all route means there is one docs page, one docs
 * layout, and nothing that can render the same file two different ways.
 *
 * No imports beyond the route constants, so the proxy can use it and a test
 * can call it without a server.
 */

/**
 * First segments that are never a docs page, whatever the content tree holds:
 * the editor, the API and the plain-text endpoints. A top-level folder with
 * one of these names is unreachable while the prefix is off.
 */
const RESERVED = new Set(['editor', 'api', 'og', 'llms.mdx', '_next', '404', MAIN_LOCALE_SEGMENT]);

/** `/en/guides` -> `['/en', '/guides']`; no known prefix -> `['', pathname]`. */
function splitLocale(pathname: string, locales: readonly string[]): [string, string] {
  const segment = pathname.split('/')[1] ?? '';
  if (!locales.includes(segment)) return ['', pathname];

  return [`/${segment}`, pathname.slice(segment.length + 1) || '/'];
}

/**
 * Whether a path could be a docs page once the prefix is gone.
 *
 * A last segment with an extension is a file -- `/icon.svg`, an upload under
 * `/docs-assets`, `/llms.txt` -- except `.md`, which is how a page's Markdown
 * is asked for.
 */
function couldBeDocs(path: string): boolean {
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 0) return true;
  if (RESERVED.has(segments[0])) return false;

  const last = segments[segments.length - 1];
  return !/\.[a-z0-9]+$/i.test(last) || /\.md$/i.test(last);
}

export type DocsPath =
  /** The address is the old, prefixed one: send the browser to the new one. */
  | { redirect: string }
  /** Route as this path: the public one, or its `/docs` equivalent. */
  | { path: string };

/**
 * Where a public address leads while the docs are served without `/docs`.
 *
 * - `/guides/intro` routes as `/docs/guides/intro`, and `/` as `/docs` -- the
 *   docs index is the front page, since it is the page whose address is `/`.
 * - `/docs/guides/intro` still answers, by redirecting: links made before the
 *   setting was turned on keep working, and there is one address per page.
 * - Anything reserved or file-shaped is left exactly as it came.
 *
 * A locale prefix is carried across untouched: `/en/guides` -> `/en/docs/guides`.
 *
 * With `indexPath`, the home page has been kept: `/` is left to it, and the
 * docs index -- which can then no longer be `/` -- answers at that path
 * instead, `/index` by default. `/docs` redirects there like every other old
 * address, so the prefix is gone from the site altogether.
 */
export function docsPathAtRoot(
  pathname: string,
  locales: readonly string[],
  indexPath?: string,
): DocsPath {
  const [locale, rest] = splitLocale(pathname, locales);

  if (indexPath) {
    if (rest === '/') return { path: pathname };
    if (rest === indexPath) return { path: `${locale}${docsRoute}` };
    if (rest === docsRoute) return { redirect: `${locale}${indexPath}` };
  }

  if (rest === docsRoute || rest.startsWith(`${docsRoute}/`)) {
    return { redirect: `${locale}${rest.slice(docsRoute.length)}` || '/' };
  }

  if (!couldBeDocs(rest)) return { path: pathname };

  return { path: `${locale}${docsRoute}${rest === '/' ? '' : rest}` };
}
