/**
 * End-to-end smoke check for the visual editor.
 *
 * Drives a real browser against a running dev server: mounts the editor, opens
 * a page, inserts a block through the slash menu, saves, and verifies the MDX
 * that landed on disk. Uses the system Chrome/Edge, so no browser download.
 *
 *   pnpm dev                 # in one terminal
 *   pnpm smoke               # in another
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE = process.env.SMOKE_BASE_URL ?? 'http://localhost:3000';
const CONTENT = path.join(process.cwd(), 'content', 'docs');
const SHOTS = path.join(process.cwd(), '.smoke');

const results = [];
let failures = 0;
/** Hashes of `content/docs` as the run found it, for the abort report below. */
let contentBefore = null;
/** The live page, so an abort can photograph whatever blocked it. */
let livePage = null;

/**
 * Wait until the editor has finished saving.
 *
 * `save()` ignores a call made while another save is in flight, so a click
 * that lands in that window is silently dropped. Waiting for the file alone
 * is not enough: the bytes land before the save finishes.
 */
async function waitForIdle(page) {
  await page.waitForFunction(
    () => {
      const bar = document.querySelector('[data-status-bar]')?.textContent ?? '';
      return bar.includes('Saved') && !bar.includes('Saving');
    },
    null,
    { timeout: 20000 },
  );
}

/**
 * Wait until a file on disk satisfies `predicate`.
 *
 * The UI is not a safe proxy for the write: the sidebar badge can render from
 * state the editor already holds, so asserting on the file is the only way to
 * know it actually landed. Returns how long it took, or null on timeout.
 */
async function waitForFile(file, predicate, timeout = 10000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      if (predicate(fs.readFileSync(file, 'utf8'))) return Date.now() - started;
    } catch {
      /* not written yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return null;
}

/**
 * Hash every file under `content/docs`, so the run can prove it only touched
 * the pages it created. The suite drives a real editor against a real
 * repository: a locator that matches the wrong page writes to a real file,
 * and that must fail the run rather than land as a silent edit.
 */
function snapshotContent() {
  const files = {};

  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else files[path.relative(CONTENT, full).split(path.sep).join('/')] = crypto
        .createHash('md5')
        .update(fs.readFileSync(full))
        .digest('hex');
    }
  })(CONTENT);

  return files;
}

/**
 * Type into a dialog once its field actually has focus.
 *
 * The field is focused and selected from an effect, so a keystroke sent in
 * the frame before that lands goes nowhere -- and Enter then submits the
 * value already in the box, which for a rename means "no change" and a
 * silently skipped operation.
 */
async function typeIntoDialog(page, label, value) {
  const selector = `[role="dialog"][aria-label="${label}"] input`;
  await page.waitForSelector(selector, { timeout: 10000 });
  await page.waitForFunction(
    (target) => document.activeElement === document.querySelector(target),
    selector,
    { timeout: 10000 },
  );
  await page.keyboard.type(value);
}

/**
 * Open a page from the sidebar and wait until the editor is really showing it.
 *
 * Switching pages is asynchronous: the file is fetched, parsed and pushed into
 * the editor. Acting before that lands means a locator like
 * `[data-block="Callout"]` can match the *previous* page's blocks, and the
 * save that follows then writes to the wrong file -- which is how a test run
 * could quietly edit a real page in `content/docs`.
 */
async function openPage(page, name, expectedPath) {
  await page.locator(`nav button:has-text("${name}")`).first().click();

  // Leaving unsaved work behind asks first, and this suite always means to
  // discard. The editor used to call `window.confirm`, which Playwright
  // auto-dismisses -- so the switch was silently *cancelled* and the run
  // carried on against the wrong page. Now it is a real dialog: answer it.
  const discard = page
    .locator('[role="dialog"][aria-label="Unsaved changes"] button:has-text("Discard")')
    .first();
  await discard
    .waitFor({ timeout: 1500 })
    .then(() => discard.click())
    .catch(() => {
      /* nothing unsaved; no question was asked */
    });

  await page.waitForFunction(
    (path) => document.querySelector('[data-status-bar]')?.textContent?.includes(path) === true,
    expectedPath,
    { timeout: 20000 },
  );
}

