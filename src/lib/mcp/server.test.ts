import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const { handleMessage } = await import('./server');
const { CONTENT_DIR } = await import('@/lib/editor/content');
const { FULL_GRANT, MCP_PERMISSIONS, MCP_PRESETS } = await import('./permissions');

type Grant = typeof FULL_GRANT;

const DIR = '__mcp_test__';
const PAGE = `${DIR}/page.mdx`;

async function call(name: string, args: Record<string, unknown> = {}, grant: Grant = FULL_GRANT) {
  const reply = (await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, grant)) as {
    result: { content: { text: string }[]; isError?: boolean };
  };
  return reply.result;
}

afterAll(async () => {
  await fs.rm(path.join(CONTENT_DIR, DIR), { recursive: true, force: true });
  await fs.rm(path.join(process.cwd(), '.data', 'history', DIR), { recursive: true, force: true });
});

describe('the MCP server', () => {
  it('answers the handshake with the version asked for, and instructions', async () => {
    const reply = (await handleMessage({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } },
    }, FULL_GRANT)) as { result: { protocolVersion: string; capabilities: unknown; instructions: string } };

    expect(reply.result.protocolVersion).toBe('2025-03-26');
    expect(reply.result.capabilities).toEqual({ tools: { listChanged: false } });
    expect(reply.result.instructions).toContain('content/docs');
  });

  it('does not answer a notification', async () => {
    expect(await handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, FULL_GRANT)).toBeNull();
  });

  it('lists its tools, marking which only read', async () => {
    const reply = (await handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, FULL_GRANT)) as {
      result: { tools: { name: string; annotations: { readOnlyHint: boolean } }[] };
    };
    const read = reply.result.tools.find((tool) => tool.name === 'read_page');
    const write = reply.result.tools.find((tool) => tool.name === 'write_page');

    expect(read?.annotations.readOnlyHint).toBe(true);
    expect(write?.annotations.readOnlyHint).toBe(false);
  });

  it('refuses MDX the site could not render, saying why, and writes nothing', async () => {
    const broken = await call('write_page', { path: PAGE, mdx: '---\ntitle: X\n---\n\n<Callout>unclosed\n' });
    const styled = await call('write_page', { path: PAGE, mdx: '---\ntitle: X\n---\n\n<span style="color: red">x</span>\n' });

    expect(broken.isError).toBe(true);
    expect(broken.content[0].text).toContain('does not parse');
    expect(styled.isError).toBe(true);
    expect(styled.content[0].text).toContain('style');
    await expect(fs.access(path.join(CONTENT_DIR, PAGE))).rejects.toThrow();
  });

  it('writes, reads back, finds and deletes a page', async () => {
    const mdx = '---\ntitle: MCP test\n---\n\nWritten by a test, with <mark style="color: red">colour</mark>.\n';

    expect((await call('write_page', { path: PAGE, mdx })).isError).toBeUndefined();
    expect((await call('read_page', { path: PAGE })).content[0].text).toBe(mdx);
    expect((await call('search_pages', { query: 'written by a test' })).content[0].text).toContain(PAGE);

    expect((await call('delete_page', { path: PAGE })).isError).toBeUndefined();
    await expect(fs.access(path.join(CONTENT_DIR, PAGE))).rejects.toThrow();
  });

  it('leaves the integrations to the editor', async () => {
    // they load scripts for every visitor; an API key must not be a way in
    const reply = await call('update_settings', {
      patch: { integrations: { customHead: '<script>alert(1)</script>' } },
    });

    expect(reply.isError).toBe(true);
    expect(reply.content[0].text).toContain('only be changed in the editor');
  });

  it('turns an unknown tool into a protocol error', async () => {
    const reply = (await handleMessage({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'nope' } }, FULL_GRANT)) as {
      error: { code: number };
    };
    expect(reply.error.code).toBe(-32602);
  });
});

async function toolNames(grant: Grant): Promise<string[]> {
  const reply = (await handleMessage({ jsonrpc: '2.0', id: 4, method: 'tools/list' }, grant)) as {
    result: { tools: { name: string }[] };
  };
  return reply.result.tools.map((tool) => tool.name);
}

