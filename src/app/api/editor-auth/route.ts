import { NextResponse } from 'next/server';
import { authConfig, isProduction } from '@/lib/auth/options';
import { TOKEN_COOKIE, TOKEN_SESSION_SECONDS, editorTokens, matchToken, sessionValue } from '@/lib/auth/token';

export const dynamic = 'force-dynamic';

/**
 * Signing in and out with an editor token. Outside `/api/editor`, whose
 * routes all require a sign-in already, and outside `/api/auth`, which is
 * Better Auth's.
 */

/** Only a form on this site may sign somebody in; a page elsewhere cannot plant a session. */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

const cookie = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: isProduction,
  path: '/',
};

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Cross-origin request.' }, { status: 403 });

  const tokens = editorTokens();
  if (tokens.length === 0) {
    return NextResponse.json({ error: 'Token sign-in is not set up on this server.' }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const presented = typeof body?.token === 'string' ? body.token : '';
  const entry = presented ? matchToken(presented, tokens) : null;

  if (!entry) {
    // a guess costs a second, which makes guessing a long token hopeless
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return NextResponse.json({ error: 'That token is not valid.' }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true, name: entry.name });
  response.cookies.set(TOKEN_COOKIE, sessionValue(entry, authConfig.secret), {
    ...cookie,
    maxAge: TOKEN_SESSION_SECONDS,
  });
  return response;
}

export function DELETE(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Cross-origin request.' }, { status: 403 });

  const response = NextResponse.json({ ok: true });
  response.cookies.set(TOKEN_COOKIE, '', { ...cookie, maxAge: 0 });
  return response;
}
