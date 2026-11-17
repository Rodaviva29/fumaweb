import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EVERYTHING, type Viewer } from './access-rules';

/**
 * The filter itself, against real files: which pages a reader's copy of the
 * site holds. This is the one place a restricted page could leak from --
 * the sidebar, the search and `llms.txt` are all derived from what it
 * returns -- so it is tested on the loader rather than on the rule alone.
 *
 * The source reads `content/docs` under the working directory, so the test
 * moves into a directory of its own before loading it.
 */
const MEMBERS = '1100000000000000001';
const STAFF = '1100000000000000002';

const holding = (...roles: string[]): Viewer => ({ all: false, roles });

const FILES: Record<string, string> = {
  'docs.config.json': JSON.stringify({
    i18n: { enabled: true, defaultLocale: 'pt-br', locales: ['pt-br', 'en'] },
  }),
  'content/docs/index.mdx': '---\ntitle: Home\n---\n\nHello.\n',
  'content/docs/open.mdx': '---\ntitle: Open\n---\n\nFor everyone.\n',
  'content/docs/members.mdx': `---\ntitle: Members\nroles:\n  - "${MEMBERS}"\n---\n\nSecret.\n`,
  // a translation that says nothing about roles: its main page decides
  'content/docs/members.en.mdx': '---\ntitle: Members in English\n---\n\nSecret.\n',
  // roles YAML cannot be trusted to have read: closed, not open
  'content/docs/broken.mdx': '---\ntitle: Broken\nroles: yes\n---\n\nSecret.\n',
  'content/docs/staff/meta.json': JSON.stringify({ title: 'Staff', roles: [STAFF] }),
  // a translated folder cannot lift the restriction
  'content/docs/staff/meta.en.json': JSON.stringify({ title: 'Staff room', roles: [] }),
  'content/docs/staff/index.mdx': '---\ntitle: Staff home\n---\n\nSecret.\n',
  'content/docs/staff/both.mdx': `---\ntitle: Both\nroles: ["${MEMBERS}"]\n---\n\nSecret.\n`,
  'content/docs/staff/deep/page.mdx': '---\ntitle: Deep\n---\n\nSecret.\n',
};

let previous: string;
let root: string;
let getSource: typeof import('./source').getSource;
let hasRestrictedContent: typeof import('./source').hasRestrictedContent;

beforeAll(async () => {
  previous = process.cwd();
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'fumaweb-access-'));

  for (const [name, content] of Object.entries(FILES)) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf8');
  }

  process.chdir(root);
  ({ getSource, hasRestrictedContent } = await import('./source'));
});

afterAll(() => {
  process.chdir(previous);
  fs.rmSync(root, { recursive: true, force: true });
});

async function titles(viewer?: Viewer, locale = 'pt-br'): Promise<string[]> {
  const source = await getSource(viewer);
  return source
    .getPages(locale)
    .map((page) => page.data.title)
    .sort();
}

/** Every name in a page tree: where a folder's title would give it away. */
function names(node: unknown): string[] {
  if (!node || typeof node !== 'object') return [];
  const { name, children, index } = node as { name?: unknown; children?: unknown[]; index?: unknown };
  return [
    ...(typeof name === 'string' ? [name] : []),
    ...names(index),
    ...(children ?? []).flatMap(names),
  ];
}

describe('the site as a reader may see it', () => {
  it('holds only the open pages for a visitor nobody has identified', async () => {
    expect(await titles()).toEqual(['Home', 'Open']);
    expect(hasRestrictedContent()).toBe(true);
  });

  it('leaves a restricted folder out of the sidebar, name and all', async () => {
    const tree = (await getSource()).getPageTree('pt-br');
    expect(names(tree)).not.toContain('Staff');
    expect(names(tree)).not.toContain('Members');
  });

  it('opens a page to a reader holding its role', async () => {
    expect(await titles(holding(MEMBERS))).toEqual(['Home', 'Members', 'Open']);
  });

  it('opens a folder, and what is nested in it, to a reader holding its role', async () => {
    expect(await titles(holding(STAFF))).toEqual(['Deep', 'Home', 'Open', 'Staff home']);
  });

  it('asks for both roles on a restricted page inside a restricted folder', async () => {
    expect(await titles(holding(MEMBERS))).not.toContain('Both');
    expect(await titles(holding(STAFF))).not.toContain('Both');
    expect(await titles(holding(STAFF, MEMBERS))).toContain('Both');
  });

  it('restricts a translation as its main-language page is', async () => {
    expect(await titles(undefined, 'en')).toEqual(['Home', 'Open']);
    expect(await titles(holding(MEMBERS), 'en')).toContain('Members in English');
  });

  it('does not let a translated folder lift the restriction', async () => {
    expect(await titles(undefined, 'en')).not.toContain('Staff home');
    expect(names((await getSource()).getPageTree('en'))).not.toContain('Staff room');
  });

  it('keeps a page whose roles cannot be read closed to every role', async () => {
    expect(await titles(holding(MEMBERS, STAFF))).not.toContain('Broken');
  });

  it('shows an editor everything', async () => {
    expect(await titles(EVERYTHING)).toEqual([
      'Both',
      'Broken',
      'Deep',
      'Home',
      'Members',
      'Open',
      'Staff home',
    ]);
  });

  it('serves a page that became restricted to nobody who cannot read it', async () => {
    const { invalidateContent } = await import('./source');
    fs.writeFileSync(
      path.join(root, 'content/docs/open.mdx'),
      `---\ntitle: Open\nroles: ["${STAFF}"]\n---\n\nNo longer for everyone.\n`,
      'utf8',
    );
    await invalidateContent();

    expect(await titles()).toEqual(['Home']);
    expect(await titles(holding(MEMBERS))).not.toContain('Open');
    expect(await titles(holding(STAFF))).toContain('Open');
  });
});
