import { NextResponse } from 'next/server';
import { getEditorAccess } from '@/lib/auth/access';
import { ContentError } from './errors';

/**
 * Wrap an editor route handler: enforce access, turn `ContentError` into its
 * status code, and never leak a stack trace.
 *
 * Every editor route goes through here, so the API and the `/editor` page are
 * guarded by exactly the same check.
 */
export function handler(run: (request: Request) => Promise<unknown>) {
  return async (request: Request): Promise<NextResponse> => {
    try {
      const denial = await denyRequest(request);
      if (denial) return denial;

      return NextResponse.json((await run(request)) ?? { ok: true });
    } catch (error) {
      if (error instanceof ContentError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }

      console.error('[editor api]', error);
      return NextResponse.json({ error: 'Unexpected server error.' }, { status: 500 });
    }
  };
}

export async function denyRequest(request: Request): Promise<NextResponse | null> {
  const access = await getEditorAccess(request.headers);

  switch (access.status) {
    case 'allowed':
      return null;

    case 'anonymous':
      return NextResponse.json(
        { error: 'Sign in with Discord to edit.', code: 'unauthenticated' },
        { status: 401 },
      );

    case 'forbidden':
      return NextResponse.json(
        { error: access.reason, code: 'forbidden' },
        { status: 403 },
      );

    case 'disabled':
      return NextResponse.json({ error: access.reason, code: 'disabled' }, { status: 403 });
  }
}

/** Read and shallow-validate a JSON body. */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new ContentError('Expected a JSON object body.', 400);
    }
    return body as Record<string, unknown>;
  } catch (error) {
    if (error instanceof ContentError) throw error;
    throw new ContentError('Invalid JSON body.', 400);
  }
}

export function requireString(
  body: Record<string, unknown>,
  key: string,
  options?: { optional?: boolean },
): string {
  const value = body[key];

  if (typeof value === 'string') return value;
  if (options?.optional && (value === undefined || value === null)) return '';

  throw new ContentError(`Expected "${key}" to be a string.`, 400);
}

export function requireBoolean(body: Record<string, unknown>, key: string): boolean {
  const value = body[key];
  if (typeof value === 'boolean') return value;

  throw new ContentError(`Expected "${key}" to be a boolean.`, 400);
}

export function requireStringArray(body: Record<string, unknown>, key: string): string[] {
  const value = body[key];
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new ContentError(`Expected "${key}" to be an array of strings.`, 400);
  }

  return value as string[];
}
