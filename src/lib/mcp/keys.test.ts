import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

// the keys live under `<cwd>/.data`, which is read when the module loads:
// point it at a scratch directory first, so the tests never touch a real key
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fumaweb-mcp-keys-'));
vi.spyOn(process, 'cwd').mockReturnValue(root);

const keys = await import('./keys');
const { FULL_GRANT, MCP_PRESETS } = await import('./permissions');

const DATA = path.join(root, '.data');
const bearer = (token: string) => `Bearer ${token}`;

beforeEach(() => {
  fs.rmSync(DATA, { recursive: true, force: true });
  delete process.env.FUMAWEB_MCP_TOKEN;
});

afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('MCP API keys', () => {
  it('starts with none, and the endpoint off', () => {
    expect(keys.listKeys()).toEqual([]);
    expect(keys.mcpEnabled()).toBe(false);
    expect(keys.authenticate(bearer('fmw_anything_at_all'))).toBeNull();
  });

  it('makes a key that is recognised by its token and carries its own grant', () => {
    const key = keys.createKey({ name: '  Claude  ', permissions: MCP_PRESETS.read, folders: ['wiki\\discord/', 'wiki/discord/raids'] });

    expect(key.name).toBe('Claude');
    expect(key.token).toMatch(/^fmw_/);
    // the inner folder is already inside the outer one
    expect(key.folders).toEqual(['wiki/discord']);
    expect(keys.mcpEnabled()).toBe(true);

    const caller = keys.authenticate(bearer(key.token));
    expect(caller).toMatchObject({ id: key.id, name: 'Claude', permissions: MCP_PRESETS.read, folders: ['wiki/discord'] });
    expect(keys.authenticate(bearer(`${key.token}x`))).toBeNull();
    expect(keys.authenticate(key.token)).toBeNull();
  });

  it('keeps the file to its owner on disk', () => {
    keys.createKey({ name: 'A', permissions: MCP_PRESETS.full });
    if (process.platform !== 'win32') {
      expect(fs.statSync(path.join(DATA, 'mcp-keys.json')).mode & 0o777).toBe(0o600);
    }
    expect(fs.readdirSync(DATA)).toEqual(['mcp-keys.json']);
  });

  it('refuses a key that may do nothing, and ignores permissions it does not know', () => {
    expect(() => keys.createKey({ name: 'Empty', permissions: [] })).toThrow('at least one permission');
    expect(() => keys.createKey({ name: 'Bogus', permissions: ['pages:everything'] })).toThrow('at least one permission');

    const key = keys.createKey({ name: 'Mixed', permissions: ['github:read', 'nope', 'pages:read', 'pages:read'] });
    expect(key.permissions).toEqual(['pages:read', 'github:read']);
  });

  it('changes what a key may do without changing its token', () => {
    const key = keys.createKey({ name: 'Bot', permissions: MCP_PRESETS.read });
    const changed = keys.updateKey(key.id, { permissions: MCP_PRESETS.edit, folders: ['guides'] });

    expect(changed.token).toBe(key.token);
    expect(changed.name).toBe('Bot');
    expect(keys.authenticate(bearer(key.token))).toMatchObject({ permissions: MCP_PRESETS.edit, folders: ['guides'] });
    expect(() => keys.updateKey(key.id, { permissions: [] })).toThrow('at least one permission');
  });

  it('stops an old token at once when a key is given a new one, and every token when it is deleted', () => {
    const key = keys.createKey({ name: 'Bot', permissions: MCP_PRESETS.full });
    const other = keys.createKey({ name: 'Other', permissions: MCP_PRESETS.read });

    const fresh = keys.regenerateKey(key.id);
    expect(fresh.token).not.toBe(key.token);
    expect(keys.authenticate(bearer(key.token))).toBeNull();
    expect(keys.authenticate(bearer(fresh.token))?.id).toBe(key.id);

    keys.deleteKey(key.id);
    expect(keys.authenticate(bearer(fresh.token))).toBeNull();
    expect(keys.authenticate(bearer(other.token))?.id).toBe(other.id);
    expect(() => keys.deleteKey(key.id)).toThrow('no longer exists');
  });

  it('notes when a key was last used', () => {
    const key = keys.createKey({ name: 'Bot', permissions: MCP_PRESETS.read });
    expect(key.lastUsedAt).toBeNull();

    keys.authenticate(bearer(key.token));
    expect(keys.listKeys()[0].lastUsedAt).toEqual(expect.any(Number));
  });

  it('gives the token from the environment full access, beside the keys made here', () => {
    process.env.FUMAWEB_MCP_TOKEN = 'fmw_from_the_environment_0123';
    expect(keys.mcpEnabled()).toBe(true);
    expect(keys.hasEnvToken()).toBe(true);
    expect(keys.authenticate(bearer('fmw_from_the_environment_0123'))).toMatchObject({ id: 'env', ...FULL_GRANT });

    const key = keys.createKey({ name: 'Read', permissions: MCP_PRESETS.read });
    expect(keys.authenticate(bearer(key.token))?.permissions).toEqual(MCP_PRESETS.read);
  });

  it('turns the token of a site from before named keys into a key with the full access it had', () => {
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(path.join(DATA, 'mcp-token'), 'fmw_the_old_single_token_abc\n');

    expect(keys.authenticate(bearer('fmw_the_old_single_token_abc'))).toMatchObject(FULL_GRANT);
    expect(keys.listKeys()).toHaveLength(1);
    expect(fs.existsSync(path.join(DATA, 'mcp-token'))).toBe(false);
  });

  it('gives private pages to the keys that had full access before there was a permission for them, and to no other', () => {
    const before = ['pages:read', 'pages:create', 'pages:edit', 'pages:move', 'pages:delete', 'settings:read', 'settings:edit', 'github:read', 'github:pull', 'github:publish'];
    const stored = (id: string, permissions: string[]) => ({ id, name: id, token: `fmw_${id}_0123456789abcdef`, permissions, folders: [], createdAt: 1, lastUsedAt: null });
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(path.join(DATA, 'mcp-keys.json'), JSON.stringify({ keys: [stored('full', before), stored('reader', ['pages:read'])] }));

    const [full, reader] = keys.listKeys();
    expect(full.permissions).toEqual(FULL_GRANT.permissions);
    expect(reader.permissions).toEqual(['pages:read']);
    expect(JSON.parse(fs.readFileSync(path.join(DATA, 'mcp-keys.json'), 'utf8')).version).toBe(2);

    // once: taking it away afterwards sticks
    keys.updateKey(full.id, { permissions: before });
    expect(keys.listKeys()[0].permissions).not.toContain('pages:private');
  });

  it('refuses everyone, rather than starting over, when the file is broken', () => {
    fs.mkdirSync(DATA, { recursive: true });
    fs.writeFileSync(path.join(DATA, 'mcp-keys.json'), '{ "keys": [ broken');

    expect(() => keys.authenticate(bearer('fmw_anything_at_all'))).toThrow('cannot be read');
    expect(() => keys.createKey({ name: 'New', permissions: MCP_PRESETS.read })).toThrow('cannot be read');
    expect(fs.readFileSync(path.join(DATA, 'mcp-keys.json'), 'utf8')).toBe('{ "keys": [ broken');
  });
});
