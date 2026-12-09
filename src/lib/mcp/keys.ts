import 'server-only';

import { randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ContentError } from '@/lib/editor/errors';
import {
  FULL_GRANT,
  normaliseFolders,
  normalisePermissions,
  type McpGrant,
  type McpPermission,
} from './permissions';

/**
 * The API keys an AI client presents to the MCP endpoint, as `Authorization:
 * Bearer <token>`, each with a name and what it may do.
 *
 * They are made in Settings and kept in `.data/`, next to the auth secret,
 * and never in `docs.config.json` -- which may be committed, and is sent to
 * the editor's browser whole. `FUMAWEB_MCP_TOKEN` in the environment is one
 * more key, with full access, for a deployment that manages its secrets.
 *
 * No key, no endpoint: the MCP server can rewrite every page, so it is off
 * until somebody who can edit makes one.
 */

const DATA_DIR = path.join(process.cwd(), '.data');
const KEYS_FILE = path.join(DATA_DIR, 'mcp-keys.json');
/** Where the single token lived before keys had names; read once, then folded in. */
const LEGACY_TOKEN_FILE = path.join(DATA_DIR, 'mcp-token');

/**
 * The shape of the keys file. 2 added `pages:private`: a key from before
 * that could do everything keeps doing everything, and every other key
 * stops seeing private pages, which it was never meant to.
 */
const VERSION = 2;

/** Every permission there was in version 1: a key that had them all had full access. */
const V1_FULL = FULL_GRANT.permissions.filter((permission) => permission !== 'pages:private');

/** How often a key's "last used" is written: not on every request of a busy client. */
const LAST_USED_RESOLUTION = 60_000;

const NAME_LENGTH = 60;

export interface McpKey {
  id: string;
  name: string;
  token: string;
  permissions: McpPermission[];
  folders: string[];
  createdAt: number;
  lastUsedAt: number | null;
}

/** Who is calling, once the token has been recognised. */
export interface McpCaller extends McpGrant {
  /** The key's id, or `env` for `FUMAWEB_MCP_TOKEN`. */
  id: string;
  name: string;
}

function newToken(): string {
  return `fmw_${randomBytes(24).toString('base64url')}`;
}

function sanitise(entry: unknown): McpKey | null {
  if (!entry || typeof entry !== 'object') return null;
  const raw = entry as Record<string, unknown>;
  if (typeof raw.id !== 'string' || typeof raw.token !== 'string' || raw.token.length < 16) return null;

  return {
    id: raw.id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, NAME_LENGTH) : 'MCP',
    token: raw.token,
    permissions: normalisePermissions(raw.permissions),
    folders: normaliseFolders(raw.folders),
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : 0,
    lastUsedAt: typeof raw.lastUsedAt === 'number' ? raw.lastUsedAt : null,
  };
}

