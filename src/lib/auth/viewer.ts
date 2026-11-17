import 'server-only';

import { headers } from 'next/headers';
import { cache } from 'react';
import { EVERYTHING, PUBLIC_VIEWER, type Viewer } from '../access-rules';
import { getDocsLlms, getSource, hasRestrictedContent } from '../source';
import { getEditorAccess } from './access';
import { authConfig } from './options';
import { editorTokens } from './token';

/**
 * Who is reading the site, for the pages and folders restricted to Discord
 * roles.
 *
 * The same sign-in as the editor's, read for a different question: not "may
 * they edit" but "which roles do they hold". Somebody who may edit reads
 * everything -- they could open any page in the editor anyway.
 */
export interface ViewerState {
  viewer: Viewer;
  /** Signed in with Discord, whether or not that grants anything. */
  user: { name: string; image: string | null } | null;
  /**
   * Whether signing in could change what they see: Discord is set up, with
   * the guild whose roles the pages name. Without it nobody can be shown to
   * hold a role, and a restricted page is only read by the editors.
   */
  canSignIn: boolean;
  /** Why their roles could not be read, when they could not: what to do about it. */
  problem: string | null;
}

/** Roles are a guild's: with no guild configured there are none to hold. */
function rolesAvailable(): boolean {
  return authConfig.configured && authConfig.guildId !== null;
}

async function resolveViewer(requestHeaders: Headers): Promise<ViewerState> {
  const canSignIn = rolesAvailable();
  const anonymous: ViewerState = { viewer: PUBLIC_VIEWER, user: null, canSignIn, problem: null };

  // Nothing to sign in with is the unprotected local editor (or a disabled
  // one): `getEditorAccess` says which. Otherwise a request with no cookie
  // is nobody, and is not worth a session lookup to find that out.
  const signInExists = authConfig.configured || editorTokens().length > 0;
  if (signInExists && !requestHeaders.get('cookie')) return anonymous;

  const access = await getEditorAccess(requestHeaders);

  switch (access.status) {
    case 'allowed':
      return {
        viewer: EVERYTHING,
        user: access.user ? { name: access.user.name, image: access.user.image } : null,
        canSignIn,
        problem: null,
      };

    case 'forbidden':
      return {
        viewer: { all: false, roles: access.roles },
        user: { name: access.user.name, image: access.user.image },
        canSignIn,
        problem: access.checked ? null : access.reason,
      };

    default:
      return anonymous;
  }
}

/**
 * The reader of this request. Asked for by the layout, the page and the
 * navbar in one render, so it is resolved once for all of them.
 */
export const currentViewer = cache(async (): Promise<ViewerState> => resolveViewer(await headers()));

/**
 * The site as this request's reader may see it: the public pages, plus the
 * restricted ones their roles open.
 *
 * With nothing restricted this is the public source and nobody's session is
 * looked at -- a site that does not use the feature does not pay for it.
 */
export async function getViewerSource() {
  const source = await getSource();
  if (!hasRestrictedContent()) return source;

  return getSource((await currentViewer()).viewer);
}

/** `llms.txt` and the Markdown of a page, for the same reader. */
export async function getViewerLlms() {
  await getSource();
  if (!hasRestrictedContent()) return getDocsLlms();

  return getDocsLlms((await currentViewer()).viewer);
}

/**
 * Whether the site has restricted pages this reader is not seeing yet, or is
 * seeing because they signed in: when the navbar offers to sign in or out.
 */
export async function viewerSession(): Promise<
  { state: 'none' } | { state: 'anonymous' } | { state: 'signed-in'; name: string }
> {
  await getSource();
  if (!hasRestrictedContent() || !rolesAvailable()) return { state: 'none' };

  const { user } = await currentViewer();
  return user ? { state: 'signed-in', name: user.name } : { state: 'anonymous' };
}
