'use client';

import { createAuthClient } from 'better-auth/react';

/**
 * Browser-side auth: Discord through Better Auth, or an editor token through
 * `/api/editor-auth`. Who may edit is decided on the server either way.
 */
export const authClient = createAuthClient();

export function signInWithDiscord(callbackURL = '/editor') {
  return authClient.signIn.social({ provider: 'discord', callbackURL });
}

/** Trade a token for a session cookie. Throws with the server's reason when it is refused. */
export async function signInWithToken(token: string): Promise<void> {
  const response = await fetch('/api/editor-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? 'Could not sign in.');
  }
}

/**
 * Sign out of whichever session this is. Both are ended, rather than asking
 * which: one of the two calls simply has nothing to do.
 */
export async function signOut() {
  await Promise.allSettled([
    fetch('/api/editor-auth', { method: 'DELETE' }),
    authClient.signOut(),
  ]);
}
