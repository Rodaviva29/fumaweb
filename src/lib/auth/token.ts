import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Signing in to the editor with a token: the alternative to Discord, for a
 * site whose editors are not in a Discord server, or for one person who just
 * wants a password.
 *
 * The tokens are `FUMAWEB_EDITOR_TOKENS` in the environment, comma-separated,
 * each optionally named -- `joao:9f2c...,maria:41ab...` -- so the editor shows
 * who is signed in. A token is typed once; the browser then holds a signed
 * cookie, not the token.
 *
 * The cookie is signed with a key derived from the token itself, so changing
 * or removing a token in the environment ends every session it opened, with
 * nothing to clean up.
 */

export interface EditorToken {
  name: string;
  token: string;
}

export const TOKEN_COOKIE = 'fumaweb_editor';

/** How long a token sign-in lasts before the token has to be typed again. */
export const TOKEN_SESSION_SECONDS = 60 * 60 * 24 * 30;

/**
 * Shorter than this is a password somebody could guess, and the editor can
 * rewrite every page; such a token is ignored, with a warning.
 */
export const MIN_TOKEN_LENGTH = 16;

let warned = false;

export function editorTokens(value = process.env.FUMAWEB_EDITOR_TOKENS): EditorToken[] {
  const entries = (value ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  const tokens: EditorToken[] = [];
  for (const [index, entry] of entries.entries()) {
    const colon = entry.indexOf(':');
    const name = colon > 0 ? entry.slice(0, colon).trim() : '';
    const token = (colon > 0 ? entry.slice(colon + 1) : entry).trim();

    if (token.length < MIN_TOKEN_LENGTH) {
      if (!warned) {
        console.warn(
          `[auth] FUMAWEB_EDITOR_TOKENS has a token shorter than ${MIN_TOKEN_LENGTH} characters; it is ignored.`,
        );
        warned = true;
      }
      continue;
    }

    tokens.push({ name: name || (entries.length > 1 ? `Editor ${index + 1}` : 'Editor'), token });
  }

  return tokens;
}

function equal(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** The configured token that was typed, if any. Every one is compared, in constant time. */
export function matchToken(presented: string, tokens = editorTokens()): EditorToken | null {
  let found: EditorToken | null = null;
  for (const entry of tokens) {
    if (equal(presented.trim(), entry.token)) found = entry;
  }
  return found;
}

function signature(entry: EditorToken, payload: string, secret: string): string {
  // keyed by the token as well as the server secret: a changed token is a
  // changed key, and every cookie signed with the old one stops verifying
  const key = createHmac('sha256', secret).update(entry.token).digest();
  return createHmac('sha256', key).update(payload).digest('base64url');
}

/** The cookie value for a sign-in with `entry`: who, until when, and the signature. */
export function sessionValue(entry: EditorToken, secret: string, now = Date.now()): string {
  const name = Buffer.from(entry.name).toString('base64url');
  const expires = Math.floor(now / 1000) + TOKEN_SESSION_SECONDS;
  const payload = `${name}.${expires}`;
  return `${payload}.${signature(entry, payload, secret)}`;
}

function readCookie(header: string | null, name: string): string | null {
  for (const part of (header ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

/** The token a request's cookie was signed in with, while it is valid and the token still exists. */
export function readTokenSession(
  cookieHeader: string | null,
  secret: string,
  tokens = editorTokens(),
  now = Date.now(),
): EditorToken | null {
  const value = readCookie(cookieHeader, TOKEN_COOKIE);
  if (!value || tokens.length === 0) return null;

  const [encodedName, expires, signed] = value.split('.');
  if (!encodedName || !expires || !signed) return null;
  if (!/^\d+$/.test(expires) || Number(expires) * 1000 < now) return null;

  const name = Buffer.from(encodedName, 'base64url').toString();
  const entry = tokens.find((candidate) => candidate.name === name);
  if (!entry) return null;

  return equal(signed, signature(entry, `${encodedName}.${expires}`, secret)) ? entry : null;
}
