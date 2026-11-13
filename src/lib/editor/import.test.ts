import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Magic Import, end to end.
 *
 * A real HTTP server on the loopback stands in for the wiki, and the import
 * writes real files into a folder of its own under `content/docs`, which is
 * removed afterwards. Nothing is mocked: this is the fetch, the conversion
 * and the write, in the order the editor runs them.
 *
 * Worth the setup because the pieces either side of the conversion are where
 * an import goes wrong in ways no unit test sees -- a page written to the
 * wrong filename, a `meta.json` that reorders somebody's sidebar, a
 * translation landing as its own page instead of beside the original.
 */

// Set before the module is imported: the guard against private addresses is
// read at call time, but keeping it here makes the intent obvious.
process.env.FUMAWEB_IMPORT_ALLOW_PRIVATE = '1';

// The site's languages decide which file a page lands in -- the main one is
// unsuffixed -- so the test brings its own rather than reading whatever
// `docs.config.json` the project happens to have: English main, Portuguese
// beside it.
const CONFIG = path.join(process.cwd(), '.data', 'import-test-config.json');
await fs.mkdir(path.dirname(CONFIG), { recursive: true });
await fs.writeFile(
  CONFIG,
  JSON.stringify({ i18n: { enabled: true, defaultLocale: 'en', locales: ['en', 'pt-br'] } }),
);
process.env.FUMAWEB_CONFIG_FILE = CONFIG;

const { planImport, runImport } = await import('./import');
const { CONTENT_DIR } = await import('./content');

/** A folder of its own, so a failure cannot leave anything in the real tree. */
const DIR = '__import_test__';
const ROOT = path.join(CONTENT_DIR, DIR);

/* -------------------------------------------------------------------------- */
/*  The wiki being imported                                                   */
/* -------------------------------------------------------------------------- */

const PAGES: Record<string, string> = {
  '/llms.txt': `# Fixture Wiki

> A wiki that exists to be imported.

## Começando

- [Início](http://HOST/index.md): A porta de entrada.
- [Cash](http://HOST/sistemas/cash.md): A moeda do servidor.

## Comandos

- [Gerais](http://HOST/comandos/gerais.md)

## English

- [Cash](http://HOST/en/sistemas/cash.md): The server currency.
`,

  // Mintlify's wrapper, verbatim in shape: a bare index URL at the top and a
  // credit sentence at the bottom that does not begin with the credit words.
  '/index.md': `> ## Documentation Index
> Fetch the complete documentation index at: http://HOST/llms.txt
> Use this file to discover all available pages before exploring further.

# Início

Veja [cash](http://HOST/sistemas/cash.md) e [comandos](http://HOST/comandos/gerais.md).

This documentation is built and hosted on [Mintlify](https://mintlify.com), a developer documentation platform.
`,

  // GitBook's wrapper, which phrases the same notice as a Markdown link
  '/sistemas/cash.md': `> For the complete documentation index, see [llms.txt](http://HOST/llms.txt).

# <mark style="color:red">**Cash**</mark>

{% content-ref url="/pages/-Mca1yJWcImkUxZRu1ZE" %}
[Comandos](/comandos/gerais.md)
{% endcontent-ref %}

Use \`/pagar {jogador} {valor}\` para transferir.

{% hint style="warning" %}
Cuidado: 1 < 2.
{% endhint %}

<table><thead><tr><th width="80">Cmd</th></tr></thead><tbody><tr><td>/cash<br>/saldo</td></tr></tbody></table>

![Tela](/images/cash.png)

_Powered by [GitBook](https://gitbook.com)_
`,

  '/comandos/gerais.md': `# Comandos gerais

{% tabs %}
{% tab title="Java" %}
Java.
{% endtab %}
{% tab title="Bedrock" %}
Bedrock.
{% endtab %}
{% endtabs %}
`,

  '/en/sistemas/cash.md': `# Cash

The server currency. See [commands](http://HOST/en/comandos/gerais.md).
`,
};

let server: http.Server;
let origin = '';

/** A site with no `llms.txt`, which is most of the web. */
let blankServer: http.Server;
let blankOrigin = '';

