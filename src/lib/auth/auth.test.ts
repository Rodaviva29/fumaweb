import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiscordLookupError, fetchGuildMembership, forgetMembership } from './discord';
import { evaluateMembership } from './policy';

const GUILD = '999';
const ADMIN = '111';
const WRITER = '222';

describe('authorisation policy', () => {
  it('denies someone who is not in the guild, whatever roles they claim', () => {
    const result = evaluateMembership({ member: false, roles: [ADMIN] }, [ADMIN]);

    expect(result.allowed).toBe(false);
  });

  it('allows any member when no roles are configured', () => {
    const result = evaluateMembership({ member: true, roles: [] }, []);

    expect(result).toEqual({ allowed: true, matchedRoles: [] });
  });

  it('allows a member holding one of the configured roles', () => {
    const result = evaluateMembership({ member: true, roles: ['other', WRITER] }, [ADMIN, WRITER]);

    expect(result).toEqual({ allowed: true, matchedRoles: [WRITER] });
  });

  it('denies a member holding none of them', () => {
    const result = evaluateMembership({ member: true, roles: ['other'] }, [ADMIN, WRITER]);

    expect(result.allowed).toBe(false);
  });

  it('denies a member with no roles at all when roles are required', () => {
    const result = evaluateMembership({ member: true, roles: [] }, [ADMIN]);

    expect(result.allowed).toBe(false);
  });

  it('does not treat a role id as a prefix or substring match', () => {
    // `1111` must not satisfy a requirement for `111`
    const result = evaluateMembership({ member: true, roles: ['1111'] }, [ADMIN]);

    expect(result.allowed).toBe(false);
  });
});

describe('discord guild lookup', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    // each test uses a distinct user id, but clear anyway for safety
    for (const id of ['u1', 'u2', 'u3', 'u4', 'u5', 'u6']) forgetMembership(`${id}:${GUILD}`);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function ok(body: unknown) {
    return { ok: true, status: 200, json: async () => body } as Response;
  }

  it('reads roles from a successful response', async () => {
    fetchMock.mockResolvedValue(ok({ roles: [ADMIN, WRITER], nick: 'Ana' }));

    const membership = await fetchGuildMembership('u1', 'token', GUILD);

    expect(membership).toEqual({ member: true, roles: [ADMIN, WRITER], nickname: 'Ana' });
  });

  it('sends the bearer token to the guild member endpoint', async () => {
    fetchMock.mockResolvedValue(ok({ roles: [] }));

    await fetchGuildMembership('u2', 'secret-token', GUILD);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://discord.com/api/v10/users/@me/guilds/${GUILD}/member`);
    expect(init.headers.Authorization).toBe('Bearer secret-token');
  });

  it('treats 404 as "not a member" rather than an error', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404 } as Response);

    await expect(fetchGuildMembership('u3', 'token', GUILD)).resolves.toEqual({
      member: false,
      roles: [],
      nickname: null,
    });
  });

  it('reports a rejected token as not retryable', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 401 } as Response);

    await expect(fetchGuildMembership('u4', 'token', GUILD)).rejects.toMatchObject({
      name: 'DiscordLookupError',
      retryable: false,
    });
  });

  it('fails rather than granting access when Discord is unreachable', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNRESET'));

    await expect(fetchGuildMembership('u5', 'token', GUILD)).rejects.toBeInstanceOf(
      DiscordLookupError,
    );
  });

  it('caches a lookup instead of calling Discord on every request', async () => {
    fetchMock.mockResolvedValue(ok({ roles: [ADMIN] }));

    await fetchGuildMembership('u6', 'token', GUILD);
    await fetchGuildMembership('u6', 'token', GUILD);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
