import { describe, expect, it } from 'vitest';
import {
  TOKEN_COOKIE,
  TOKEN_SESSION_SECONDS,
  editorTokens,
  matchToken,
  readTokenSession,
  sessionValue,
} from './token';

const SECRET = 'a-server-secret-of-some-length';
const TOKENS = editorTokens('joao:aaaaaaaaaaaaaaaaaaaa,maria:bbbbbbbbbbbbbbbbbbbb');
const cookie = (value: string) => `other=1; ${TOKEN_COOKIE}=${encodeURIComponent(value)}`;

describe('editor tokens', () => {
  it('reads named and unnamed tokens, and ignores short ones', () => {
    expect(TOKENS).toEqual([
      { name: 'joao', token: 'aaaaaaaaaaaaaaaaaaaa' },
      { name: 'maria', token: 'bbbbbbbbbbbbbbbbbbbb' },
    ]);
    expect(editorTokens('cccccccccccccccccccc')).toEqual([{ name: 'Editor', token: 'cccccccccccccccccccc' }]);
    expect(editorTokens('x:short')).toEqual([]);
  });

  it('matches only a configured token', () => {
    expect(matchToken('bbbbbbbbbbbbbbbbbbbb', TOKENS)?.name).toBe('maria');
    expect(matchToken('bbbbbbbbbbbbbbbbbbbX', TOKENS)).toBeNull();
  });

  it('turns a sign-in into a cookie that reads back as the same editor', () => {
    const value = sessionValue(TOKENS[0], SECRET);
    expect(readTokenSession(cookie(value), SECRET, TOKENS)?.name).toBe('joao');
  });

  it('refuses a session once it has expired', () => {
    const value = sessionValue(TOKENS[0], SECRET, 0);
    expect(readTokenSession(cookie(value), SECRET, TOKENS, (TOKEN_SESSION_SECONDS + 1) * 1000)).toBeNull();
  });

  it('ends every session of a token that was changed or removed', () => {
    const value = sessionValue(TOKENS[0], SECRET);
    const changed = editorTokens('joao:zzzzzzzzzzzzzzzzzzzz,maria:bbbbbbbbbbbbbbbbbbbb');
    const removed = editorTokens('maria:bbbbbbbbbbbbbbbbbbbb');

    expect(readTokenSession(cookie(value), SECRET, changed)).toBeNull();
    expect(readTokenSession(cookie(value), SECRET, removed)).toBeNull();
  });

  it('refuses a cookie that was tampered with, or signed with another secret', () => {
    const value = sessionValue(TOKENS[0], SECRET);
    const [, expires, signed] = value.split('.');
    const asMaria = `${Buffer.from('maria').toString('base64url')}.${expires}.${signed}`;

    expect(readTokenSession(cookie(asMaria), SECRET, TOKENS)).toBeNull();
    expect(readTokenSession(cookie(value), 'another-secret', TOKENS)).toBeNull();
    expect(readTokenSession(cookie('garbage'), SECRET, TOKENS)).toBeNull();
  });
});