function check(name, condition, detail = '') {
  const ok = Boolean(condition);
  if (!ok) failures++;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });

  // A run that aborts half way leaves its probe pages behind, and a probe
  // left as a draft poisons the next run. Clear them before the baseline, so
  // a failure never cascades into the following runs.
  // versions of the probe pages, which only this suite creates
  fs.rmSync(path.join(process.cwd(), '.data', 'history', 'smoke-probe.mdx'), {
    recursive: true,
    force: true,
  });
  fs.rmSync(path.join(process.cwd(), '.data', 'history', 'smoke-renamed.mdx'), {
    recursive: true,
    force: true,
  });

  for (const stale of [
    'smoke-probe.mdx',
    'smoke-probe-copy.mdx',
    'smoke-renamed.mdx',
    'smoke-renamed-copy.mdx',
  ]) {
    fs.rmSync(path.join(CONTENT, stale), { force: true });
  }

  // every page that exists before the run must still be byte-identical after
  contentBefore = snapshotContent();

  // kept so the settings test can restore whatever was configured
  const configPath = path.join(process.cwd(), 'docs.config.json');
  const originalConfigText = fs.readFileSync(configPath, 'utf8');
  const originalConfig = JSON.parse(originalConfigText);

  // The editor's own text follows the main language, and every selector below
  // is written in English. Pin it for the run rather than having the suite
  // pass or fail depending on a setting; the original is put back at the end.
  if (originalConfig.i18n?.defaultLocale && originalConfig.i18n.defaultLocale !== 'en') {
    fs.writeFileSync(
      configPath,
      JSON.stringify(
        {
          ...originalConfig,
          i18n: {
            ...originalConfig.i18n,
            defaultLocale: 'en',
            locales: [...new Set(['en', ...(originalConfig.i18n.locales ?? [])])],
          },
        },
        null,
        2,
      ) + '\n',
    );
  }

  const browser = await chromium.launch({
    channel: process.env.SMOKE_CHANNEL ?? 'msedge',
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  livePage = page;

  const consoleErrors = [];

  // Editor API calls that failed, with their URL: a console line only says
  // "404", which is no help when the question is *which path* was asked for.
  const failedCalls = [];
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url().includes('/api/editor/')) {
      const body = response.request().postData();
      failedCalls.push(
        `${response.status()} ${response.url().replace(/^https?:\/\/[^/]+/, '')}` +
          (body ? ` ${body}` : ''),
      );
    }
  });

  // Record where and when: a bare message gives nothing to work from when the
  // error only shows up partway through a long sequence.
  const trace = (text) => `${text}  (after ${results.length} checks)`;

  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const where = message.location();
    const at = where?.url ? ` [${where.url.split('/').pop()}:${where.lineNumber}]` : '';
    consoleErrors.push(trace(`${message.text()}${at}`));
  });
  page.on('pageerror', (error) => consoleErrors.push(trace(`pageerror: ${error.message}`)));

  await page.goto(`${BASE}/editor`, { waitUntil: 'networkidle' });

  /* --- the editor mounts ------------------------------------------------- */

  await page.waitForSelector('.ProseMirror', { timeout: 20000 });
  check('editor mounts', await page.locator('.ProseMirror').count());

  // the sidebar is populated from the API
  await page.waitForSelector('nav button:has-text("Components")', { timeout: 20000 });
  const sidebarItems = await page.locator('nav li').count();
  check('sidebar lists pages', sidebarItems >= 3, `${sidebarItems} rows`);

  // Autosave is on by default; turn it off so every save below is deliberate
  // and the Save button is reliably enabled when the test clicks it.
  const autosaveToggle = page.locator('[data-status-bar] button:has-text("Autosave")');
  await autosaveToggle.waitFor({ timeout: 20000 });
  if ((await autosaveToggle.innerText()).includes('on')) await autosaveToggle.click();
  check('autosave can be turned off', (await autosaveToggle.innerText()).includes('off'));

  /* --- opening a page renders every block type --------------------------- */

  await openPage(page, 'Components', 'content/docs/components.mdx');

  // Node views mount asynchronously and not in document order, so wait for the
  // whole page to settle rather than for the first block to appear.
  await page
    .waitForFunction(
      () => {
        const count = (selector) => document.querySelectorAll(selector).length;
        return (
          count('[data-block="Callout"]') >= 4 &&
          count('[data-block="Tabs"]') >= 1 &&
          count('[data-block="Accordions"]') >= 1 &&
          count('[data-block="Files"]') >= 1 &&
          count('[data-block="TypeTable"]') >= 1 &&
          count('.ProseMirror pre code') >= 4 &&
          count('.ProseMirror table') >= 1
        );
      },
      null,
      { timeout: 30000 },
    )
    // on timeout fall through: the checks below report the real counts
    .catch(() => {});

  const blockCounts = await page.evaluate(() => {
    const count = (label) => document.querySelectorAll(`[data-block="${label}"]`).length;
    return {
      callout: count('Callout'),
      tabs: count('Tabs'),
      accordions: count('Accordions'),
      accordion: count('Accordion'),
      files: count('Files'),
      typeTable: count('TypeTable'),
      code: document.querySelectorAll('.ProseMirror pre code').length,
      tables: document.querySelectorAll('.ProseMirror table').length,
      taskItems: document.querySelectorAll('.ProseMirror input[type="checkbox"]').length,
    };
  });

  check('callouts render', blockCounts.callout === 4, `${blockCounts.callout} of 4`);
  check('tabs render', blockCounts.tabs === 1, String(blockCounts.tabs));
  check('accordions render', blockCounts.accordions === 1, String(blockCounts.accordions));
  check('accordion items render', blockCounts.accordion === 2, `${blockCounts.accordion} of 2`);
  check('file tree renders', blockCounts.files === 1, String(blockCounts.files));
  check('type table renders', blockCounts.typeTable === 1, String(blockCounts.typeTable));
  check('code blocks render', blockCounts.code >= 4, `${blockCounts.code} found`);
  check('gfm table renders', blockCounts.tables === 1, String(blockCounts.tables));
  check('task list renders', blockCounts.taskItems === 2, `${blockCounts.taskItems} of 2`);

  // the type table is editable, not just displayed
  const typeTableInputs = await page
    .locator('[data-block="TypeTable"] input')
    .count();
  check('type table rows are editable', typeTableInputs >= 12, `${typeTableInputs} inputs`);

  // tabs show one panel at a time
  const visibleTabPanels = await page.evaluate(
    () =>
      [...document.querySelectorAll('.fd-ed-tabpanel')].filter(
        (element) => getComputedStyle(element).display !== 'none',
      ).length,
  );
  check('only the active tab panel is visible', visibleTabPanels === 1, `${visibleTabPanels} shown`);

  await page.screenshot({ path: path.join(SHOTS, 'components.png'), fullPage: false });

  /* --- the toolbar follows the caret -------------------------------------- */

  // The shell only re-renders on `dirty`, which flips once and never again,
  // so the toolbar used to freeze after the first edit: the block dropdown
  // and every active state stopped matching where the caret was.
  const blockTrigger = page.locator('button[aria-label="Block type"]');
  check(
    'the block control is not a native select',
    (await page.locator('select').count()) === 0,
  );

  await page.locator('.ProseMirror h2').first().click();
  await page.waitForTimeout(300);
  const onHeading = (await blockTrigger.innerText()).trim();
  await page.locator('.ProseMirror p').first().click();
  await page.waitForTimeout(300);
  const onParagraph = (await blockTrigger.innerText()).trim();
  check(
    'the block control follows the caret',
    onHeading.startsWith('Heading') && onParagraph === 'Paragraph',
    `heading: ${onHeading} | paragraph: ${onParagraph}`,
  );

  // and the two bars above the content line up
  const barsAligned = await page.evaluate(() => {
    const box = (el) => Math.round(el.getBoundingClientRect().bottom);
    const sidebar = document.querySelector('aside header');
    const toolbar = document.querySelector('button[aria-label="Block type"]')?.closest('div.flex');
    return sidebar && toolbar ? box(sidebar) === box(toolbar) : false;
  });
  check('the sidebar header and toolbar line up', barsAligned);

  const bottomAligned = await page.evaluate(() => {
    const edge = (el) => Math.round(el.getBoundingClientRect().top);
    const footers = [...document.querySelectorAll('footer')];
    const sidebar = footers.find((f) => !f.hasAttribute('data-status-bar'));
    const status = document.querySelector('[data-status-bar]');
    return sidebar && status ? edge(sidebar) === edge(status) : false;
  });
  check('the sidebar footer and status bar line up', bottomAligned);

  /* --- the MDX panel shows the real output ------------------------------- */

  await page.locator('header button:has-text("MDX")').click();
  await page.waitForSelector('aside:has-text("MDX output") pre', { timeout: 10000 });
  const mdxPreview = await page.locator('aside:has-text("MDX output") pre').innerText();
  check('mdx panel shows frontmatter', mdxPreview.startsWith('---'));
  check('mdx panel shows a callout', mdxPreview.includes('<Callout'));
  check('mdx panel shows tabs', mdxPreview.includes('<Tabs'));
  await page.locator('header button:has-text("MDX")').click();

  /* --- round-trip: open a page and save it unchanged --------------------- */

  const guidesPath = path.join(CONTENT, 'guides', 'round-trip.mdx');
  const before = fs.readFileSync(guidesPath, 'utf8');

  // folders start expanded, so the child page is already reachable
  await openPage(page, 'Round-trip safety', 'content/docs/guides/round-trip.mdx');
  await page.waitForFunction(
    () => document.querySelector('.ProseMirror')?.textContent?.includes('lossy format'),
    null,
    { timeout: 20000 },
  );

  // make a real edit, then undo it, so the document is dirty-then-identical
  await page.locator('.ProseMirror').click();
  await page.keyboard.type('zz');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');

  await page.locator('header button:has-text("Save")').click();
  await page.waitForFunction(
    () => document.querySelector('[data-status-bar]')?.textContent?.includes('Saved'),
    null,
    { timeout: 20000 },
  );

  const after = fs.readFileSync(guidesPath, 'utf8');
  check(
    'saving an unchanged page rewrites it byte for byte',
    after === before,
    after === before ? '' : firstDifference(before, after),
  );

  /* --- slash menu inserts a block --------------------------------------- */

  const probePath = path.join(CONTENT, 'smoke-probe.mdx');
  fs.writeFileSync(probePath, '---\ntitle: Smoke Probe\n---\n\nSeed paragraph.\n', 'utf8');

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('nav button:has-text("Smoke Probe")', { timeout: 20000 });
  await openPage(page, 'Smoke Probe', 'content/docs/smoke-probe.mdx');
  await page.waitForFunction(
    () => document.querySelector('.ProseMirror')?.textContent?.includes('Seed paragraph'),
    null,
    { timeout: 20000 },
  );

  // put the cursor at the very end, open a new line, then use the slash menu
  await page.locator('.ProseMirror p:has-text("Seed paragraph")').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('/callout');

  await page.waitForSelector('button:has-text("Info, warning, error, success")', { timeout: 10000 });
  check('slash menu opens and filters', true);
  await page.keyboard.press('Enter');

  await page.waitForFunction(
    () => document.querySelectorAll('[data-block="Callout"]').length > 0,
    null,
    { timeout: 10000 },
  );
  check('slash menu inserts a callout', true);

  // type into the callout, set its type, give it a title
  await page.keyboard.type('Inserted from the slash menu.');
  await page.locator('[data-block="Callout"] button:has-text("warn")').first().click();
  await page.locator('[data-block="Callout"] input[placeholder="Title (optional)"]').fill('Heads up');

  await page.screenshot({ path: path.join(SHOTS, 'slash-insert.png'), fullPage: false });

  await page.locator('header button:has-text("Save")').click();
  await page.waitForFunction(
    () => document.querySelector('[data-status-bar]')?.textContent?.includes('Saved'),
    null,
    { timeout: 20000 },
  );

  const probe = fs.readFileSync(probePath, 'utf8');
  check('saved mdx has the callout', probe.includes('<Callout type="warn" title="Heads up">'), probe);
  check('saved mdx has the typed text', probe.includes('Inserted from the slash menu.'));
  check('saved mdx kept the seed paragraph', probe.includes('Seed paragraph.'));

  /* --- status bar -------------------------------------------------------- */

  const statusBar = await page.locator('[data-status-bar]').innerText();
  check('status bar counts words', /\d+ words/.test(statusBar), statusBar.replace(/\s+/g, ' '));
  check('status bar shows autosave state', /Autosave (on|off)/.test(statusBar));

  /* --- history ------------------------------------------------------------ */

  // The save above replaced a file that already existed, so its previous
  // state should be recoverable.
  const historyResponse = await page.evaluate(
    async () =>
      await (await fetch('/api/editor/history?path=smoke-probe.mdx')).json(),
  );
  check(
    'a save records the state it replaced',
    historyResponse.versions.length >= 1,
    `${historyResponse.versions.length} versions`,
  );

  await page.locator('header button[title="Page history"]').click();
  await page.waitForSelector('[role="dialog"][aria-label="Page history"]', { timeout: 10000 });
  await page.waitForTimeout(600);
  check(
    'the history panel diffs a version against the page',
    (await page.locator('[aria-label="Page history"] table tr').count()) > 0,
  );
  await page.locator('[aria-label="Page history"] button:has-text("Close")').click();
  await page.waitForSelector('[role="dialog"]', { state: 'detached', timeout: 10000 });

  /* --- draft / publish --------------------------------------------------- */

  // the button reads "Unpublish" while the page is live
  await page.locator('header button:has-text("Unpublish")').click();
  // scoped to the probe's own row: another page left as a draft by an
  // aborted run would otherwise satisfy a page-wide selector
  const draftBadge = 'nav li:has(button:has-text("Smoke Probe")) [title^="Draft"]';
  await page.locator(draftBadge).first().waitFor({ timeout: 20000 });

  const draftedIn = await waitForFile(probePath, (text) => text.includes('draft: true'));
  check('unpublishing writes draft: true', draftedIn !== null, `${draftedIn ?? '>10000'}ms`);
  await waitForIdle(page);
  check('sidebar badges the draft', (await page.locator(draftBadge).count()) > 0);

  // and reads "Publish" once it is a draft
  await page.locator('header button:has-text("Publish")').click();
  await page.locator(draftBadge).first().waitFor({ state: 'detached', timeout: 20000 });

  const republishedIn = await waitForFile(probePath, (text) => !text.includes('draft: true'));
  check('publishing removes the draft flag', republishedIn !== null, `${republishedIn ?? '>10000'}ms`);
  await waitForIdle(page);

  /* --- command palette --------------------------------------------------- */

  await page.keyboard.press('Control+K');
  await page.waitForSelector('[aria-label="Command palette"]', { timeout: 10000 });
  check('command palette opens on Ctrl+K', true);

  await page.keyboard.type('Round-trip');
  await page.waitForFunction(
    () =>
      document.querySelectorAll('[aria-label="Command palette"] button').length > 0 &&
      document
        .querySelector('[aria-label="Command palette"]')
        ?.textContent?.includes('Round-trip safety'),
    null,
    { timeout: 10000 },
  );
  await page.keyboard.press('Enter');

  await page.waitForFunction(
    () => document.querySelector('.ProseMirror')?.textContent?.includes('lossy format'),
    null,
    { timeout: 20000 },
  );
  check('command palette jumps to a page', true);

  /* --- publication settings ---------------------------------------------- */

  await page.locator('header button[title="Publication settings"]').click();
  await page.waitForSelector('[aria-label="Publication settings"]', { timeout: 10000 });

  const nameField = page.locator('[aria-label="Publication settings"] input').first();
  check('settings dialog loads the current config', (await nameField.inputValue()) !== '');

  await nameField.fill('Smoke Renamed Docs');
  await page.locator('[aria-label="Publication settings"] button:has-text("Save settings")').click();
  await page.waitForFunction(
    () =>
      document
        .querySelector('[aria-label="Publication settings"]')
        ?.textContent?.includes('Saved'),
    null,
    { timeout: 20000 },
  );

  const writtenConfig = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'docs.config.json'), 'utf8'));
  check(
    'settings write docs.config.json',
    writtenConfig.site.name === 'Smoke Renamed Docs',
    writtenConfig.site.name,
  );

  /* --- settings tabs ------------------------------------------------------ */

  const tabNames = await page.locator('[aria-label="Settings sections"] button').allInnerTexts();
  check(
    'settings are grouped into tabs',
    ['Site', 'Navbar', 'Footer', 'Pages', 'Maintenance', 'Publishing'].every((name) =>
      tabNames.includes(name),
    ),
    tabNames.join(', '),
  );

  // a toggle on another tab must reach disk, not just the screen
  await page.locator('[aria-label="Settings sections"] button:has-text("Pages")').click();
  await page.locator('[aria-label="Publication settings"] label:has-text("Copy Markdown") input').click();
  await page.locator('[aria-label="Publication settings"] button:has-text("Save settings")').click();
  const copyOff = await waitForFile(
    path.join(process.cwd(), 'docs.config.json'),
    (text) => JSON.parse(text).pageActions.copyMarkdown === false,
  );
  check('a tab toggle is written to the config', copyOff !== null, `${copyOff ?? '>10000'}ms`);

  // back on, so the repository is left as it was
  await page.locator('[aria-label="Publication settings"] label:has-text("Copy Markdown") input').click();
  await page.locator('[aria-label="Publication settings"] button:has-text("Save settings")').click();
  await waitForFile(
    path.join(process.cwd(), 'docs.config.json'),
    (text) => JSON.parse(text).pageActions.copyMarkdown === true,
  );

  await page.locator('[aria-label="Settings sections"] button:has-text("Site")').click();

  // put the name back so the repository is left as it was
  await nameField.fill(originalConfig.site.name);
  await page.locator('[aria-label="Publication settings"] button:has-text("Save settings")').click();
  await page.waitForFunction(
    (expected) =>
      document
        .querySelector('[aria-label="Publication settings"]')
        ?.textContent?.includes('Saved') === true,
    originalConfig.site.name,
    { timeout: 20000 },
  );
  await page.locator('[aria-label="Publication settings"] button[title="Close"]').click();

  /* --- rename ------------------------------------------------------------ */

  // Renaming went through `window.prompt`, which throws outright in some
  // browsers -- the feature was simply unusable and nothing here noticed.
  await page.locator('nav button:has-text("Smoke Probe")').first().hover();
  await page
    .locator('nav li:has(button:has-text("Smoke Probe")) button[title="Rename"]')
    .first()
    .click();
  await page.waitForSelector('[role="dialog"][aria-label="Rename"]', { timeout: 10000 });

  const renameField = page.locator('[role="dialog"][aria-label="Rename"] input');
  check(
    'rename opens with the current name',
    (await renameField.inputValue()) === 'smoke-probe',
    await renameField.inputValue(),
  );

  // typing replaces the pre-selected name; the extension is added for you, so
  // typing one must not produce `smoke-renamed.mdx.mdx`
  await typeIntoDialog(page, 'Rename', 'smoke-renamed.mdx');
  check(
    'rename previews the file it will write',
    (await page.locator('[role="dialog"][aria-label="Rename"] p.font-mono').innerText()) ===
      'smoke-renamed.mdx',
  );

  // A rename moves the file and *then* refetches the tree. Until that lands
  // the sidebar still holds the old path, so the next rename would open with
  // the stale name, write the same name back, and be skipped as a no-op.
  const firstRenameSettled = page.waitForResponse(
    (response) => response.url().includes('/api/editor/tree') && response.status() === 200,
    { timeout: 20000 },
  );
  await page.keyboard.press('Enter');
  await page.waitForSelector('[role="dialog"]', { state: 'detached', timeout: 10000 });
  await firstRenameSettled;

  const renamedPath = path.join(CONTENT, 'smoke-renamed.mdx');
  const movedIn = await waitForFile(renamedPath, () => true);
  check(
    'rename moves the file',
    movedIn !== null && !fs.existsSync(probePath),
    fs.existsSync(path.join(CONTENT, 'smoke-renamed.mdx.mdx'))
      ? 'wrote smoke-renamed.mdx.mdx'
      : `${movedIn ?? '>10000'}ms`,
  );

  // put it back, so the duplicate and cleanup below still find it
  await page.locator('nav button:has-text("Smoke Probe")').first().hover();
  await page
    .locator('nav li:has(button:has-text("Smoke Probe")) button[title="Rename"]')
    .first()
    .click();
  await page.waitForSelector('[role="dialog"][aria-label="Rename"]', { timeout: 10000 });

  // A rename moves the file and *then* refetches the tree, so for a moment
  // the sidebar still holds the old path -- acting on a row in that window
  // asks the server for a file that is no longer there. Wait for the refetch,
  // not just for the bytes to land.
  const treeRefetched = page.waitForResponse(
    (response) => response.url().includes('/api/editor/tree') && response.status() === 200,
    { timeout: 20000 },
  );
  await typeIntoDialog(page, 'Rename', 'smoke-probe');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[role="dialog"]', { state: 'detached', timeout: 10000 });

  // the status bar is no help here: the palette test left the editor on
  // another page, so it never names this file whatever the rename does
  check('rename puts the file back', (await waitForFile(probePath, () => true)) !== null);
  await treeRefetched;

  /* --- delete asks first --------------------------------------------------- */

  await page.locator('nav button:has-text("Smoke Probe")').first().hover();
  await page
    .locator('nav li:has(button:has-text("Smoke Probe")) button[title="Delete"]')
    .first()
    .click();
  await page.waitForSelector('[role="dialog"][aria-label="Delete"]', { timeout: 10000 });
  await page.locator('[role="dialog"][aria-label="Delete"] button:has-text("Cancel")').click();
  await page.waitForSelector('[role="dialog"]', { state: 'detached', timeout: 10000 });
  check('cancelling the delete dialog keeps the page', fs.existsSync(probePath));

  /* --- duplicate --------------------------------------------------------- */

  await page.locator('nav button:has-text("Smoke Probe")').first().hover();
  await page
    .locator('nav li:has(button:has-text("Smoke Probe")) button[title="Duplicate"]')
    .first()
    .click();
  // assert the file, and report the editor's own error banner when it does
  // not appear -- a silent "nothing happened" is the hard case to diagnose
  const copyPath = path.join(CONTENT, 'smoke-probe-copy.mdx');
  const copiedIn = await waitForFile(copyPath, () => true);
  check(
    'duplicating a page creates a copy',
    copiedIn !== null,
    copiedIn !== null
      ? `${copiedIn}ms`
      : (failedCalls.at(-1) ?? 'no failed call recorded'),
  );

  // Duplicating also *opens* the copy. Two `open` calls in flight settle in
  // whatever order the requests come back, so let this one land before the
  // next section asks for another page.
  await page.waitForFunction(
    () => document.querySelector('[data-status-bar]')?.textContent?.includes('smoke-probe-copy.mdx'),
    null,
    { timeout: 20000 },
  );

  /* --- the slash menu paints above block chrome -------------------------- */

  // The suggestion plugin mounts the menu on <body> and positions it but sets
  // no z-index, while block chrome is z-20 -- and a positive z-index always
  // paints above an auto one, so badges and delete buttons bled through.
  // Opened over the component-heavy page, every point of the menu must
  // hit-test to the menu itself.
  const componentsPath = path.join(CONTENT, 'components.mdx');
  const componentsBytes = fs.readFileSync(componentsPath);

  await openPage(page, 'Components', 'content/docs/components.mdx');
  await page.waitForSelector('[data-block="Callout"]', { timeout: 20000 });

  // anchor on a known paragraph: the page ends in a table, and Ctrl+End would
  // drop the caret into a cell, where the menu closes again straight away
  await page.locator('.ProseMirror p:has-text("Regular paragraph text")').first().click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('/');
  await page.waitForSelector('.fd-ed-suggestion', { timeout: 10000 });

  const menuBox = await page.locator('.fd-ed-suggestion').boundingBox();
  // park the pointer on the menu, so hover-only chrome underneath is showing
  await page.mouse.move(menuBox.x + menuBox.width / 2, menuBox.y + menuBox.height / 2);
  await page.waitForTimeout(400);

  const stacking = await page.evaluate(() => {
    const menu = document.querySelector('.fd-ed-suggestion');
    if (!menu) return { closed: true, intruders: [], zIndex: 'n/a' };
    const rect = menu.getBoundingClientRect();
    const intruders = new Set();

    // inset by 2px so the sample never lands on the border itself
    for (let gx = 0; gx <= 10; gx++) {
      for (let gy = 0; gy <= 16; gy++) {
        const x = rect.left + 2 + (gx / 10) * (rect.width - 4);
        const y = rect.top + 2 + (gy / 16) * (rect.height - 4);
        const element = document.elementFromPoint(x, y);
        if (element && !menu.contains(element)) {
          intruders.add((element.textContent || element.tagName).trim().slice(0, 20));
        }
      }
    }

    return { intruders: [...intruders], zIndex: getComputedStyle(menu).zIndex };
  });

  check(
    'nothing paints over the slash menu',
    !stacking.closed && stacking.intruders.length === 0,
    stacking.closed
      ? 'the menu closed before it could be measured'
      : stacking.intruders.join(', ') || `z-index ${stacking.zIndex}`,
  );

  await page.screenshot({ path: path.join(SHOTS, 'slash-stacking.png'), fullPage: false });
  await page.keyboard.press('Escape');

  check(
    'opening the slash menu writes nothing to disk',
    fs.readFileSync(componentsPath).equals(componentsBytes),
  );

  /* --- the icon picker ----------------------------------------------------- */

  // The frontmatter icon used to be a text field you typed a Lucide name
  // into; a wrong one failed silently at build time. This page is never
  // saved by the run, so the integrity check below also proves that opening
  // the picker writes nothing.
  await page.locator('summary:has-text("Frontmatter"), button:has-text("Frontmatter")').first().click();
  await page.waitForTimeout(400);

  // its own attribute: the toolbar's colour buttons open dialogs too, and
  // come first in the page
  const iconTrigger = page.locator('button[data-icon-picker]');
  await iconTrigger.click();
  await page.waitForSelector('[role="dialog"][aria-label="Pick an icon"]', { timeout: 10000 });
  await page.waitForFunction(
    () => document.querySelectorAll('[aria-label="Pick an icon"] button[title]').length > 10,
    null,
    { timeout: 15000 },
  );
  check(
    'the icon picker draws icons rather than listing names',
    (await page.locator('[aria-label="Pick an icon"] button[title] svg').count()) > 20,
  );

  await page.locator('[aria-label="Pick an icon"] input').fill('book');
  await page.waitForTimeout(700);
  const iconNames = await page
    .locator('[aria-label="Pick an icon"] button[title]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('title')));
  check(
    'the icon picker searches',
    iconNames.length > 0 && iconNames.every((name) => name.toLowerCase().includes('book')),
    iconNames.slice(0, 4).join(', '),
  );

  await page.locator('[aria-label="Pick an icon"] button[title="BookOpen"]').first().click();
  await page.waitForTimeout(400);
  check(
    'picking an icon fills the field',
    (await iconTrigger.innerText()).includes('BookOpen'),
    (await iconTrigger.innerText()).trim(),
  );

  fs.writeFileSync(configPath, originalConfigText);

  // deleted last, so the editor is never driven against files that are gone
  for (const name of ['smoke-probe.mdx', 'smoke-renamed.mdx']) {
    fs.rmSync(path.join(process.cwd(), '.data', 'history', name), {
      recursive: true,
      force: true,
    });
  }
  fs.rmSync(probePath, { force: true });
  fs.rmSync(path.join(CONTENT, 'smoke-probe-copy.mdx'), { force: true });

  /* --- the run left the repository alone ---------------------------------- */

  const contentAfter = snapshotContent();
  const touched = Object.keys(contentBefore).filter(
    (file) => contentBefore[file] !== contentAfter[file],
  );
  check(
    'the run changed no pre-existing page',
    touched.length === 0,
    touched.join(', ') || `${Object.keys(contentBefore).length} files unchanged`,
  );

  // A stray *new* page is just as bad as an edited one, and the hash
  // comparison above cannot see it: a mis-targeted Duplicate leaves a copy
  // behind that nothing deletes. Everything this run creates is removed by
  // the time we get here, so any file that was not there before is a bug.
  const added = Object.keys(contentAfter).filter((file) => !(file in contentBefore));
  check('the run left no stray page behind', added.length === 0, added.join(', ') || 'none');

  /* --- the docs columns stay put ------------------------------------------ */

  // They used to scroll *over* the bar, because the sidebar wrapper sits at
  // z-20 and the bar was at z-10, and they sat 8px too low because
  // `--fd-header-height` still described the default 3.5rem bar.
  await page.goto(`${BASE}/docs/components`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForSelector('#nd-sidebar', { timeout: 20000 });
  await page.waitForTimeout(500);

  // Pinned for as long as the footer is off screen. The footer is full
  // width and sits below the layout, so over its own height it does push the
  // columns up: they are sticky within grid areas that end where the article
  // ends, and nothing outside those areas can extend them. The check asks
  // the page which positions are inside the article rather than guessing.
  const samples = [];
  for (const y of [0, 400, 900, 1600, 2200, 99999]) {
    await page.evaluate((to) => window.scrollTo(0, to), y);
    await page.waitForTimeout(300);
    samples.push(
      await page.evaluate(() => {
        const top = (selector) => {
          const el = document.querySelector(selector);
          return el ? Math.round(el.getBoundingClientRect().top) : null;
        };
        const bar = document.querySelector('#nd-subnav, #nd-nav');
        const footer = document.querySelector('body > footer, #nd-notebook-layout ~ footer');
        return {
          y: Math.round(window.scrollY),
          nav: bar ? Math.round(bar.getBoundingClientRect().bottom) : null,
          sidebar: top('#nd-sidebar'),
          toc: top('#nd-toc'),
          footerVisible: footer
            ? footer.getBoundingClientRect().top < window.innerHeight
            : false,
        };
      }),
    );
  }

  const inArticle = samples.filter((at) => !at.footerVisible);
  check(
    'both docs columns stay under the navbar while the article scrolls',
    inArticle.length >= 3 && inArticle.every((at) => at.sidebar === at.nav && at.toc === at.nav),
    samples
      .map((at) => `${at.y}${at.footerVisible ? '*' : ''}:${at.sidebar}`)
      .join(' '),
  );

  /* --- no console errors ------------------------------------------------- */

  // React's development build warns when a Tiptap node view registers its
  // portal while the editor's content component is rendering. It comes from
  // `@tiptap/react`, not from this app, it fires intermittently, and a
  // production build (where React strips the warning) was checked and is
  // clean. Counted and reported, but it does not fail the run.
  const KNOWN_DEV_WARNING = "a component that hasn't mounted yet";
  const knownWarnings = consoleErrors.filter((text) => text.includes(KNOWN_DEV_WARNING));

  const realErrors = consoleErrors.filter(
    (text) =>
      !text.includes('favicon') &&
      !text.includes('Download the React DevTools') &&
      !text.includes(KNOWN_DEV_WARNING),
  );
  check('no console errors', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));

  if (knownWarnings.length > 0) {
    console.log(
      `
note: ${knownWarnings.length} known dev-only React warning(s) from @tiptap/react`,
    );
  }

  await browser.close();

  console.log(`\n${results.join('\n')}\n`);
  console.log(
    failures === 0
      ? `All ${results.length} checks passed. Screenshots in .smoke/`
      : `${failures} of ${results.length} checks FAILED.`,
  );
  console.log(`Saved MDX:\n${probe}`);

  process.exit(failures === 0 ? 0 : 1);
}

