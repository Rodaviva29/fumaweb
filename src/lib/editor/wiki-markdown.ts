/**
 * Turning somebody else's documentation site into MDX this editor can open.
 *
 * Pure functions, no filesystem and no network: `import.ts` does the fetching
 * and the writing, this decides what the text becomes. Split that way because
 * the conversion is where the judgement calls are, and they are only worth
 * making if they can be tested -- see `import.test.ts`.
 *
 * Two source platforms are handled, because they are the two the wikis this
 * was written for run on:
 *
 * - **GitBook** (wiki.example.com) publishes Markdown with `{% ... %}`
 *   directives for its blocks, and HTML for anything a table needs.
 * - **Mintlify** (wiki.example.org) publishes Markdown with JSX components.
 *
 * Both expose `/llms.txt`, a Markdown index of every page with a `.md` URL
 * beside it. That is what makes the import possible at all, and it is the
 * only thing the two have in common.
 *
 * The guiding rule throughout: **a converted page must render.** MDX is not
 * Markdown -- a stray `{`, an unclosed `<br>`, a `style="..."` attribute or a
 * component that is not registered is not a cosmetic problem, it is a page
 * that throws instead of appearing. Where a construct cannot be carried over
 * faithfully it is degraded to something that works rather than left to break,
 * and `src/components/mdx.tsx` is the list of what "works" means.
 */

import { parseMarkStyle } from '../text-style';

/* -------------------------------------------------------------------------- */
/*  The index                                                                 */
/* -------------------------------------------------------------------------- */

export interface IndexEntry {
  /** Absolute URL of the Markdown source. */
  url: string;
  title: string;
  description: string;
  /** The `##` heading it was listed under, for grouping in the preview. */
  section: string;
}

export interface WikiIndex {
  /** The `#` heading: the wiki's own name. */
  title: string;
  /** The leading blockquote, where there is one. */
  summary: string;
  entries: IndexEntry[];
}

const INDEX_LINK = /^\s*[-*+]\s+\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)\s*(?::\s*(.*))?$/;

/**
 * Read an `llms.txt` index.
 *
 * Deliberately a line scan rather than a Markdown parse. The file is a flat
 * list by specification, every real-world one is written the same way, and a
 * parse would buy nothing except a dependency and the chance of rejecting a
 * file over a detail that does not matter here.
 *
 * Entries are kept in the order they are listed, which is the order the wiki
 * chose to present itself in -- and therefore the order the imported pages
 * are written into `meta.json`.
 */
export function parseWikiIndex(text: string, base: string): WikiIndex {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');

  let title = '';
  let summary = '';
  let section = '';
  const entries: IndexEntry[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      // The first `#` names the wiki; `##` and deeper name the group the
      // following links belong to.
      if (heading[1].length === 1 && !title) title = heading[2].trim();
      else section = heading[2].trim();
      continue;
    }

    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (quote && !summary) {
      summary = quote[1].trim();
      continue;
    }

    const link = INDEX_LINK.exec(line);
    if (!link) continue;

    const url = markdownUrl(link[2], base);
    // Same wiki only. An `llms.txt` is free to link out, and following those
    // would import somebody's "powered by" page as a documentation page.
    if (!url || !sameHost(url, base) || seen.has(url)) continue;
    seen.add(url);

    entries.push({
      url,
      title: link[1].trim(),
      description: (link[3] ?? '').trim(),
      section,
    });
  }

  return { title, summary, entries };
}

function sameHost(a: string, b: string): boolean {
  try {
    return new URL(a).host === new URL(b).host;
  } catch {
    return false;
  }
}

/**
 * The `.md` form of a page URL, absolute.
 *
 * Both platforms serve every page's Markdown beside its HTML at the same path
 * with `.md` on the end, and that is what an `llms.txt` links to. An index
 * that links the HTML page instead still imports, because the `.md` beside it
 * is derivable -- which is worth the few lines, since it is the difference
 * between working on these two wikis and working on docs sites generally.
 */
