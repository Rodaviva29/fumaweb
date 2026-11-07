import { NextRequest, NextResponse } from 'next/server';
import { isMarkdownPreferred, rewritePath } from 'fumadocs-core/negotiation';
import { LOCALE_PREFIXES, MAIN_LOCALE_SEGMENT, docsContentRoute, docsRoute } from '@/lib/shared';

const { rewrite: rewriteDocs } = rewritePath(
  `${docsRoute}{/*path}`,
  `${docsContentRoute}{/*path}/content.md`,
);
const { rewrite: rewriteSuffix } = rewritePath(
  `${docsRoute}{/*path}.md`,
  `${docsContentRoute}{/*path}/content.md`,
);

/** `/pt-br/docs/x` is already addressed to a language. */
function hasLocalePrefix(pathname: string): boolean {
  return LOCALE_PREFIXES.some(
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

export default function proxy(request: NextRequest) {
  // the stand-in segment is internal; asking for it directly is not a URL
  if (request.nextUrl.pathname.startsWith(`/${MAIN_LOCALE_SEGMENT}/`)) {
    return NextResponse.rewrite(new URL('/404', request.nextUrl));
  }

  const result = rewriteSuffix(request.nextUrl.pathname);
  if (result) {
    return NextResponse.rewrite(new URL(result, request.nextUrl));
  }

  if (isMarkdownPreferred(request)) {
    const result = rewriteDocs(request.nextUrl.pathname);

    if (result) {
      return NextResponse.rewrite(new URL(result, request.nextUrl), {
        // this URL has two representations, selected by `Accept`
        headers: { Vary: 'Accept' },
      });
    }
  }

  const localised = localeRewrite(request.nextUrl.pathname);
  if (localised) {
    return NextResponse.rewrite(new URL(localised, request.nextUrl));
  }

  return NextResponse.next();
}
