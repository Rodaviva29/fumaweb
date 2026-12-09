import 'server-only';

import fs from 'node:fs/promises';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { parseMdast } from '@/editor/mdx/processor';
import {
  CONTENT_DIR,
  ContentError,
  createFolder,
  createPage,
  isPageFile,
  moveEntry,
  readMetaFile,
  readPage,
  readTree,
  removeEntry,
  resolveContentPath,
  toRelative,
  translatePage,
  writeMetaFile,
  writePage,
  type TreeEntry,
} from '@/lib/editor/content';
import { githubStatus, publishToGithub, pullFromGithub } from '@/lib/editor/github';
import { localeLabel } from '@/lib/shared';
import { docsBaseFor, docsIndexFor, readSiteConfig, writeSiteConfig } from '@/lib/site-config';
import { invalidateContent } from '@/lib/source';
import { inFolders, type McpGrant, type McpPermission } from './permissions';

/**
 * The editor, for an AI: the Model Context Protocol over plain HTTP.
 *
 * Every tool goes through the same functions the editor's own API does, so
 * an AI gets what a person gets and nothing more: paths confined to
 * `content/docs`, a version kept of every page it overwrites or deletes, and
 * the site updated the moment a file changes. What it writes is checked
 * first -- an MDX file that does not parse, or a `style="..."` React would
 * refuse, is turned away with the reason instead of taking the page down.
 *
 * Each API key carries what it may do (`./permissions`): a tool it may not use
 * is neither listed nor run, and a key confined to some folders has every
 * path checked -- after `../` is resolved -- before anything is read or
 * written.
 *
 * Stateless: every request stands alone, so there is no session to keep and
 * the endpoint survives a restart mid-conversation.
 */

export const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

/* -------------------------------------------------------------------------- */
/*  Tools                                                                     */
/* -------------------------------------------------------------------------- */

type Args = Record<string, unknown>;

interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  /** Changes nothing: a client may run it without asking. */
  readOnly?: boolean;
  /** Can remove or replace something. */
  destructive?: boolean;
  /** Offered to a key that has any of these; `run` checks anything finer. */
  needs: McpPermission[];
  run: (args: Args, scope: Scope) => Promise<unknown>;
}

/**
 * What the calling key may reach, for the tools to check against: the
 * permission for an action that depends on its arguments (`write_page`
 * creates or replaces), and every path against the key's folders.
 */
class Scope {
  constructor(readonly grant: McpGrant) {}

  can(permission: McpPermission): boolean {
    return this.grant.permissions.includes(permission);
  }

  require(permission: McpPermission): void {
    if (!this.can(permission)) throw denied([permission]);
  }

  /** Whether a resolved path is inside the key's folders. */
  contains(relative: string): boolean {
    return inFolders(relative, this.grant.folders);
  }

  /**
   * A page or folder path from the client, resolved the way the content
   * functions resolve it -- so `wiki/../other` is judged as `other` -- and
   * refused outside the key's folders. Empty is the root.
   */
  path(relative: string): string {
    const resolved = toRelative(resolveContentPath(relative, { allowRoot: true }));
    if (!this.contains(resolved)) {
      throw new ContentError(
        `This API key is confined to ${this.grant.folders.map((folder) => `"${folder}"`).join(', ')}, and "${relative || '/'}" is outside.`,
        403,
      );
    }
    return resolved;
  }
}

function denied(needs: McpPermission[]): ContentError {
  return new ContentError(
    `This API key does not have the ${needs.map((permission) => `"${permission}"`).join(' or ')} permission. An editor can grant it in Settings > AI (MCP).`,
    403,
  );
}

const string = (description: string) => ({ type: 'string', description });

function schema(properties: Record<string, unknown>, required: string[] = []) {
  return { type: 'object', properties, required, additionalProperties: false };
}

function need(args: Args, name: string): string {
  const value = args[name];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ContentError(`"${name}" is required.`, 400);
  }
  return value;
}

