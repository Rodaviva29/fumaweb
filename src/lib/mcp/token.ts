import 'server-only';

import { randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The key an AI client presents to the MCP endpoint, as `Authorization:
 * Bearer <token>`.
 *
 * `FUMAWEB_MCP_TOKEN` in the environment wins, for a deployment that manages
 * its secrets; otherwise it is generated from Settings into `.data/`, next to
 * the auth secret, and never into `docs.config.json` -- which may be
 * committed, and is sent to the editor's browser whole.
 *
 * No token, no endpoint: the MCP server can rewrite every page, so it is off
 * until somebody who can edit turns it on.
 */

const TOKEN_FILE = path.join(process.cwd(), '.data', 'mcp-token');

export type TokenSource = 'env' | 'file' | null;

function fromFile(): string | null {
  try {
    const token = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    return token || null;
  } catch {
    return null;
  }
}

export function mcpToken(): { token: string | null; source: TokenSource } {
  const env = process.env.FUMAWEB_MCP_TOKEN?.trim();
  if (env) return { token: env, source: 'env' };

  const file = fromFile();
  return file ? { token: file, source: 'file' } : { token: null, source: null };
}

/** A new token in `.data/`, replacing the previous one, which stops working at once. */
export function generateMcpToken(): string {
  const token = `fmw_${randomBytes(24).toString('base64url')}`;
  fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
  fs.writeFileSync(TOKEN_FILE, `${token}\n`, { encoding: 'utf8', mode: 0o600 });
  return token;
}

export function revokeMcpToken(): void {
  fs.rmSync(TOKEN_FILE, { force: true });
}

/** Whether a request's `Authorization` header carries the token. */
export function isAuthorised(header: string | null): boolean {
  const { token } = mcpToken();
  if (!token || !header) return false;

  const presented = /^Bearer\s+(.+)$/i.exec(header.trim())?.[1] ?? '';
  const a = Buffer.from(presented);
  const b = Buffer.from(token);
  // compared in constant time, and only when the lengths agree -- which
  // `timingSafeEqual` requires, and which leaks nothing worth having
  return a.length === b.length && timingSafeEqual(a, b);
}
