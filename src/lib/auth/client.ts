'use client';

import { createAuthClient } from 'better-auth/react';

/**
 * Browser-side auth. Only Discord sign-in and sign-out are used; everything
 * about guild roles is decided on the server.
 */
export const authClient = createAuthClient();

export function signInWithDiscord(callbackURL = '/editor') {
  return authClient.signIn.social({ provider: 'discord', callbackURL });
}

export function signOut() {
  return authClient.signOut();
}