function maybe(args: Args, name: string): string | undefined {
  const value = args[name];
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

/** The pages as a flat list: where each is, what it is called, in which language. */
function flatten(entries: TreeEntry[], trail: string[] = []): unknown[] {
  return entries.flatMap((entry) =>
    entry.kind === 'page'
      ? [
          {
            path: entry.path,
            title: entry.title,
            locale: entry.locale,
            translationOf: entry.key,
            url: entry.url,
            draft: entry.draft || undefined,
            section: trail.join(' / ') || undefined,
          },
        ]
      : flatten(entry.children ?? [], [...trail, entry.title]),
  );
}

/**
 * Turn away MDX the site could not render. Parsing catches broken JSX and
 * HTML comments; the walk catches the one thing that parses and still takes
 * the page down, a `style` written as a string -- except on `<mark>`, which
 * the site reads GitBook's `style="color: ..."` from.
 */
function checkMdx(mdx: string): void {
  let tree: ReturnType<typeof parseMdast>;
  try {
    tree = parseMdast(mdx.replace(/\r\n?/g, '\n'));
  } catch (error) {
    throw new ContentError(`The MDX does not parse: ${error instanceof Error ? error.message : error}`, 400);
  }

  const visit = (node: { type: string; name?: string | null; attributes?: unknown[]; children?: unknown[]; value?: string }) => {
    if (node.type === 'yaml') {
      try {
        parseYaml(node.value ?? '');
      } catch (error) {
        throw new ContentError(`The frontmatter is not valid YAML: ${error instanceof Error ? error.message : error}`, 400);
      }
    }

    if ((node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') && node.name !== 'mark') {
      for (const attribute of (node.attributes ?? []) as { type: string; name?: string; value?: unknown }[]) {
        if (attribute.type === 'mdxJsxAttribute' && attribute.name === 'style' && typeof attribute.value === 'string') {
          throw new ContentError(
            `<${node.name}> has style="...": React refuses a style written as a string. Use <Color value>, <Highlight color> or <Align to> instead.`,
            400,
          );
        }
      }
    }

    for (const child of (node.children ?? []) as (typeof node)[]) visit(child);
  };

  visit(tree as unknown as Parameters<typeof visit>[0]);
}

async function walkPages(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  const out: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walkPages(absolute)));
    else if (isPageFile(entry.name)) out.push(absolute);
  }
  return out;
}