function firstDifference(a, b) {
  const lines = { a: a.split('\n'), b: b.split('\n') };
  for (let i = 0; i < Math.max(lines.a.length, lines.b.length); i++) {
    if (lines.a[i] !== lines.b[i]) {
      return `line ${i + 1}: ${JSON.stringify(lines.a[i])} -> ${JSON.stringify(lines.b[i])}`;
    }
  }
  return 'lengths differ';
}

main().catch(async (error) => {
  // report whatever did run, so a failure halfway through is still diagnosable
  if (results.length > 0) console.log(results.join('\n'));

  // An abort skips the integrity check at the end -- which is exactly when the
  // repository is most likely to be dirty, because the run died part way
  // through editing a page. Say so here, or the damage goes unnoticed and
  // poisons the next run.
  if (contentBefore) {
    const after = snapshotContent();
    const touched = Object.keys(contentBefore).filter((f) => contentBefore[f] !== after[f]);
    const added = Object.keys(after).filter((f) => !(f in contentBefore));
    if (touched.length > 0 || added.length > 0) {
      console.log('THE RUN LEFT content/docs DIRTY:');
      if (touched.length > 0) console.log(`  changed: ${touched.join(', ')}`);
      if (added.length > 0) console.log(`  added:   ${added.join(', ')}`);
      console.log('  restore these before trusting the next run');
    }
  }

  // A screenshot of the moment it died: a modal waiting for an answer looks
  // exactly like a hung wait from the outside.
  if (livePage) {
    await livePage
      .screenshot({ path: path.join(SHOTS, 'abort.png') })
      .then(() => console.log(`screenshot of the failure: ${path.join(SHOTS, 'abort.png')}`))
      .catch(() => {});
  }

  console.error(error);
  process.exit(1);
});
