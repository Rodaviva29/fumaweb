import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { PolicySummary } from './policy';

/**
 * Editor authentication settings, read from the environment.
 *
 * Two ways in: Discord, where access is granted by guild membership and role,
 * and a token from `FUMAWEB_EDITOR_TOKENS` -- see `token.ts`. Either, both, or
 * neither may be set up. Nothing here is sent to the browser.
 */

export const DATA_DIR = path.join(process.cwd(), '.data');
export const DATABASE_FILE = path.join(DATA_DIR, 'auth.sqlite');

function list(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * A stable secret without any setup. Better Auth signs sessions with it, so it
 * has to survive a restart; a generated file does that without asking the
 * developer to invent one before the editor will start.
 */
function resolveSecret(): string {
  const fromEnv = process.env.BETTER_AUTH_SECRET?.trim();
  if (fromEnv) return fromEnv;

  const file = path.join(DATA_DIR, 'auth-secret');
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch {
    /* fall through and create one */
  }

  const generated = randomBytes(32).toString('hex');
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(file, `${generated}\n`, { encoding: 'utf8', mode: 0o600 });
  return generated;
}

export interface AuthConfig {
  /** Discord credentials are present, so sign-in is possible and enforced. */
  configured: boolean;
  clientId: string;
  clientSecret: string;
  /** Required guild. When unset, any Discord account may sign in. */
  guildId: string | null;
  /** Any one of these roles grants editor access. Empty means "any member". */
  roleIds: string[];
  secret: string;
  baseURL: string;
}

export const authConfig: AuthConfig = {
  configured: Boolean(
    process.env.DISCORD_CLIENT_ID?.trim() && process.env.DISCORD_CLIENT_SECRET?.trim(),
  ),
  clientId: process.env.DISCORD_CLIENT_ID?.trim() ?? '',
  clientSecret: process.env.DISCORD_CLIENT_SECRET?.trim() ?? '',
  guildId: process.env.DISCORD_GUILD_ID?.trim() || null,
  roleIds: list(process.env.DISCORD_EDITOR_ROLE_IDS),
  secret: resolveSecret(),
  baseURL: process.env.BETTER_AUTH_URL?.trim() || 'http://localhost:3000',
};

export const isProduction = process.env.NODE_ENV === 'production';

/**
 * With no Discord app configured the editor is open locally and closed in
 * production. `FUMAWEB_EDITOR=enabled` forces it open, which is only
 * reasonable behind another layer of authentication.
 */
export const unauthenticatedAccessAllowed =
  !isProduction || process.env.FUMAWEB_EDITOR === 'enabled';

/** Whether `FUMAWEB_EDITOR_TOKENS` holds any token. Read here, so the policy can say so. */
function tokensConfigured(): boolean {
  return Boolean(process.env.FUMAWEB_EDITOR_TOKENS?.trim());
}

/** The current policy, for the sign-in screens to put into words. */
export function describePolicy(): PolicySummary {
  return {
    discord: !authConfig.configured
      ? 'none'
      : !authConfig.guildId
        ? 'account'
        : authConfig.roleIds.length === 0
          ? 'guild'
          : 'roles',
    roleCount: authConfig.roleIds.length,
    token: tokensConfigured(),
    unprotected: unauthenticatedAccessAllowed,
  };
}