beforeAll(async () => {
  server = http.createServer((request, response) => {
    const body = PAGES[(request.url ?? '').split('?')[0]];

    if (body === undefined) {
      response.writeHead(404).end('not found');
      return;
    }

    response.writeHead(200, { 'content-type': 'text/markdown; charset=utf-8' });
    response.end(body.replaceAll('HOST', origin.replace('http://', '')));
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  blankServer = http.createServer((_request, response) => {
    response.writeHead(404).end('not found');
  });

  await new Promise<void>((resolve) => blankServer.listen(0, '127.0.0.1', resolve));
  blankOrigin = `http://127.0.0.1:${(blankServer.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await new Promise<void>((resolve) => blankServer.close(() => resolve()));
  await fs.rm(ROOT, { recursive: true, force: true });
  await fs.rm(CONFIG, { force: true });
});

function options(overrides: Partial<Parameters<typeof runImport>[0]> = {}) {
  return {
    url: origin,
    sourceLocale: 'pt-br',
    dir: DIR,
    overwrite: false,
    ...overrides,
  };
}

const read = (relative: string) => fs.readFile(path.join(CONTENT_DIR, relative), 'utf8');

/* -------------------------------------------------------------------------- */
/*  Planning                                                                  */
/* -------------------------------------------------------------------------- */

describe('planImport', () => {
  it('finds every page and says where each one would land', async () => {
    const plan = await planImport(options());

    expect(plan.title).toBe('Fixture Wiki');
    expect(plan.summary).toBe('A wiki that exists to be imported.');

    expect(plan.pages.map((page) => page.target)).toEqual([
      `${DIR}/index.pt-br.mdx`,
      `${DIR}/sistemas/cash.pt-br.mdx`,
      `${DIR}/comandos/gerais.pt-br.mdx`,
      // the /en/ page is the *same* page in another language, so it lands
      // beside the first one rather than under an `en` folder
      `${DIR}/sistemas/cash.mdx`,
    ]);
  });

  it('carries the index’s titles, descriptions and sections', async () => {
    const plan = await planImport(options());

    expect(plan.pages[1]).toMatchObject({
      title: 'Cash',
      description: 'A moeda do servidor.',
      section: 'Começando',
      locale: 'pt-br',
      exists: false,
    });
    expect(plan.pages[2].section).toBe('Comandos');
  });

  it('writes nothing', async () => {
    await planImport(options());
    await expect(fs.access(ROOT)).rejects.toThrow();
  });

  it('falls back to the root index for an address inside the wiki', async () => {
    // pasting the page you happen to be looking at should still work
    const plan = await planImport(options({ url: `${origin}/sistemas/cash` }));

    expect(plan.index).toBe(`${origin}/llms.txt`);
    expect(plan.pages).toHaveLength(4);
  });

  it('refuses a site that publishes no index', async () => {
    await expect(planImport(options({ url: blankOrigin }))).rejects.toThrow(/llms\.txt/);
  });
});

/* -------------------------------------------------------------------------- */
/*  Running                                                                   */
/* -------------------------------------------------------------------------- */

describe('runImport', () => {
  it('writes every page, converted', async () => {
    const result = await runImport(options());

    expect(result.failed).toEqual([]);
    expect(result.imported).toHaveLength(4);

    const cash = await read(`${DIR}/sistemas/cash.pt-br.mdx`);

    // frontmatter the editor and the site both read
    expect(cash).toMatch(/^---\ntitle: Cash\ndescription: A moeda do servidor\.\n---\n/);

    // the conversions
    expect(cash).toContain('<Callout type="warn">');
    expect(cash).toContain('Cuidado: 1 &lt; 2.');
    expect(cash).toContain('`/pagar {jogador} {valor}`');
    expect(cash).toContain('<br />');
    expect(cash).not.toContain('style=');

    // neither platform's wrapper reaches the page
    expect(cash).not.toContain('llms.txt');
    expect(cash).not.toContain('Documentation Index');
    expect(cash).not.toContain('Powered by');

    // the cross-reference kept the author's link, not GitBook's page id
    expect(cash).toContain(`[Comandos](/docs/${DIR}/comandos/gerais)`);
    expect(cash).not.toContain('Mca1yJWcImkUxZRu1ZE');

    // the image is not copied, so its URL has to stay absolute
    expect(cash).toContain(`(${origin}/images/cash.png)`);
  });

  it('points links at the local routes, under the destination folder', async () => {
    const index = await read(`${DIR}/index.pt-br.mdx`);

    expect(index).toContain(`(/docs/${DIR}/sistemas/cash)`);
    expect(index).toContain(`(/docs/${DIR}/comandos/gerais)`);

    // Mintlify's wrapper, both ends of it
    expect(index).not.toContain('llms.txt');
    expect(index).not.toContain('Documentation Index');
    expect(index).not.toContain('Mintlify');
  });

  it('drops the locale directory from a translated page’s links', async () => {
    const english = await read(`${DIR}/sistemas/cash.mdx`);

    expect(english).toContain('title: Cash');
    expect(english).toContain(`(/docs/${DIR}/comandos/gerais)`);
    expect(english).not.toContain('/en/');
  });

  it('rebuilds a tab group for Fumadocs', async () => {
    const commands = await read(`${DIR}/comandos/gerais.pt-br.mdx`);

    expect(commands).toContain('<Tabs items={["Java","Bedrock"]}>');
    expect(commands).toContain('<Tab value="Java">');
  });

  it('writes a meta.json naming each folder and ordering it as the wiki did', async () => {
    const root = JSON.parse(await read(`${DIR}/meta.json`));
    expect(root.title).toBeTruthy();
    expect(root.pages).toContain('index');
    // `...` so a page added later still appears
    expect(root.pages).toContain('...');

    const systems = JSON.parse(await read(`${DIR}/sistemas/meta.json`));
    // the folder is named after the section its pages were listed under
    expect(systems.title).toBe('Começando');
    // one entry for the page, not two for the page and its translation
    expect(systems.pages).toEqual(['cash', '...']);
  });

  it('leaves a page that is already there alone', async () => {
    const target = `${DIR}/sistemas/cash.pt-br.mdx`;
    const marker = '\n\nEdited by hand.\n';
    await fs.appendFile(path.join(CONTENT_DIR, target), marker);

    const result = await runImport(options());

    expect(result.imported).toEqual([]);
    expect(result.skipped).toHaveLength(4);
    expect(await read(target)).toContain('Edited by hand.');
  });

  it('replaces one when asked, keeping the replaced version in its history', async () => {
    const target = `${DIR}/sistemas/cash.pt-br.mdx`;

    const result = await runImport(options({ overwrite: true }));

    expect(result.imported).toHaveLength(4);
    expect(await read(target)).not.toContain('Edited by hand.');

    const { list } = await import('./history');
    expect((await list(target)).length).toBeGreaterThan(0);
  });

  it('imports only the pages it is given', async () => {
    await fs.rm(ROOT, { recursive: true, force: true });

    const result = await runImport(
      options({ pages: [`${origin}/comandos/gerais.md`] }),
    );

    expect(result.imported.map((entry) => entry.target)).toEqual([
      `${DIR}/comandos/gerais.pt-br.mdx`,
    ]);
    await expect(fs.access(path.join(ROOT, 'sistemas'))).rejects.toThrow();
  });

  it('does not keep a meta.json somebody else wrote', async () => {
    await fs.rm(ROOT, { recursive: true, force: true });
    await fs.mkdir(path.join(ROOT, 'sistemas'), { recursive: true });

    const mine = `${JSON.stringify({ title: 'Mine', pages: ['cash'] }, null, 2)}\n`;
    await fs.writeFile(path.join(ROOT, 'sistemas', 'meta.json'), mine);

    await runImport(options({ overwrite: true }));

    expect(await read(`${DIR}/sistemas/meta.json`)).toBe(mine);
  });
});

/* -------------------------------------------------------------------------- */
/*  The guard                                                                 */
/* -------------------------------------------------------------------------- */

describe('addresses it refuses', () => {
  it('rejects a scheme that is not http', async () => {
    await expect(planImport(options({ url: 'file:///etc/passwd' }))).rejects.toThrow(
      /http and https/,
    );
  });

  it('rejects an empty address', async () => {
    await expect(planImport(options({ url: '   ' }))).rejects.toThrow(/required/);
  });

  it('refuses a private address unless the deployment opts in', async () => {
    const allowed = process.env.FUMAWEB_IMPORT_ALLOW_PRIVATE;
    delete process.env.FUMAWEB_IMPORT_ALLOW_PRIVATE;

    try {
      // the loopback, the link-local address cloud metadata answers on, and
      // a bare hostname -- none of which is a public wiki
      for (const url of ['http://127.0.0.1:8080', 'http://169.254.169.254/latest', 'http://intranet']) {
        await expect(planImport(options({ url }))).rejects.toThrow(/public addresses/);
      }
    } finally {
      process.env.FUMAWEB_IMPORT_ALLOW_PRIVATE = allowed;
    }
  });
});