async function instructionsFor(grant: Grant): Promise<string> {
  const reply = (await handleMessage({ jsonrpc: '2.0', id: 5, method: 'initialize', params: {} }, grant)) as {
    result: { instructions: string };
  };
  return reply.result.instructions;
}

const MDX = '---\ntitle: Scoped\n---\n\nA page.\n';

describe('what an API key may do', () => {
  const readOnly: Grant = { permissions: MCP_PRESETS.read, folders: [] };

  it('offers a read-only key only the tools that read, and refuses the rest if called anyway', async () => {
    const names = await toolNames(readOnly);

    expect(names).toEqual(expect.arrayContaining(['list_pages', 'read_page', 'search_pages', 'get_settings']));
    expect(names).not.toContain('write_page');
    expect(names).not.toContain('delete_page');
    expect(names).not.toContain('update_settings');
    expect(names).not.toContain('github_publish');

    const refused = await call('write_page', { path: PAGE, mdx: MDX }, readOnly);
    expect(refused.isError).toBe(true);
    expect(refused.content[0].text).toContain('permission');
    await expect(fs.access(path.join(CONTENT_DIR, PAGE))).rejects.toThrow();
  });

  it('tells the AI what the key is limited to, and says nothing for full access', async () => {
    expect(await instructionsFor(readOnly)).toContain('limited to: pages:read, settings:read, github:read');
    expect(await instructionsFor(FULL_GRANT)).not.toContain('limited to');
    expect(await instructionsFor({ permissions: FULL_GRANT.permissions, folders: [DIR] })).toContain(`confined to these folders of content/docs: ${DIR}`);
  });

  it('lets a key that may create but not edit write a new page, and not overwrite one', async () => {
    const createOnly: Grant = { permissions: ['pages:read', 'pages:create'], folders: [] };
    const target = `${DIR}/create-only.mdx`;

    expect((await call('write_page', { path: target, mdx: MDX }, createOnly)).isError).toBeUndefined();

    const overwrite = await call('write_page', { path: target, mdx: `${MDX}More.\n` }, createOnly);
    expect(overwrite.isError).toBe(true);
    expect(overwrite.content[0].text).toContain('pages:edit');
    expect(await fs.readFile(path.join(CONTENT_DIR, target), 'utf8')).toBe(MDX);

    expect((await call('delete_page', { path: target }, createOnly)).isError).toBe(true);
    expect((await call('delete_page', { path: target })).isError).toBeUndefined();
  });

  it('lets a key that may edit but not create change a folder, and not make one through its meta.json', async () => {
    const editOnly: Grant = { permissions: ['pages:read', 'pages:edit'], folders: [] };
    await fs.mkdir(path.join(CONTENT_DIR, DIR, 'existing'), { recursive: true });

    expect((await call('write_folder_meta', { dir: `${DIR}/existing`, meta: { title: 'Existing' } }, editOnly)).isError).toBeUndefined();

    const made = await call('write_folder_meta', { dir: `${DIR}/brand-new`, meta: { title: 'New' } }, editOnly);
    expect(made.isError).toBe(true);
    expect(made.content[0].text).toContain('pages:create');
    await expect(fs.access(path.join(CONTENT_DIR, DIR, 'brand-new'))).rejects.toThrow();
  });

  it('keeps a key confined to a folder inside it, whatever the path says', async () => {
    const inside = `${DIR}/inside`;
    const confined: Grant = { permissions: FULL_GRANT.permissions, folders: [inside] };

    expect((await call('write_page', { path: `${inside}/page.mdx`, mdx: MDX })).isError).toBeUndefined();
    expect((await call('write_page', { path: `${DIR}/outside.mdx`, mdx: MDX })).isError).toBeUndefined();

    // inside: read, write, create, list, search
    expect((await call('read_page', { path: `${inside}/page.mdx` }, confined)).content[0].text).toBe(MDX);
    expect((await call('create_page', { dir: inside, name: 'New one' }, confined)).isError).toBeUndefined();
    const listed = (await call('list_pages', {}, confined)).content[0].text;
    expect(listed).toContain(`${inside}/page.mdx`);
    expect(listed).not.toContain(`${DIR}/outside.mdx`);
    expect((await call('search_pages', { query: 'a page.' }, confined)).content[0].text).not.toContain('outside.mdx');

    // outside, including by climbing out of the folder or writing to the root
    for (const [name, args] of [
      ['read_page', { path: `${DIR}/outside.mdx` }],
      ['read_page', { path: `${inside}/../outside.mdx` }],
      ['write_page', { path: `${DIR}/outside.mdx`, mdx: MDX }],
      ['create_page', { name: 'At the root' }],
      ['create_folder', { dir: DIR, name: 'beside' }],
      ['move_page', { from: `${inside}/page.mdx`, to: `${DIR}/moved.mdx` }],
      ['delete_page', { path: `${DIR}/outside.mdx` }],
      ['write_folder_meta', { dir: DIR, meta: { title: 'X' } }],
    ] as const) {
      const result = await call(name, args, confined);
      expect(result.isError, `${name} ${JSON.stringify(args)}`).toBe(true);
      expect(result.content[0].text).toContain('confined');
    }

    await expect(fs.access(path.join(CONTENT_DIR, `${DIR}/moved.mdx`))).rejects.toThrow();
    await expect(fs.access(path.join(CONTENT_DIR, 'at-the-root.mdx'))).rejects.toThrow();
    expect(await fs.readFile(path.join(CONTENT_DIR, `${DIR}/outside.mdx`), 'utf8')).toBe(MDX);
  });
});

