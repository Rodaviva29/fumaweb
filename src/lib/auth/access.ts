import 'server-only';

import { DiscordLookupError, fetchGuildMembership } from './discord';
import { authConfig, describePolicy, unauthenticatedAccessAllowed } from './options';
import { evaluateMembership, type PolicySummary } from './policy';
import { auth, ensureAuthSchema } from './server';
import { editorTokens, readTokenSession } from './token';

export interface EditorUser {
  id: string;
  name: string;
  email: string | null;
  image: string | null;
}

export type EditorAccess =
  /** Signed in and authorised, or running locally with no Discord app set up. */
  | { status: 'allowed'; user: EditorUser | null; roles: string[]; unprotected: boolean }
  /** No session: show the sign-in screen, with the ways in that are set up. */
  | { status: 'anonymous'; policy: PolicySummary; methods: SignInMethods }
  /** Signed in, but not a member or missing the required role. */
  | {
      status: 'forbidden';
      user: EditorUser;
      /** Their roles in the guild, which a restricted page is read against. */
      roles: string[];
      reason: string;
      policy: PolicySummary;
      /**
       * Discord answered and the roles are what they are. False when they
       * could not be read -- no token, Discord unreachable -- and `reason`
       * says what to do about it.
       */
      checked: boolean;
    }
  /** Editing is switched off entirely (production without a Discord app). */
  | { status: 'disabled'; reason: string };

/** The ways in: Discord, a token from `FUMAWEB_EDITOR_TOKENS`, or both. */
export interface SignInMethods {
  discord: boolean;
  token: boolean;
}

/**
 * The single authority on who may use the editor. The `/editor` page and every
 * `/api/editor/*` route call this, so the UI and the API can never disagree
 * about who is allowed in.
 */
export async function getEditorAccess(headers: Headers): Promise<EditorAccess> {
  const tokens = editorTokens();
  const methods: SignInMethods = { discord: authConfig.configured, token: tokens.length > 0 };

  if (!methods.discord && !methods.token) {
    if (!unauthenticatedAccessAllowed) {
      return {
        status: 'disabled',
        reason:
          'The editor is disabled: no Discord app is configured and this is a production build.',
      };
    }

    // Local convenience: the editor works before you set Discord up, and says so.
    return { status: 'allowed', user: null, roles: [], unprotected: true };
  }

  // A token sign-in is checked first: it needs no database and no Discord.
  const signedIn = methods.token
    ? readTokenSession(headers.get('cookie'), authConfig.secret, tokens)
    : null;
  if (signedIn) {
    return {
      status: 'allowed',
      user: { id: `token:${signedIn.name}`, name: signedIn.name, email: null, image: null },
      roles: [],
      unprotected: false,
    };
  }

  if (!methods.discord) return { status: 'anonymous', policy: describePolicy(), methods };

  await ensureAuthSchema();

  const session = await auth.api.getSession({ headers });
  if (!session) return { status: 'anonymous', policy: describePolicy(), methods };

  const user: EditorUser = {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email ?? null,
    image: session.user.image ?? null,
  };

  // No guild configured: any Discord account that signs in may edit.
  if (!authConfig.guildId) {
    return { status: 'allowed', user, roles: [], unprotected: false };
  }

  const forbidden = (reason: string, roles: string[] = [], checked = false): EditorAccess => ({
    status: 'forbidden',
    user,
    roles,
    reason,
    policy: describePolicy(),
    checked,
  });

  let accessToken: string | undefined;
  try {
    const accounts = await auth.api.listUserAccounts({ headers });
    const discord = accounts.find((account) => account.providerId === 'discord');
    if (!discord) return forbidden('No Discord account is linked to this session.');

    // Better Auth refreshes the token first when it has expired. The account
    // row id is the selector here, not the provider name.
    const token = await auth.api.getAccessToken({
      body: { accountId: discord.id },
      headers,
    });
    accessToken = token.accessToken;
  } catch {
    return forbidden(
      'Could not read your Discord token. Sign out and sign in again to re-grant access.',
    );
  }

  if (!accessToken) {
    return forbidden('No Discord access token is stored for this session. Sign in again.');
  }

  let membership;
  try {
    membership = await fetchGuildMembership(user.id, accessToken, authConfig.guildId);
  } catch (error) {
    if (error instanceof DiscordLookupError) return forbidden(error.message);
    throw error;
  }

  const decision = evaluateMembership(membership, authConfig.roleIds);
  if (!decision.allowed) return forbidden(decision.reason, membership.roles, true);

  return { status: 'allowed', user, roles: membership.roles, unprotected: false };
}

/** What the editor UI is allowed to know about the signed-in user. */
export interface EditorIdentity {
  name: string;
  image: string | null;
  unprotected: boolean;
}

export function toIdentity(access: EditorAccess): EditorIdentity | null {
  if (access.status !== 'allowed') return null;

  return {
    name: access.user?.name ?? 'Local editor',
    image: access.user?.image ?? null,
    unprotected: access.unprotected,
  };
}
