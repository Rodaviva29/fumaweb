import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const { handleMessage } = await import('./server');
const { CONTENT_DIR } = await import('@/lib/editor/content');

const DIR = '__mcp_test__';
const PAGE = `${DIR}/page.mdx`;

async function call(name: string, args: Record<string, unknown> = {}) {
  const reply = (await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })) as {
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
    })) as { result: { protocolVersion: string; capabilities: unknown; instructions: string } };

    expect(reply.result.protocolVersion).toBe('2025-03-26');
    expect(reply.result.capabilities).toEqual({ tools: { listChanged: false } });
    expect(reply.result.instructions).toContain('content/docs');
  });

  it('does not answer a notification', async () => {
    expect(await handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull();
  });

  it('lists its tools, marking which only read', async () => {
    const reply = (await handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' })) as {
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

  it('turns an unknown tool into a protocol error', async () => {
    const reply = (await handleMessage({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'nope' } })) as {
      error: { code: number };
    };
    expect(reply.error.code).toBe(-32602);
  });
});
