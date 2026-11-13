import { NextRequest, NextResponse } from 'next/server';
import { isMarkdownPreferred, rewritePath } from 'fumadocs-core/negotiation';
import { docsPathAtRoot } from '@/lib/docs-path';
import { MAIN_LOCALE_SEGMENT, docsContentRoute, docsRoute } from '@/lib/shared';
import { docsIndexFor, keepsHome, readSiteConfig } from '@/lib/site-config';

const { rewrite: rewriteDocs } = rewritePath(
  `${docsRoute}{/*path}`,
  `${docsContentRoute}{/*path}/content.md`,
);
const { rewrite: rewriteSuffix } = rewritePath(
  `${docsRoute}{/*path}.md`,
  `${docsContentRoute}{/*path}/content.md`,
);

/**
 * The languages a URL may start with: the ones in Settings, which can be
 * added to at any time. Read per request -- the file is cached by mtime -- and
 * none at all if it cannot be read, so every path is the main language's.
 */
function localePrefixes(): string[] {
  try {
    return readSiteConfig().i18n.locales;
  } catch {
    return [];
  }
}

/** `/pt-br/docs/x` is already addressed to a language. */
function hasLocalePrefix(pathname: string): boolean {
  return localePrefixes().some(
    (locale) => pathname === `/${locale}` || pathname.startsWith(`/${locale}/`),
  );
}

/**
 * The site's pages live under `/[lang]`, but the main language keeps the bare
 * URLs: `/docs/intro` is not a redirect to `/en/docs/intro`.
 *
 * Which language that is comes from the settings, which this cannot read --
 * it runs in the Edge runtime. So it rewrites onto a constant segment and
 * lets the route resolve it. Only the site's own routes are mapped: the
 * editor, the API and the plain-text endpoints are not translated.
 */
function localeRewrite(pathname: string): string | null {
  if (hasLocalePrefix(pathname)) return null;
  if (pathname !== '/' && pathname !== docsRoute && !pathname.startsWith(`${docsRoute}/`)) {
    return null;
  }

  return `/${MAIN_LOCALE_SEGMENT}${pathname === '/' ? '' : pathname}`;
}

/** Whether the prefix is off, and where the docs index lives if the home page was kept. */
function homeSettings(): { docsAtRoot: boolean; indexPath?: string } {
  try {
    const config = readSiteConfig();
    return {
      docsAtRoot: config.home.docsAtRoot,
      indexPath: keepsHome(config) ? docsIndexFor(config) : undefined,
    };
  } catch {
    return { docsAtRoot: false };
  }
}

export default function proxy(request: NextRequest) {
  // the stand-in segment is internal; asking for it directly is not a URL
  if (request.nextUrl.pathname.startsWith(`/${MAIN_LOCALE_SEGMENT}/`)) {
    return NextResponse.rewrite(new URL('/404', request.nextUrl));
  }

  // With the `/docs` prefix turned off in Settings, a public address is
  // mapped back onto the `/docs` route it is served by, and everything below
  // runs on that. The setting is read here because the proxy runs in the
  // Node.js runtime; a settings file that cannot be read leaves the prefix on.
  let pathname = request.nextUrl.pathname;

  // Uploaded pictures are read from disk by a route rather than served from
  // `public/`, which only knows the files that were there at start-up.
  if (pathname.startsWith('/docs-assets/')) {
    return NextResponse.rewrite(
      new URL(`/api/asset/${pathname.slice('/docs-assets/'.length)}`, request.nextUrl),
    );
  }

  const { docsAtRoot, indexPath } = homeSettings();

  if (docsAtRoot) {
    const mapped = docsPathAtRoot(pathname, localePrefixes(), indexPath);

    if ('redirect' in mapped) {
      const target = request.nextUrl.clone();
      target.pathname = mapped.redirect;
      // temporary: a permanent one is cached by the browser, and would go on
      // redirecting after the setting was turned back off
      return NextResponse.redirect(target, 307);
    }

    pathname = mapped.path;
  }

  const result = rewriteSuffix(pathname);
  if (result) {
    return NextResponse.rewrite(new URL(result, request.nextUrl));
  }

  if (isMarkdownPreferred(request)) {
    const result = rewriteDocs(pathname);

    if (result) {
      return NextResponse.rewrite(new URL(result, request.nextUrl), {
        // this URL has two representations, selected by `Accept`
        headers: { Vary: 'Accept' },
      });
    }
  }

  const localised = localeRewrite(pathname);
  if (localised) {
    return NextResponse.rewrite(new URL(localised, request.nextUrl));
  }

  // already addressed to a language, but still mapped onto `/docs`
  if (pathname !== request.nextUrl.pathname) {
    return NextResponse.rewrite(new URL(pathname, request.nextUrl));
  }

  return NextResponse.next();
}