function markdownUrl(href: string, base: string): string | null {
  let url: URL;
  try {
    url = new URL(href, base);
  } catch {
    return null;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  // the fragment and query say nothing about which file to fetch
  url.hash = '';
  url.search = '';

  const { pathname } = url;
  if (/\.md$/i.test(pathname)) return url.toString();

  // Any other extension is a file rather than a page -- an image, an archive,
  // a JSON export. Rejected by *having* an extension instead of by a list of
  // them, because the list is the part that goes out of date: `logo.png` on a
  // list of its own became `logo.png.md`, a page nobody has.
  if (/\.[a-z0-9]{1,8}$/i.test(pathname)) return null;

  url.pathname = pathname.endsWith('/') ? `${pathname}index.md` : `${pathname}.md`;
  return url.toString();
}

/* -------------------------------------------------------------------------- */
/*  Where a page lands                                                        */
/* -------------------------------------------------------------------------- */

export interface TargetContext {
  /** Locale prefixes the source wiki may use, i.e. the ones this site has. */
  locales: readonly string[];
  /** Which language a page with no locale prefix is written in. */
  sourceLocale: string;
  /** The locale whose pages are saved without a suffix (Fumadocs' default). */
  unsuffixedLocale: string;
  /** Folder under the content root to import into, or '' for the root. */
  dir: string;
}

export interface Target {
  /** Path relative to the content root, e.g. `wiki/discord.pt-br.mdx`. */
  path: string;
  /** Route-shaped slug without the locale or the extension, `wiki/discord`. */
  slug: string;
  locale: string;
}

/**
 * Decide the file a remote page becomes.
 *
 * Two things are going on. The wiki's own locale prefix -- `/en/wiki/x.md` --
 * is a directory in its URLs and has to come back off, because Fumadocs keeps
 * a translation as a *sibling file* (`x.en.mdx` beside `x.mdx`, the `dot`
 * parser configured in `src/lib/source.ts`), not as a parallel tree. And the
 * locale that gets no suffix at all is fixed by that same configuration, so
 * it is passed in rather than assumed here.
 *
 * Which means a wiki whose unprefixed pages are Portuguese and whose `/en/`
 * pages are English -- exactly wiki.example.com -- lands as `x.pt-br.mdx`
 * beside `x.mdx`, the right way round, provided the caller says what the
 * unprefixed pages are written in. It cannot be read off the URLs, which is
 * why it is a setting in the import panel rather than a guess.
 */
export function targetFor(pageUrl: string, context: TargetContext): Target | null {
  let pathname: string;
  try {
    pathname = new URL(pageUrl).pathname;
  } catch {
    return null;
  }

  const segments = pathname
    .replace(/\.md$/i, '')
    .split('/')
    .map((segment) => slugSegment(decodeSegment(segment)))
    .filter(Boolean);

  const locale =
    segments.length > 0 && context.locales.includes(segments[0])
      ? (segments.shift() as string)
      : context.sourceLocale;

  // the wiki's own landing page, which Fumadocs serves from `index`
  if (segments.length === 0) segments.push('index');

  const slug = segments.join('/');
  const suffix = locale === context.unsuffixedLocale ? '.mdx' : `.${locale}.mdx`;
  const dir = context.dir.replace(/^\/+|\/+$/g, '');

  return {
    path: [dir, `${slug}${suffix}`].filter(Boolean).join('/'),
    slug,
    locale,
  };
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * A URL segment as a filename.
 *
 * Accents are folded rather than stripped, so `informações` stays
 * `informacoes` instead of collapsing to `informaes`. Anything left that is
 * not a word character becomes a hyphen, which is also what keeps a path
 * traversal (`..`) or a Windows-illegal character from reaching the
 * filesystem at all -- `resolveContentPath` would catch it, but a name that
 * cannot be written is better not proposed in the preview.
 */
function slugSegment(segment: string): string {
  return segment
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/* -------------------------------------------------------------------------- */
/*  Markdown to MDX                                                           */
/* -------------------------------------------------------------------------- */

export interface ConvertContext {
  /** Origin of the source wiki, for resolving its relative links. */
  origin: string;
  /** Locale prefixes to strip when a link is rewritten to a local route. */
  locales: readonly string[];
  /** Route the local docs live at, i.e. `/docs`. */
  docsBase: string;
  /** Folder the import is writing into, prefixed onto local links. */
  dir: string;
}

export interface Converted {
  /** The `#` heading, which becomes the frontmatter title. */
  title: string;
  /** The body, with the `#` heading removed: the page renders it from the title. */
  body: string;
}

/**
 * Convert one page.
 *
 * The order of the passes is the whole design, so it is written out here
 * rather than left to be inferred:
 *
 *  1. Code is lifted out first and put back last. Everything after this point
 *     rewrites syntax, and none of it may touch a code sample -- a fenced
 *     block full of `{% raw %}` is documentation *about* GitBook, not GitBook
 *     markup to convert.
 *  2. Platform furniture goes: the index preamble each site injects at the
 *     top of its `.md`, and the "powered by" line at the bottom.
 *  3. Directives and components become the ones this site registers.
 *  4. Tags are made valid JSX -- void elements closed, `style` dropped,
 *     `class` renamed, unknown components unwrapped.
 *  5. Only then is the remaining *text* escaped, with the tags produced by
 *     the passes above lifted out of the way exactly as the code was. Escape
 *     earlier and `items={["A"]}` becomes `items=&#123;...`; escape later and
 *     a bare `{` in prose is a build error.
 *  6. Links and images are rewritten, which is safe at any point after the
 *     code is out and is done last so it sees the final text.
 */
export function convertPage(markdown: string, context: ConvertContext): Converted {
  const code = new Vault('CODE');
  const tags = new Vault('TAG');

  let text = markdown.replace(/^﻿/, '').replace(/\r\n?/g, '\n');

  text = code.hide(text, /^(\s*)(```+|~~~+)[^\n]*\n[\s\S]*?^\s*\2[^\n]*$/gm);
  text = code.hide(text, /(`+)(?:(?!\1)[\s\S])+?\1/g);

  text = stripPlatformFurniture(text);

  const { title, body } = takeTitle(text);
  text = body;

  text = convertAutolinks(text);
  text = convertGitbookDirectives(text);
  text = convertComponents(text);
  text = normaliseTags(text);

  text = tags.hide(text, /<\/?[A-Za-z][\w.:-]*(?:\s[^<>]*?)?\/?>/g);
  text = escapeProse(text);
  text = tags.reveal(text);

  text = rewriteLinks(text, context);

  text = code.reveal(text);

  return { title, body: tidy(text) };
}

/**
 * `<https://example.com>` written out as an ordinary link.
 *
 * Markdown reads a URL in angle brackets as a link to itself. MDX does not:
 * a `<` followed by a letter opens a JSX tag, so it reads `https:` as a
 * namespace, meets the `/` and gives up -- "Unexpected character `/` before
 * local name" -- and the whole page fails to render over one address. The
 * same goes for `<someone@example.com>`.
 *
 * Exported because the pages already imported before this existed have to be
 * repaired by the same rule.
 */
export function convertAutolinks(text: string): string {
  return text
    .replace(
      /<((?:https?|ftp):\/\/[^\s<>]+|(?:mailto|tel):[^\s<>]+)>/gi,
      (_match, url: string) => `[${url.replace(/^(?:mailto|tel):/i, '')}](${url})`,
    )
    .replace(
      /<([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)>/g,
      (_match, address: string) => `[${address}](mailto:${address})`,
    );
}

/**
 * A place to park spans of text while the rest is rewritten.
 *
 * The placeholder is built from a private-use character, so it cannot occur
 * in a documentation page and cannot be produced by any pass below -- a
 * placeholder made of ASCII would eventually be matched by one of the
 * regexes that is supposed to leave it alone.
 */
class Vault {
  private readonly items: string[] = [];

  constructor(private readonly kind: string) {}

  hide(text: string, pattern: RegExp): string {
    return text.replace(pattern, (match) => {
      this.items.push(match);
      return `${this.kind}${this.items.length - 1}`;
    });
  }

  reveal(text: string): string {
    return text.replace(
      new RegExp(`${this.kind}(\\d+)`, 'g'),
      (_match, index: string) => this.items[Number(index)] ?? '',
    );
  }
}

/**
 * The lines neither wiki wrote.
 *
 * Both platforms wrap every `.md` they serve: a blockquote at the top
 * pointing at their own index, and a line at the bottom crediting the
 * platform. Imported verbatim, every page on this site opens by telling the
 * reader to go and fetch somebody else's `llms.txt` and closes by naming
 * somebody else's product.
 *
 * The two wikis write both of them differently, which is the whole reason
 * this is matched loosely rather than by one pattern:
 *
 *     > ## Documentation Index
 *     > Fetch the complete documentation index at: https://host/llms.txt
 *
 *     > For the complete documentation index, see [llms.txt](https://host/llms.txt).
 *
 * The first is a bare URL and the second a Markdown link, so keying on
 * `](...)` found one and missed the other.
 */
function stripPlatformFurniture(text: string): string {
  return stripPlatformFooter(stripIndexPreamble(text));
}

/** The index notice, however the platform phrased it. */
function stripIndexPreamble(text: string): string {
  return text.replace(/^(?:[ \t]*>[^\n]*\n)+/, (block) =>
    isIndexNotice(block) ? '' : block,
  );
}

/**
 * Is this leading blockquote the platform's, rather than the author's?
 *
 * Named files first, because that is the specific part: a page whose opening
 * quote mentions `llms.txt` or the sitemap is not one somebody wrote by hand.
 * The heading is the fallback for a phrasing that names neither.
 *
 * Deliberately not "any leading blockquote": both wikis also open real pages
 * with a real quote, and eating those would lose content rather than
 * furniture.
 */
function isIndexNotice(block: string): boolean {
  return (
    /\b(?:llms(?:-full)?\.txt|sitemap\.(?:md|xml))\b/i.test(block) ||
    /^[ \t]*>[ \t]*#{1,6}[ \t]*(?:Documentation Index|Índice da documentação)[ \t]*$/im.test(block)
  );
}

/**
 * The platform credit at the foot of the page.
 *
 * A line is removed only when it names the platform *and* reads as a credit,
 * so a page that genuinely discusses GitBook keeps its sentence. Both halves
 * are required because neither alone is enough: "Mintlify" appears in prose,
 * and "hosted on" appears in a page about hosting.
 *
 * Done by walking back from the end rather than with one regex, because the
 * credit sits after a blank line or two and sometimes under a rule, and the
 * single-regex version had to guess the order the words came in -- which is
 * how `This documentation is built and hosted on [Mintlify](...)` survived a
 * pattern that expected the credit to *begin* with "Built with".
 */
function stripPlatformFooter(text: string): string {
  const lines = text.split('\n');

  let end = lines.length;
  while (end > 0 && lines[end - 1].trim() === '') end--;
  if (end === 0 || !isPlatformCredit(lines[end - 1])) return text;

  end--;

  // the blank lines above it, and the rule drawn to separate it from the page
  while (end > 0 && (lines[end - 1].trim() === '' || /^[ \t]*-{3,}[ \t]*$/.test(lines[end - 1]))) {
    end--;
  }

  return `${lines.slice(0, end).join('\n')}\n`;
}

function isPlatformCredit(line: string): boolean {
  if (!/\b(?:Mintlify|GitBook)\b/i.test(line)) return false;

  return /documentation platform|powered by|hosted (?:on|by)|built (?:with|and hosted)|generated (?:by|with)/i.test(
    line,
  );
}

/** The `#` heading, lifted into the frontmatter where this site keeps titles. */
function takeTitle(text: string): Converted {
  const heading = /^[ \t]*#[ \t]+(.+?)[ \t]*#*[ \t]*$/m.exec(text);
  if (!heading) return { title: '', body: text };

  return {
    // bold or a `<mark>` around the title is decoration on the heading, not
    // part of the name of the page
    title: plainText(heading[1]),
    body: text.slice(0, heading.index) + text.slice(heading.index + heading[0].length),
  };
}

function plainText(value: string): string {
  return value
    .replace(/<[^>]*>/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '')
    .trim();
}

/* --- GitBook ------------------------------------------------------------- */

/** GitBook callout styles, in the vocabulary Fumadocs' `Callout` speaks. */
const HINT_TYPES: Record<string, string> = {
  info: 'info',
  success: 'success',
  tip: 'info',
  note: 'info',
  warning: 'warn',
  danger: 'error',
};

function convertGitbookDirectives(text: string): string {
  let out = text;

  out = out.replace(
    /\{%\s*hint\s+style=["']?(\w+)["']?\s*%\}([\s\S]*?)\{%\s*endhint\s*%\}/g,
    (_match, style: string, body: string) =>
      `\n<Callout type="${HINT_TYPES[style.toLowerCase()] ?? 'info'}">\n${body.trim()}\n</Callout>\n`,
  );

  // Tabs carry their labels twice in Fumadocs: once as `items` on the group,
  // once as `value` on each panel. GitBook states them once, on each tab, so
  // the group has to be rewritten from the inside out.
  out = out.replace(
    /\{%\s*tabs\s*%\}([\s\S]*?)\{%\s*endtabs\s*%\}/g,
    (_match, inner: string) => {
      const labels: string[] = [];

      const panels = inner.replace(
        /\{%\s*tab\s+title=["']([^"']*)["']\s*%\}([\s\S]*?)\{%\s*endtab\s*%\}/g,
        (_tab, label: string, body: string) => {
          const value = label.trim() || `Tab ${labels.length + 1}`;
          labels.push(value);
          return `\n<Tab value=${JSON.stringify(value)}>\n${body.trim()}\n</Tab>\n`;
        },
      );

      if (labels.length === 0) return inner;
      return `\n<Tabs items={${JSON.stringify(labels)}}>\n${panels.trim()}\n</Tabs>\n`;
    },
  );

  // A cross-reference is a link to another page, and that is all this site
  // has for it.
  //
  // The link inside the directive wins over its `url` attribute. GitBook
  // writes the attribute as an internal page id -- `/pages/-Mca1yJWcImkUxZRu1ZE`
  // -- while the body carries the readable link the author actually chose:
  //
  //     {% content-ref url="/pages/-Mca1yJWcImkUxZRu1ZE" %}
  //     [Essencial](/wiki/discord/essencial.md)
  //     {% endcontent-ref %}
  //
  // Preferring the attribute produced a link whose text was an id and whose
  // target no route answers; the body is both the right words and the right
  // page, and `rewriteLinks` turns it into a local route further down.
  out = out.replace(
    /\{%\s*content-ref\s+url=["']([^"']*)["']\s*%\}([\s\S]*?)\{%\s*endcontent-ref\s*%\}/g,
    (_match, url: string, body: string) => {
      const link = /\[[^\]]*\]\([^)\s]+\)/.exec(body);
      return `\n${link ? link[0] : `[${url}](${url})`}\n`;
    },
  );

  out = out.replace(
    /\{%\s*embed\s+url=["']([^"']*)["']\s*%\}(?:[\s\S]*?\{%\s*endembed\s*%\})?/g,
    (_match, url: string) => `\n[${url}](${url})\n`,
  );

  // Everything else -- `{% code %}`, `{% file %}`, `{% stepper %}` and
  // whatever GitBook adds next -- loses its wrapper and keeps its contents.
  // A directive left in place would not be a bad-looking block, it would be
  // a JSX expression this site cannot evaluate, so there is no version of
  // "leave it alone" that renders.
  out = out.replace(/\{%[\s\S]*?%\}/g, '');

  return out;
}

/* --- Mintlify, and JSX generally ----------------------------------------- */

/** Mintlify's callout components, and what each becomes here. */
const CALLOUT_TAGS: Record<string, string> = {
  Note: 'info',
  Info: 'info',
  Tip: 'info',
  Check: 'success',
  Success: 'success',
  Warning: 'warn',
  Caution: 'warn',
  Danger: 'error',
  Error: 'error',
};

/** Renamed to this site's component of the same meaning. */
const RENAMED_TAGS: Record<string, string> = {
  CardGroup: 'Cards',
  AccordionGroup: 'Accordions',
  Columns: 'Cards',
};

/**
 * Components whose wrapper is dropped and whose children are kept.
 *
 * Anything not named anywhere in this file is treated the same way, by
 * `unwrapUnknown` below. The reason is `src/components/mdx.tsx`: a component
 * that is not in that list does not render as a plain box, it throws, and the
 * page is gone. Losing a `<Frame>`'s border is a cosmetic regression; losing
 * the page is not.
 */
const UNWRAPPED_TAGS = new Set([
  'Frame',
  'Column',
  'Tooltip',
  'Expandable',
  'ResponseField',
  'ParamField',
  'Snippet',
  'Update',
  'Icon',
  'Latex',
]);

/** Components this site registers, which pass through untouched. */
const KNOWN_TAGS = new Set([
  'Callout',
  'Cards',
  'Card',
  'Tabs',
  'Tab',
  'Steps',
  'Step',
  'Accordions',
  'Accordion',
  'Files',
  'Folder',
  'File',
  'TypeTable',
]);

function convertComponents(text: string): string {
  let out = text;

  // callouts: <Note>…</Note> and the rest, including the self-closing form
  for (const [tag, type] of Object.entries(CALLOUT_TAGS)) {
    out = out.replace(
      new RegExp(`<${tag}(\\s[^<>]*?)?>([\\s\\S]*?)</${tag}>`, 'g'),
      (_match, attrs: string | undefined, body: string) => {
        const title = attributeOf(attrs ?? '', 'title');
        const titleAttr = title ? ` title=${JSON.stringify(title)}` : '';
        return `\n<Callout type="${type}"${titleAttr}>\n${body.trim()}\n</Callout>\n`;
      },
    );
    out = out.replace(new RegExp(`<${tag}(\\s[^<>]*?)?/>`, 'g'), '');
  }

  // Mintlify labels a tab `title`; Fumadocs reads `value`, and wants the
  // labels listed on the group as well.
  out = out.replace(/<Tabs(\s[^<>]*?)?>([\s\S]*?)<\/Tabs>/g, (_match, _attrs, inner: string) => {
    const labels: string[] = [];

    const panels = inner.replace(
      /<Tab(\s[^<>]*?)?>/g,
      (tag: string, attrs: string | undefined) => {
        const label = attributeOf(attrs ?? '', 'title') || attributeOf(attrs ?? '', 'value');
        if (!label) return tag;
        labels.push(label);
        return `<Tab value=${JSON.stringify(label)}>`;
      },
    );

    if (labels.length === 0) return `\n<Tabs>\n${inner.trim()}\n</Tabs>\n`;
    return `\n<Tabs items={${JSON.stringify(labels)}}>\n${panels.trim()}\n</Tabs>\n`;
  });

  // A Fumadocs `Step` has no title of its own, so the label becomes the first
  // line inside it rather than being dropped.
  //
  // The whole element is rewritten, not just the opening tag: MDX wants the
  // closing tag of a block element on a line of its own, and rewriting only
  // the opening tag left `Run it.</Step>` at the end of a paragraph, which
  // fails with "expected the closing tag after the end of paragraph".
  out = out.replace(
    /<Step(\s[^<>]*?)?>([\s\S]*?)<\/Step>/g,
    (_match, attrs: string | undefined, body: string) => {
      const title = attributeOf(attrs ?? '', 'title');
      const inner = title ? `**${title}**\n\n${body.trim()}` : body.trim();
      return `\n<Step>\n${inner}\n</Step>\n`;
    },
  );

  for (const [from, to] of Object.entries(RENAMED_TAGS)) {
    out = out.replace(new RegExp(`<(/?)${from}(\\s[^<>]*?)?(/?)>`, 'g'), `<$1${to}$2$3>`);
  }

  for (const tag of UNWRAPPED_TAGS) {
    out = out.replace(new RegExp(`</?${tag}(\\s[^<>]*?)?/?>`, 'g'), '');
  }

  return unwrapUnknown(out);
}

/**
 * Drop the tags of components this site does not have.
 *
 * Capitalised tags only: a lowercase one is HTML and renders on its own.
 * `normaliseTags` deals with those.
 */
function unwrapUnknown(text: string): string {
  return text.replace(
    /<\/?([A-Z][\w.]*)(\s[^<>]*?)?\/?>/g,
    (match, tag: string) => (KNOWN_TAGS.has(tag) ? match : ''),
  );
}

function attributeOf(attrs: string, name: string): string {
  const quoted = new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`).exec(attrs);
  if (quoted) return quoted[1].trim();

  // `title={"x"}` -- an expression, but a trivially readable one
  const braced = new RegExp(`\\b${name}\\s*=\\s*\\{\\s*["']([^"']*)["']\\s*\\}`).exec(attrs);
  return braced ? braced[1].trim() : '';
}

/* --- HTML hygiene -------------------------------------------------------- */

const VOID_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'track',
  'wbr',
]);

/**
 * Make the HTML in the page valid JSX.
 *
 * Each of these is a page that does not render, not a page that looks wrong:
 *
 * - `style="color: red"` -- React is handed a string where it requires an
 *   object and throws on the spot. The declaration is dropped; GitBook uses
 *   it for `<mark>` highlighting inside headings, which the heading does not
 *   need in order to be a heading.
 * - `class=` -- silently does nothing in JSX, so it becomes `className`.
 * - `<br>` -- an unclosed void element is a parse error, and the whole
 *   document fails, not the one tag.
 */
function normaliseTags(text: string): string {
  // MDX has no HTML comments -- `{/* */}` is its own form -- so one left in
  // place fails the file, and it carries nothing a reader sees.
  let out = text.replace(/<!--[\s\S]*?-->/g, '');

  out = out.replace(
    /<([a-z][\w-]*)((?:\s[^<>]*?)?)(\/?)>/g,
    (_match, tag: string, attrs: string, slash: string) => {
      // GitBook colours text and highlights with `<mark style="color: red">`:
      // the colours are kept, in a style with nothing else in it, which the
      // site turns into its `Mark` component at compile time
      const markStyle =
        tag === 'mark' ? /\sstyle\s*=\s*(["'])([\s\S]*?)\1/.exec(attrs)?.[2] : undefined;
      const colours = markStyle ? parseMarkStyle(markStyle) : null;
      const kept = [
        colours?.color ? `color: ${colours.color}` : '',
        colours?.background ? `background-color: ${colours.background}` : '',
      ]
        .filter(Boolean)
        .join('; ');

      const next = attrs
        .replace(/\sstyle\s*=\s*(["'])[\s\S]*?\1/g, kept ? ` style="${kept}"` : '')
        .replace(/\sstyle\s*=\s*\{[^{}]*\}/g, '')
        .replace(/\sclass(?=\s*=)/g, ' className')
        // a string here is an error React raises rather than a handler it
        // runs, and there is nothing for one to do on a documentation page
        .replace(/\son[a-z]+\s*=\s*(["'])[\s\S]*?\1/g, '');

      // Valueless attributes (`<td nowrap>`) are left alone: JSX already
      // reads one as `true`, and the obvious regex for rewriting them -- a
      // word between spaces -- also matches a word inside a quoted value,
      // which turned `title="a b"` into `title="a b={true}"`.
      if (VOID_ELEMENTS.has(tag)) return `<${tag}${next.trimEnd()} />`;
      return `<${tag}${next}${slash ? ' /' : ''}>`;
    },
  );

  return out;
}

/* --- Escaping ------------------------------------------------------------ */

/**
 * Make the prose safe to parse as MDX.
 *
 * By this point the code and every tag are out of the text, so what is left
 * is words -- and in words, `{` opens a JavaScript expression and `<` opens
 * an element. Both are ordinary punctuation in the Markdown these wikis
 * publish (`{player}` in a command template, `a < b` in a comparison), and
 * both stop the build.
 *
 * `<` is only escaped where it cannot be a tag, so a stray `>` is left alone:
 * on its own it means nothing to MDX, and escaping it would mangle a
 * blockquote.
 */
function escapeProse(text: string): string {
  return text
    .replace(/\{/g, '&#123;')
    .replace(/\}/g, '&#125;')
    // Every tag that is one has been lifted out by now, so whatever `<` is
    // left -- before a digit, a space, or a word that never became a tag --
    // is text, and MDX would fail on it. A comment is the exception: it is
    // not text either, and is dealt with as a comment.
    .replace(/<(?!!--)/g, '&lt;');
}

/* --- Links --------------------------------------------------------------- */

/**
 * Point the page's links at this site.
 *
 * A link to another imported page has to become a local route or the import
 * produces a wiki whose every link leaves for the original. The rewrite is
 * the inverse of `targetFor`: drop the `.md`, drop a locale prefix, and
 * prefix the docs route and the folder the import went into.
 *
 * Anything off-site, and anything that is not a page -- an image, a PDF, a
 * download -- keeps its absolute URL. Those files are not being copied, so a
 * local path would simply be a broken one.
 */
function rewriteLinks(text: string, context: ConvertContext): string {
  const base = `${context.docsBase.replace(/\/+$/, '')}${
    context.dir ? `/${context.dir.replace(/^\/+|\/+$/g, '')}` : ''
  }`;

  return text.replace(
    /(!?)\[([^\]]*)\]\(\s*([^)\s]+)((?:\s+"[^"]*")?)\s*\)/g,
    (match, bang: string, label: string, href: string, titlePart: string) => {
      // an image is a file on the other server and stays there, made
      // absolute so it still loads from a page served here
      if (bang) {
        return `![${label}](${absolute(href, context.origin) ?? href}${titlePart})`;
      }

      const local = localRoute(href, context, base);
      return local ? `[${label}](${local}${titlePart})` : match;
    },
  );
}

function absolute(href: string, origin: string): string | null {
  if (/^[a-z][\w+.-]*:/i.test(href) || href.startsWith('//')) return href;
  if (href.startsWith('#')) return null;

  try {
    return new URL(href, origin).toString();
  } catch {
    return null;
  }
}

/** The local route for a link to a page of the same wiki, or null. */
function localRoute(href: string, context: ConvertContext, base: string): string | null {
  if (href.startsWith('#') || /^(?:mailto|tel):/i.test(href)) return null;

  let url: URL;
  try {
    url = new URL(href, context.origin);
  } catch {
    return null;
  }

  if (url.host !== new URL(context.origin).host) return null;
  if (!/\.md$/i.test(url.pathname) && /\.[a-z0-9]{2,5}$/i.test(url.pathname)) return null;

  const segments = url.pathname
    .replace(/\.md$/i, '')
    .split('/')
    .map((segment) => slugSegment(decodeSegment(segment)))
    .filter(Boolean);

  // the locale prefix is a directory in the wiki's URLs and a filename
  // suffix here, so it is not part of the route either way
  if (segments.length > 0 && context.locales.includes(segments[0])) segments.shift();
  if (segments.at(-1) === 'index') segments.pop();

  return [base, ...segments].join('/').replace(/\/{2,}/g, '/') + url.hash;
}

/* -------------------------------------------------------------------------- */
/*  Output                                                                    */
/* -------------------------------------------------------------------------- */

/** Collapse the blank lines the passes above leave behind. */
function tidy(text: string): string {
  return `${text.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

/**
 * The finished file.
 *
 * Written with the same YAML library the editor saves with, so an imported
 * page is already in the editor's own style and does not rewrite itself the
 * first time somebody opens and saves it -- the formatting drift the
 * round-trip tests exist to prevent.
 */
export function composePage(input: {
  title: string;
  description: string;
  body: string;
  stringifyYaml: (value: unknown) => string;
}): string {
  const frontmatter: Record<string, string> = { title: input.title };
  if (input.description) frontmatter.description = input.description;

  return `---\n${input.stringifyYaml(frontmatter).trimEnd()}\n---\n\n${input.body}`;
}
