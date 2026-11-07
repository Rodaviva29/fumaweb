import 'server-only';

const DISCORD_API = 'https://discord.com/api/v10';

/** How long a guild lookup is reused before Discord is asked again. */
const CACHE_SECONDS = Number(process.env.DISCORD_ROLE_CACHE_SECONDS ?? 60);

export interface GuildMembership {
  /** False when Discord says the user is not in the guild (404). */
  member: boolean;
  roles: string[];
  nickname: string | null;
}

interface CacheEntry {
  expiresAt: number;
  value: GuildMembership;
}

const cache = new Map<string, CacheEntry>();

export function forgetMembership(userId: string): void {
  cache.delete(userId);
}

export class DiscordLookupError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'DiscordLookupError';
  }
}

/**
 * Read the signed-in user's membership and roles in one guild.
 *
 * Uses `GET /users/@me/guilds/{id}/member`, which the `guilds.members.read`
 * scope grants for that guild only -- it cannot enumerate the user's other
 * servers, so this asks for no more access than the check needs.
 *
 * Results are cached briefly per user: a role change in Discord takes effect
 * within `DISCORD_ROLE_CACHE_SECONDS`, without a Discord call on every request.
 */
export async function fetchGuildMembership(
  userId: string,
  accessToken: string,
  guildId: string,
): Promise<GuildMembership> {
  const key = `${userId}:${guildId}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  let response: Response;
  try {
    response = await fetch(`${DISCORD_API}/users/@me/guilds/${guildId}/member`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
  } catch (error) {
    // A network blip should not look like "you were removed from the guild".
    if (cached) return cached.value;
    throw new DiscordLookupError(
      `Could not reach Discord: ${error instanceof Error ? error.message : String(error)}`,
      true,
    );
  }

  if (response.status === 404) {
    return remember(key, { member: false, roles: [], nickname: null });
  }

  if (response.status === 429) {
    if (cached) return cached.value;
    throw new DiscordLookupError('Discord rate limited the role check. Try again shortly.', true);
  }

  if (response.status === 401 || response.status === 403) {
    throw new DiscordLookupError(
      'Discord rejected the stored token. Sign out and sign in again to re-grant access.',
      false,
    );
  }

  if (!response.ok) {
    if (cached) return cached.value;
    throw new DiscordLookupError(`Discord returned ${response.status}.`, true);
  }

  const body = (await response.json()) as { roles?: unknown; nick?: unknown };
  const roles = Array.isArray(body.roles) ? body.roles.map(String) : [];

  return remember(key, {
    member: true,
    roles,
    nickname: typeof body.nick === 'string' ? body.nick : null,
  });
}

function remember(key: string, value: GuildMembership): GuildMembership {
  cache.set(key, { value, expiresAt: Date.now() + CACHE_SECONDS * 1000 });
  return value;
}