function writeStore(keys: McpKey[]): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  // written beside and renamed over, so a crash mid-write cannot leave half
  // a file that locks every client out
  const temporary = `${KEYS_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify({ version: VERSION, keys }, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(temporary, KEYS_FILE);
}

/** A site from before named keys: its token becomes a key with the full access it always had. */
function migrateLegacyToken(): McpKey[] {
  let token = '';
  try {
    token = fs.readFileSync(LEGACY_TOKEN_FILE, 'utf8').trim();
  } catch {
    return [];
  }
  if (!token) return [];

  const keys: McpKey[] = [
    {
      id: randomBytes(6).toString('hex'),
      name: 'MCP',
      token,
      permissions: [...FULL_GRANT.permissions],
      folders: [],
      createdAt: Date.now(),
      lastUsedAt: null,
    },
  ];
  writeStore(keys);
  fs.rmSync(LEGACY_TOKEN_FILE, { force: true });
  return keys;
}

function readStore(): McpKey[] {
  let text: string;
  try {
    text = fs.readFileSync(KEYS_FILE, 'utf8');
  } catch {
    return migrateLegacyToken();
  }

  let parsed: { version?: unknown; keys?: unknown };
  try {
    parsed = JSON.parse(text) as typeof parsed;
  } catch {
    // a broken file must not read as "no keys" -- the next key made would
    // overwrite it, and every other client's key with it
    throw new ContentError(`${path.relative(process.cwd(), KEYS_FILE)} cannot be read: fix it or delete it.`, 500);
  }

  const keys = (Array.isArray(parsed.keys) ? parsed.keys : []).map(sanitise).filter((key): key is McpKey => key !== null);
  if (parsed.version === VERSION) return keys;

  // once, from version 1: full access stays full, private pages included
  const upgraded = keys.map((key) =>
    V1_FULL.every((permission) => key.permissions.includes(permission))
      ? { ...key, permissions: normalisePermissions([...key.permissions, 'pages:private']) }
      : key,
  );
  writeStore(upgraded);
  return upgraded;
}

function envToken(): string | null {
  return process.env.FUMAWEB_MCP_TOKEN?.trim() || null;
}

/** Whether `FUMAWEB_MCP_TOKEN` is set: a full-access key that Settings shows but cannot change. */
export function hasEnvToken(): boolean {
  return envToken() !== null;
}

export function listKeys(): McpKey[] {
  return readStore();
}

/** Whether any token at all opens the endpoint. */
export function mcpEnabled(): boolean {
  return hasEnvToken() || readStore().length > 0;
}

function cleanName(value: unknown, fallback: string): string {
  const name = typeof value === 'string' ? value.trim().slice(0, NAME_LENGTH) : '';
  return name || fallback;
}

function requirePermissions(value: unknown): McpPermission[] {
  const permissions = normalisePermissions(value);
  if (permissions.length === 0) throw new ContentError('A key needs at least one permission.', 400);
  return permissions;
}

export function createKey(input: { name?: unknown; permissions?: unknown; folders?: unknown }): McpKey {
  const keys = readStore();
  const key: McpKey = {
    id: randomBytes(6).toString('hex'),
    name: cleanName(input.name, `MCP ${keys.length + 1}`),
    token: newToken(),
    permissions: requirePermissions(input.permissions),
    folders: normaliseFolders(input.folders),
    createdAt: Date.now(),
    lastUsedAt: null,
  };
  writeStore([...keys, key]);
  return key;
}

function change(id: string, update: (key: McpKey) => McpKey): McpKey {
  const keys = readStore();
  const index = keys.findIndex((key) => key.id === id);
  if (index === -1) throw new ContentError('That key no longer exists.', 404);

  const next = update(keys[index]);
  writeStore(keys.map((key, i) => (i === index ? next : key)));
  return next;
}

/** A new name, permissions or folders; whatever is left out stays as it was. */
export function updateKey(
  id: string,
  input: { name?: unknown; permissions?: unknown; folders?: unknown },
): McpKey {
  return change(id, (key) => ({
    ...key,
    name: input.name === undefined ? key.name : cleanName(input.name, key.name),
    permissions: input.permissions === undefined ? key.permissions : requirePermissions(input.permissions),
    folders: input.folders === undefined ? key.folders : normaliseFolders(input.folders),
  }));
}

/** A new token for the key, keeping what it may do; the old token stops working at once. */
export function regenerateKey(id: string): McpKey {
  return change(id, (key) => ({ ...key, token: newToken(), lastUsedAt: null }));
}

export function deleteKey(id: string): void {
  const keys = readStore();
  if (!keys.some((key) => key.id === id)) throw new ContentError('That key no longer exists.', 404);
  writeStore(keys.filter((key) => key.id !== id));
}

/** Compared in constant time, and only when the lengths agree -- which `timingSafeEqual` requires. */
function same(presented: Buffer, token: string): boolean {
  const expected = Buffer.from(token);
  return presented.length === expected.length && timingSafeEqual(presented, expected);
}

/** The key a request's `Authorization` header carries, or `null` when it carries none that works. */
export function authenticate(header: string | null): McpCaller | null {
  const presented = Buffer.from(/^Bearer\s+(.+)$/i.exec(header?.trim() ?? '')?.[1]?.trim() ?? '');
  if (presented.length === 0) return null;

  const env = envToken();
  if (env && same(presented, env)) return { id: 'env', name: 'FUMAWEB_MCP_TOKEN', ...FULL_GRANT };

  const keys = readStore();
  const key = keys.find((candidate) => same(presented, candidate.token));
  if (!key) return null;

  const now = Date.now();
  if (key.lastUsedAt === null || now - key.lastUsedAt > LAST_USED_RESOLUTION) {
    try {
      writeStore(keys.map((candidate) => (candidate.id === key.id ? { ...candidate, lastUsedAt: now } : candidate)));
    } catch (error) {
      // a key that cannot be stamped still works
      console.error('[mcp] could not record when a key was used', error);
    }
  }

  return { id: key.id, name: key.name, permissions: key.permissions, folders: key.folders };
}
