import 'server-only';

import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { nextCookies } from 'better-auth/next-js';
import { DATABASE_FILE, DATA_DIR, authConfig } from './options';

/**
 * Better Auth, backed by SQLite.
 *
 * `node:sqlite` ships with Node 22.5+, so the editor needs no native module
 * and no database server; the file lives in `.data/` and is gitignored.
 */

fs.mkdirSync(DATA_DIR, { recursive: true });

const database = new DatabaseSync(DATABASE_FILE);

const options = {
  database,
  secret: authConfig.secret,
  baseURL: authConfig.baseURL,

  // Only Discord. There is no password login to leave unprotected.
  emailAndPassword: { enabled: false },

  socialProviders: authConfig.configured
    ? {
        discord: {
          clientId: authConfig.clientId,
          clientSecret: authConfig.clientSecret,
          // Added on top of Discord's defaults (`identify email`), so listing
          // those again would only duplicate them in the consent screen.
          //
          // `guilds.members.read` lets us read the signed-in user's roles in
          // one specific guild; it cannot list their other servers.
          scope: ['guilds.members.read'],
        },
      }
    : {},

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },

  advanced: {
    database: { joins: true },
  },

  plugins: [nextCookies()],
} satisfies Parameters<typeof betterAuth>[0];

/* -------------------------------------------------------------------------- */
/*  Schema                                                                    */
/* -------------------------------------------------------------------------- */

let migrated: Promise<void> | null = null;

/**
 * Create the tables on first use. A docs editor should start with `pnpm dev`
 * and nothing else, so there is no separate migration step to forget.
 */
export function ensureAuthSchema(): Promise<void> {
  migrated ??= (async () => {
    const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(options);
    if (toBeCreated.length === 0 && toBeAdded.length === 0) return;

    await runMigrations();
    console.info(
      `[auth] prepared ${toBeCreated.length} table(s) in ${DATABASE_FILE.replace(process.cwd(), '.')}`,
    );
  })().catch((error) => {
    // let the next call retry rather than caching a failure forever
    migrated = null;
    throw error;
  });

  return migrated;
}

// `betterAuth()` validates the schema as it is constructed, so the tables have
// to exist first or every import logs a mismatch. A failure here is logged
// rather than thrown: route handlers call `ensureAuthSchema()` again and can
// surface a real error to the caller.
await ensureAuthSchema().catch((error) => {
  console.error('[auth] could not prepare the database', error);
});

export const auth = betterAuth(options);