async function isDirectory(absolute: string): Promise<boolean> {
  return fs.stat(absolute).then(
    (stats) => stats.isDirectory(),
    () => false,
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** `patch` laid over `base`: objects merge, anything else -- arrays too -- replaces. */
function merge(base: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    out[key] = isPlainObject(value) && isPlainObject(base[key]) ? merge(base[key], value) : value;
  }
  return out;
}

function requireGithubMode(): void {
  if (readSiteConfig().publishing.mode !== 'github') {
    throw new ContentError('Publishing to GitHub is off in Settings > Publishing.', 400);
  }
}

const TOOLS: Tool[] = [
  {
    name: 'list_pages',
    title: 'List pages',
    description:
      'Every page of the documentation: its file path (what the other tools take), title, language, the name its translations share, and its URL.',
    inputSchema: schema({ locale: string('Only pages in this language, e.g. "pt-br" or "en".') }),
    readOnly: true,
    needs: ['pages:read'],
    run: async (args, scope) => {
      const config = readSiteConfig();
      const pages = (flatten(await readTree(docsBaseFor(config), docsIndexFor(config))) as { path: string; locale?: string }[])
        .filter((page) => scope.contains(page.path));
      const locale = maybe(args, 'locale');
      return locale ? pages.filter((page) => page.locale === locale) : pages;
    },
  },
  {
    name: 'read_page',
    title: 'Read a page',
    description: 'The MDX source of one page, frontmatter included.',
    inputSchema: schema({ path: string('Path under content/docs, e.g. "wiki/discord/raids.mdx".') }, ['path']),
    readOnly: true,
    needs: ['pages:read'],
    run: async (args, scope) => (await readPage(scope.path(need(args, 'path')))).mdx,
  },
  {
    name: 'search_pages',
    title: 'Search pages',
    description: 'Find the pages whose source contains some text (case-insensitive), with the matching lines.',
    inputSchema: schema({ query: string('The text to look for.') }, ['query']),
    readOnly: true,
    needs: ['pages:read'],
    run: async (args, scope) => {
      const query = need(args, 'query').toLowerCase();
      const results: { path: string; lines: string[] }[] = [];

      for (const absolute of await walkPages(CONTENT_DIR)) {
        if (!scope.contains(toRelative(absolute))) continue;

        const lines = (await fs.readFile(absolute, 'utf8'))
          .split('\n')
          .map((line, index) => ({ line, index }))
          .filter(({ line }) => line.toLowerCase().includes(query));
        if (lines.length === 0) continue;

        results.push({
          path: toRelative(absolute),
          lines: lines.slice(0, 5).map(({ line, index }) => `${index + 1}: ${line.trim().slice(0, 200)}`),
        });
        if (results.length >= 50) break;
      }

      return results;
    },
  },
  {
    name: 'write_page',
    title: 'Write a page',
    description:
      'Replace a page with new MDX, or create it if the path is new. The previous version is kept in the page history. The MDX is checked first and refused, with the reason, if the site could not render it.',
    inputSchema: schema(
      {
        path: string('Path under content/docs, ending in .mdx. A translation is "name.<locale>.mdx".'),
        mdx: string('The whole file: frontmatter (--- title: ... ---) and body.'),
      },
      ['path', 'mdx'],
    ),
    destructive: true,
    needs: ['pages:edit', 'pages:create'],
    run: async (args, scope) => {
      const target = scope.path(need(args, 'path'));
      if (!isPageFile(target)) throw new ContentError('write_page writes pages: the path must end in .mdx or .md.', 400);

      // replacing a page is editing it; writing one that is not there is creating it
      const exists = await fs.stat(resolveContentPath(target)).then(
        () => true,
        () => false,
      );
      scope.require(exists ? 'pages:edit' : 'pages:create');

      const mdx = need(args, 'mdx');
      checkMdx(mdx);
      return writePage(target, mdx);
    },
  },
  {
    name: 'create_page',
    title: 'Create a page',
    description:
      'A new page with a title and a placeholder body, named from "name" the way the editor names pages (lower case, dashes). Write its content with write_page afterwards.',
    inputSchema: schema(
      {
        dir: string('The folder under content/docs, e.g. "wiki/discord". Empty for the root.'),
        name: string('The page name, e.g. "Quests".'),
        title: string('The title shown on the site. Defaults to the name.'),
        locale: string('Its language, when not the main one: the file gets the suffix, e.g. "quests.en.mdx".'),
      },
      ['name'],
    ),
    needs: ['pages:create'],
    run: async (args, scope) =>
      createPage({
        dir: scope.path(maybe(args, 'dir') ?? ''),
        name: need(args, 'name'),
        title: maybe(args, 'title') ?? need(args, 'name'),
        locale: maybe(args, 'locale'),
      }),
  },
  {
    name: 'translate_page',
    title: 'Start a translation',
    description:
      "Create a page's sibling in another language, starting as a copy of it to translate with write_page.",
    inputSchema: schema(
      { path: string('The page to translate.'), locale: string('The language to translate into, e.g. "en".') },
      ['path', 'locale'],
    ),
    needs: ['pages:create'],
    run: async (args, scope) => translatePage(scope.path(need(args, 'path')), need(args, 'locale')),
  },
  {
    name: 'move_page',
    title: 'Move or rename',
    description:
      "Move or rename a page or folder. Renaming one language of a page alone breaks its pairing with the others: move each translation too.",
    inputSchema: schema(
      { from: string('Current path under content/docs.'), to: string('New path under content/docs.') },
      ['from', 'to'],
    ),
    destructive: true,
    needs: ['pages:move'],
    run: async (args, scope) => moveEntry(scope.path(need(args, 'from')), scope.path(need(args, 'to'))),
  },
  {
    name: 'delete_page',
    title: 'Delete a page',
    description: 'Delete one page (one language of it). Its last state is kept in the page history.',
    inputSchema: schema({ path: string('The page to delete.') }, ['path']),
    destructive: true,
    needs: ['pages:delete'],
    run: async (args, scope) => {
      const target = scope.path(need(args, 'path'));
      if (!isPageFile(target)) throw new ContentError('delete_page deletes pages, not folders.', 400);
      await removeEntry(target);
      return { deleted: target };
    },
  },
  {
    name: 'create_folder',
    title: 'Create a folder',
    description: 'A new folder, with a meta.json carrying its title.',
    inputSchema: schema(
      {
        dir: string('The folder to create it in. Empty for the root.'),
        name: string('Its name.'),
        title: string('Its title on the site. Defaults to the name.'),
      },
      ['name'],
    ),
    needs: ['pages:create'],
    run: async (args, scope) =>
      createFolder({
        dir: scope.path(maybe(args, 'dir') ?? ''),
        name: need(args, 'name'),
        title: maybe(args, 'title') ?? need(args, 'name'),
      }),
  },
  {
    name: 'read_folder_meta',
    title: "Read a folder's meta.json",
    description:
      "A folder's title, icon, description and page order (meta.json), or with a locale that language's own meta.<locale>.json, which holds only what differs.",
    inputSchema: schema({ dir: string('The folder. Empty for the root.'), locale: string('A language other than the main one.') }),
    readOnly: true,
    needs: ['pages:read'],
    run: async (args, scope) => readMetaFile(scope.path(maybe(args, 'dir') ?? ''), maybe(args, 'locale')),
  },
  {
    name: 'write_folder_meta',
    title: "Write a folder's meta.json",
    description:
      'Replace a folder\'s meta.json. "pages" orders the folder by name, without extension or language suffix, with "..." for the rest. With a locale, writes meta.<locale>.json: only the fields that differ in that language (title, description).',
    inputSchema: schema(
      {
        dir: string('The folder. Empty for the root.'),
        meta: { type: 'object', description: 'e.g. { "title": "Discord", "icon": "Bot", "pages": ["essencial", "..."] }' },
        locale: string('A language other than the main one.'),
      },
      ['meta'],
    ),
    destructive: true,
    needs: ['pages:edit'],
    run: async (args, scope) => {
      if (!isPlainObject(args.meta)) throw new ContentError('"meta" must be an object.', 400);
      const dir = scope.path(maybe(args, 'dir') ?? '');

      // writing the meta.json of a folder that is not there makes the folder
      if (!(await isDirectory(resolveContentPath(dir, { allowRoot: true })))) scope.require('pages:create');

      await writeMetaFile(dir, args.meta, maybe(args, 'locale'));
      return { ok: true };
    },
  },
  {
    name: 'get_settings',
    title: 'Read the site settings',
    description: 'docs.config.json: site name, home page, navbar, footer, languages, publishing.',
    inputSchema: schema({}),
    readOnly: true,
    needs: ['settings:read'],
    run: async () => readSiteConfig(),
  },
  {
    name: 'update_settings',
    title: 'Change the site settings',
    description:
      'Lay a patch over docs.config.json: objects merge, everything else (arrays too) replaces. The result is normalised as the Settings panel does, so an invalid value falls back to its default.',
    inputSchema: schema(
      { patch: { type: 'object', description: 'e.g. { "i18n": { "locales": ["pt-br", "en", "es"], "labels": { "es": "Español" } } }' } },
      ['patch'],
    ),
    destructive: true,
    needs: ['settings:edit'],
    run: async (args) => {
      if (!isPlainObject(args.patch)) throw new ContentError('"patch" must be an object.', 400);
      const config = writeSiteConfig(merge(readSiteConfig() as unknown as Record<string, unknown>, args.patch));
      await invalidateContent();
      return config;
    },
  },
  {
    name: 'github_status',
    title: 'Compare with GitHub',
    description: 'In GitHub mode: what Publish would send, what GitHub has that is not here, and what changed on both sides.',
    inputSchema: schema({}),
    readOnly: true,
    needs: ['github:read'],
    run: async () => {
      requireGithubMode();
      return githubStatus();
    },
  },
  {
    name: 'github_publish',
    title: 'Publish to GitHub',
    description:
      'In GitHub mode: commit every change made here to the repository, in one commit. Refused while a file is changed on both sides.',
    inputSchema: schema({ message: string('The commit message.') }, ['message']),
    destructive: true,
    needs: ['github:publish'],
    run: async (args) => {
      requireGithubMode();
      return publishToGithub({ message: need(args, 'message') });
    },
  },
  {
    name: 'github_pull',
    title: 'Update from GitHub',
    description: 'In GitHub mode: bring down what changed on GitHub and was left alone here.',
    inputSchema: schema({}),
    needs: ['github:pull'],
    run: async () => {
      requireGithubMode();
      return pullFromGithub();
    },
  },
];

/* -------------------------------------------------------------------------- */
/*  Instructions                                                              */
/* -------------------------------------------------------------------------- */

/** How this site is put together, written for the AI on every connection. */
function instructions(scope: Scope): string {
  const { i18n, site } = readSiteConfig();
  const languages = i18n.enabled
    ? i18n.locales
        .map((code) =>
          code === i18n.defaultLocale
            ? `${localeLabel(code, i18n.labels)} (${code}, main: files have no suffix, e.g. intro.mdx)`
            : `${localeLabel(code, i18n.labels)} (${code}: intro.${code}.mdx)`,
        )
        .join('; ')
    : `one language, ${i18n.defaultLocale}`;

  return [
    `This is the documentation of "${site.name}", a Fumadocs site. Pages are MDX files under content/docs; paths in every tool are relative to it.`,
    `Languages: ${languages}. A translation sits beside the original with the language before the extension, and shares its name.`,
    'A folder is ordered by its meta.json ("pages": names without extension or language suffix, "..." for the rest). Its title in another language is meta.<locale>.json with only "title"/"description".',
    'Every page starts with YAML frontmatter: --- title: ... description: ... ---. Link to another page relatively, with the extension: [Raids](./raids.mdx), [FAQ](../informacoes/faq.mdx) -- the site sends the reader to the same page in their language.',
    'Components available without import: <Callout type="info|warn|error|success|idea" title="...">, <Tabs items={["A","B"]}><Tab value="A">...</Tab></Tabs>, <Steps><Step>...</Step></Steps>, <Cards><Card title href description /></Cards>, <Accordions><Accordion title>...</Accordion></Accordions>, <Files><Folder name><File name /></Folder></Files>, <TypeTable type={{...}} />.',
    'Text styling: <Color value="#ef4444">, <Underline color="#2563eb">, <mark> (yellow) or <Highlight color="#22c55e"> for a coloured highlight, <Align to="center"> around paragraphs. Never style="..." as a string: React refuses it and the page fails.',
    'MDX is stricter than Markdown: no HTML comments, void tags closed (<br />), and { and < in prose escaped. write_page checks the file and says what is wrong instead of saving a broken page.',
    'Read a page before rewriting it, keep what you were not asked to change, and keep the translations in step when the structure changes.',
    ...limits(scope),
  ].join('\n\n');
}

/** What this key may not do, so the AI can say so instead of trying and failing. */
function limits(scope: Scope): string[] {
  const { permissions, folders } = scope.grant;
  const out: string[] = [];

  if (!allPermissions(scope)) {
    out.push(
      `This API key is limited to: ${permissions.join(', ')}. Only the tools those allow are offered; for anything else, tell the user an editor can widen the key in Settings > AI (MCP).`,
    );
  }
  if (folders.length > 0) {
    out.push(
      `This API key is confined to these folders of content/docs: ${folders.join(', ')}. list_pages and search_pages show only what is inside them, and any path outside is refused.`,
    );
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/*  JSON-RPC                                                                  */
/* -------------------------------------------------------------------------- */

interface Message {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

type Reply = { jsonrpc: '2.0'; id: string | number | null } & (
  | { result: unknown }
  | { error: { code: number; message: string } }
);

function reply(id: Message['id'], result: unknown): Reply {
  return { jsonrpc: '2.0', id: id ?? null, result };
}

function failure(id: Message['id'], code: number, message: string): Reply {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } };
}

function allPermissions(scope: Scope): boolean {
  return TOOLS.every((tool) => tool.needs.every((permission) => scope.can(permission)));
}

/** Whether the key may use the tool at all; finer checks happen as it runs. */
function offered(tool: Tool, scope: Scope): boolean {
  return tool.needs.some((permission) => scope.can(permission));
}

function describeTool(tool: Tool) {
  return {
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: tool.inputSchema,
    annotations: {
      title: tool.title,
      readOnlyHint: tool.readOnly === true,
      destructiveHint: tool.destructive === true,
      openWorldHint: tool.name.startsWith('github_'),
    },
  };
}

async function callTool(params: Record<string, unknown> | undefined, scope: Scope) {
  const tool = TOOLS.find((candidate) => candidate.name === params?.name);
  if (!tool) return null;

  const args = isPlainObject(params?.arguments) ? params.arguments : {};

  try {
    if (!offered(tool, scope)) throw denied(tool.needs);
    const result = await tool.run(args, scope);
    const text = typeof result === 'string' ? result : JSON.stringify(result ?? { ok: true }, null, 2);
    return {
      content: [{ type: 'text', text }],
      ...(isPlainObject(result) ? { structuredContent: result } : {}),
    };
  } catch (error) {
    // a tool that fails is a result the model reads and can act on, not a
    // protocol error -- that is what `isError` is for
    const message =
      error instanceof ContentError
        ? error.message
        : (console.error('[mcp]', error), 'Unexpected server error.');
    return { content: [{ type: 'text', text: message }], isError: true };
  }
}

/**
 * One JSON-RPC message in, its reply out -- or `null` for a notification.
 * `grant` is what the key that sent it may do; there is no default, so a
 * caller cannot forget it and hand out full access.
 */
export async function handleMessage(message: Message, grant: McpGrant): Promise<Reply | null> {
  const scope = new Scope(grant);
  const isRequest = message.id !== undefined && message.id !== null;

  if (message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return isRequest ? failure(message.id, -32600, 'Invalid request.') : null;
  }

  // notifications (`notifications/initialized`, `notifications/cancelled`)
  // need no answer, and this server has nothing to do on any of them
  if (!isRequest) return null;

  switch (message.method) {
    case 'initialize': {
      const asked = typeof message.params?.protocolVersion === 'string' ? message.params.protocolVersion : '';
      return reply(message.id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'fumaweb', title: `${readSiteConfig().site.name} editor`, version: '1.0.0' },
        instructions: instructions(scope),
      });
    }

    case 'ping':
      return reply(message.id, {});

    case 'tools/list':
      return reply(message.id, { tools: TOOLS.filter((tool) => offered(tool, scope)).map(describeTool) });

    case 'tools/call': {
      const result = await callTool(message.params, scope);
      return result
        ? reply(message.id, result)
        : failure(message.id, -32602, `Unknown tool "${String(message.params?.name)}".`);
    }

    default:
      return failure(message.id, -32601, `Method not found: ${message.method}`);
  }
}

/** Every tool and the permissions that offer it, for Settings to show what each permission unlocks. */
export const TOOL_PERMISSIONS = TOOLS.map((tool) => ({ name: tool.name, needs: tool.needs }));