describe('private pages and drafts', () => {
  const P = `${DIR}/privacy`;
  const ROLE = '123456789012345678';
  const noPrivate: Grant = { permissions: MCP_PERMISSIONS.filter((permission) => permission !== 'pages:private'), folders: [] };
  const page = (frontmatter: string) => `---\ntitle: T\n${frontmatter}---\n\nThe word is quokka.\n`;

  const files: Record<string, string> = {
    'public.mdx': page(''),
    'draft.mdx': page('draft: true\n'),
    'members.mdx': page(`roles: ["${ROLE}"]\n`),
    'vault/meta.json': JSON.stringify({ title: 'Vault', roles: [ROLE] }),
    'vault/inside.mdx': page(''),
    'mixed/open.mdx': page(''),
    'mixed/hidden.mdx': page(`roles: ["${ROLE}"]\n`),
  };

  beforeAll(async () => {
    for (const [name, text] of Object.entries(files)) {
      await fs.mkdir(path.dirname(path.join(CONTENT_DIR, P, name)), { recursive: true });
      await fs.writeFile(path.join(CONTENT_DIR, P, name), text);
    }
  });

  const read = (name: string) => fs.readFile(path.join(CONTENT_DIR, P, name), 'utf8');

  it('keeps them out of sight of a key without pages:private', async () => {
    const listed = (await call('list_pages', {}, noPrivate)).content[0].text;
    expect(listed).toContain(`${P}/public.mdx`);
    expect(listed).toContain(`${P}/mixed/open.mdx`);
    for (const name of ['draft.mdx', 'members.mdx', 'vault/inside.mdx', 'mixed/hidden.mdx']) expect(listed).not.toContain(`${P}/${name}`);

    const found = (await call('search_pages', { query: 'quokka' }, noPrivate)).content[0].text;
    expect(found).toContain(`${P}/public.mdx`);
    expect(found).not.toContain('members.mdx');
    expect(found).not.toContain('vault/inside.mdx');
    expect(found).not.toContain('draft.mdx');

    for (const name of ['draft.mdx', 'members.mdx', 'vault/inside.mdx', 'mixed/hidden.mdx']) {
      const result = await call('read_page', { path: `${P}/${name}` }, noPrivate);
      expect(result.isError, name).toBe(true);
      expect(result.content[0].text).toContain('pages:private');
    }
    expect((await call('read_folder_meta', { dir: `${P}/vault` }, noPrivate)).isError).toBe(true);
    expect((await call('read_page', { path: `${P}/public.mdx` }, noPrivate)).content[0].text).toBe(files['public.mdx']);
  });

  it('does not let it change them, put anything where it would be private, or make anything private', async () => {
    for (const [name, args] of [
      ['write_page', { path: `${P}/members.mdx`, mdx: page('') }],
      ['write_page', { path: `${P}/vault/new.mdx`, mdx: page('') }],
      ['write_page', { path: `${P}/public.mdx`, mdx: page('draft: true\n') }],
      ['write_page', { path: `${P}/public.mdx`, mdx: page(`roles: ["${ROLE}"]\n`) }],
      ['create_page', { dir: `${P}/vault`, name: 'Sneaky' }],
      ['create_folder', { dir: `${P}/vault`, name: 'sub' }],
      ['translate_page', { path: `${P}/members.mdx`, locale: 'en' }],
      ['delete_page', { path: `${P}/draft.mdx` }],
      ['move_page', { from: `${P}/mixed`, to: `${P}/elsewhere` }],
      ['move_page', { from: `${P}/public.mdx`, to: `${P}/vault/public.mdx` }],
      ['write_folder_meta', { dir: `${P}/vault`, meta: { title: 'Open now' } }],
      ['write_folder_meta', { dir: `${P}/mixed`, meta: { title: 'Mixed', roles: [ROLE] } }],
    ] as const) {
      const result = await call(name, args, noPrivate);
      expect(result.isError, `${name} ${JSON.stringify(args)}`).toBe(true);
      expect(result.content[0].text).toContain('pages:private');
    }

    for (const name of Object.keys(files)) expect(await read(name), name).toBe(files[name]);
    await expect(fs.access(path.join(CONTENT_DIR, P, 'elsewhere'))).rejects.toThrow();

    // the public pages are its to change as before
    expect((await call('write_page', { path: `${P}/mixed/open.mdx`, mdx: page('description: Changed\n') }, noPrivate)).isError).toBeUndefined();
  });

  it('keeps the public read tools public even for a key with pages:private, and gives it tools of their own', async () => {
    // the public tools: the same as for anyone, so a client can offer them to anyone
    const listed = (await call('list_pages', {})).content[0].text;
    expect(listed).toContain(`${P}/public.mdx`);
    for (const name of ['draft.mdx', 'members.mdx', 'vault/inside.mdx']) expect(listed).not.toContain(`${P}/${name}`);
    expect((await call('search_pages', { query: 'quokka' })).content[0].text).not.toContain('members.mdx');

    const refused = await call('read_page', { path: `${P}/members.mdx` });
    expect(refused.isError).toBe(true);
    expect(refused.content[0].text).toContain('read_private_page');
    expect((await call('read_folder_meta', { dir: `${P}/vault` })).isError).toBe(true);

    // the private tools: only the private pages, marked
    const privateList = JSON.parse((await call('list_private_pages', {})).content[0].text) as { path: string; draft?: boolean; restricted?: boolean }[];
    const facts = (name: string) => privateList.find((entry) => entry.path === `${P}/${name}`);
    expect(facts('public.mdx')).toBeUndefined();
    expect(facts('draft.mdx')).toMatchObject({ draft: true });
    expect(facts('members.mdx')).toMatchObject({ restricted: true });
    expect(facts('vault/inside.mdx')).toMatchObject({ restricted: true });

    expect((await call('read_private_page', { path: `${P}/members.mdx` })).content[0].text).toBe(files['members.mdx']);
    const found = (await call('search_private_pages', { query: 'quokka' })).content[0].text;
    expect(found).toContain('"restricted": true');
    expect(found).not.toContain('public.mdx');

    // a key without the permission is not offered them, and is refused if it asks
    const offered = (await handleMessage({ jsonrpc: '2.0', id: 9, method: 'tools/list' }, noPrivate)) as { result: { tools: { name: string }[] } };
    const names = offered.result.tools.map((tool) => tool.name);
    expect(names).toContain('read_page');
    expect(names).not.toContain('read_private_page');
    expect(names).not.toContain('list_private_pages');
    expect((await call('read_private_page', { path: `${P}/members.mdx` }, noPrivate)).isError).toBe(true);

    expect(await instructionsFor(FULL_GRANT)).toContain('read_private_page');
    expect(await instructionsFor(noPrivate)).toContain('does not see private pages');
    expect(await instructionsFor(noPrivate)).not.toContain('Some pages are private');
  });
});
