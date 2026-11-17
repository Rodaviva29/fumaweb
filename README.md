# Fumadocs Editor

A visual, block-based editor for [Fumadocs](https://fumadocs.dev), in the spirit
of GitBook and Mintlify. It is a normal Fumadocs site plus a `/editor` route
that reads and writes the MDX files in `content/docs`, behind Discord sign-in.

```bash
pnpm install
pnpm dev
# docs:   http://localhost:3000/docs
# editor: http://localhost:3000/editor
```

Needs Node 22.5+: sessions are stored with the built-in `node:sqlite`, so there
is no native module and no database server to run. That module is flagged
experimental until Node 24, and `.npmrc` silences just that warning.

## Docker

```bash
docker compose up -d        # http://localhost:3000
```

That builds and serves a production build. The editor is **off** in it unless
Discord is configured — see [Authentication](#authentication-discord-guild-and-roles)
— so by default this is a public, read-only site.

Four paths are mounted from the host, because the app writes to all of them and
they must outlive the container:

| Path                  | Holds                                        |
| --------------------- | -------------------------------------------- |
| `content/`            | the pages                                    |
| `config/`             | site settings, written by **Settings**       |
| `public/docs-assets/` | uploaded images                              |
| `.data/`              | sessions, the generated secret, page history |

All four are directories, never single files. Docker creates a missing host
path as a directory, so bind-mounting `docs.config.json` itself fails to start
with *"not a directory"* the moment the file is absent -- which is every first
deploy on a platform that pre-creates volume paths. The settings file lives
inside `config/` instead, named by `FUMAWEB_CONFIG_FILE`.

An empty mount is seeded from the copy baked into the image on first start, so
a fresh volume serves the pages and settings that shipped rather than an empty
site. After that the volume is the source of truth and is never written over.
See `docker-entrypoint.sh`.

Put Discord credentials and `BETTER_AUTH_URL` in a `.env` beside
`compose.yaml`; it is picked up if present and ignored if not.

`compose.yaml` only exposes port 3000 to the compose network; it publishes
nothing on the host. Locally, `compose.override.yaml` -- merged in by a bare
`docker compose up` -- publishes it, and `FUMAWEB_PORT` changes which host port.
On Coolify, which deploys with `-f compose.yaml` and so skips the override,
set the domain on the service and its proxy routes to port 3000; a published
port there fails the deploy with *"port is already allocated"*.

### Publishing an edit

Nothing to do: the content is read from `content/docs` when a page is
requested, so a page saved in the editor is on the site at the next request.
No rebuild, no restart, no redeploy.

What this costs is that the content is executed rather than bundled.
Everything under `content/docs` runs as JavaScript in the server process, so
write access to that directory — which is what the editor grants — is
equivalent to write access to the server. Give editor access to the same
people you would give deploy access.

## Editing

- **Block editing.** Headings, lists, task lists, quotes, tables, images, code
  fences with a filename, and the Fumadocs components below — each rendered as
  an editable block rather than as MDX source.
- **Slash menu.** Press `/` on an empty line to insert any block.
- **Command palette.** `Ctrl`/`Cmd` + `K` to jump between pages or run an
  action.
- **Fumadocs components.** `Callout`, `Cards`/`Card`, `Tabs`/`Tab`,
  `Steps`/`Step`, `Accordions`/`Accordion`, `Files`/`Folder`/`File` and
  `TypeTable`, all editable in place — a callout's type is a click, a type
  table's rows are a grid of fields.
- **Autosave**, 1.5s after you stop typing. Toggle it in the status bar;
  `Ctrl`/`Cmd` + `S` always saves now.
- **Page tree.** Create, duplicate, rename, delete and drag to reorder.
  Reordering writes the Fumadocs `meta.json` `pages` array; dragging onto a
  folder moves the file.
- **MDX panel.** The exact output a save would write, live, next to the canvas.
- **Images.** Upload from the toolbar; written to `public/docs-assets/`.
- Word count and reading time in the status bar.

## Authentication: Discord guild and roles

Access is decided by **membership in one Discord server and the roles held
there**. Sessions are handled by [Better Auth](https://better-auth.com).

### Setup

1. Create an application in the
   [Discord Developer Portal](https://discord.com/developers/applications).
2. Under **OAuth2**, add the redirect URL
   `http://localhost:3000/api/auth/callback/discord` (and your production
   origin, if you deploy the editor).
3. Enable **Developer Mode** in Discord (Settings → Advanced), then right-click
   your server → **Copy Server ID**, and each role → **Copy Role ID**.
4. Copy `.env.example` to `.env` and fill it in:

```bash
DISCORD_CLIENT_ID=...
DISCORD_CLIENT_SECRET=...
DISCORD_GUILD_ID=...                 # which server to check
DISCORD_EDITOR_ROLE_IDS=id1,id2      # any one of these grants access
```

Nothing else is needed: the session database and its secret are created on
first run, in `.data/` (gitignored).

### How the check works

On every editor request the server reads the signed-in user's Discord account,
asks Discord for their membership in `DISCORD_GUILD_ID`, and compares their
roles to `DISCORD_EDITOR_ROLE_IDS`. It uses the `guilds.members.read` scope,
which only exposes membership in a guild you name — it cannot list the user's
other servers.

The rule **fails closed**: not a member, no matching role, no stored token, or
Discord unreachable all deny access. Lookups are cached per user for
`DISCORD_ROLE_CACHE_SECONDS` (default 60), so a role change takes effect within
a minute without a Discord call on every keystroke.

| `DISCORD_GUILD_ID` | `DISCORD_EDITOR_ROLE_IDS` | Who may edit                   |
| ------------------ | ------------------------- | ------------------------------ |
| unset              | —                         | any Discord account            |
| set                | unset                     | any member of that server      |
| set                | set                       | members holding one of them    |

Readers can sign in with Discord too, without being editors: that is how
[restricted pages](#restricted-pages-and-folders) know which roles they hold.

With **no Discord app configured**, the editor is open on localhost (with a
warning banner across the top) and disabled in production. `FUMAWEB_EDITOR=enabled`
forces it open in production — only reasonable behind another layer of
authentication.

The `/editor` page and every `/api/editor/*` route call the same
`getEditorAccess()`, so the UI and the API can never disagree about who is
allowed in.

## Restricted pages and folders

With Discord sign-in and `DISCORD_GUILD_ID` set, a page or a folder can be
limited to the readers holding certain roles in that server.

1. **Settings → Access**: list the roles to choose from, each a name and its
   Discord Role ID.
2. In the page tree, point at a page or a folder and click the **lock**, then
   tick the roles that may read it. Holding any one of them is enough; with
   none ticked it is open to everyone. A page's main-language file also has
   the field under **Frontmatter**.

What is written is `roles` in the page's frontmatter, or in the folder's
`meta.json`, so a restriction moves and is renamed with what it restricts:

```yaml
---
title: Staff handbook
roles:
  - "112233445566778899"
---
```

- A folder restricts everything inside it. A restricted page in a restricted
  folder needs a role from each.
- A translation follows its main-language page, and `meta.en.json` cannot
  change a folder's roles: a restriction is set once, for every language.
- Anyone who may use the editor sees everything.
- Quote the ids when writing them by hand. An unquoted one is read by YAML as
  a number and loses its last digits; the page then stays closed to everyone
  rather than opening.

For a reader without the role the page is not there: it is left out of the
sidebar, the home page, search, `llms.txt`, the `.md` addresses and the Open
Graph card. Opened by its address it shows a notice with a Discord sign-in
button instead of a 404 -- which does give away that a page exists at that
address, and nothing else about it. The navbar gets a sign-in button once
anything is restricted.

It fails closed. Without a Discord app and guild configured nobody can be
shown to hold a role, so restricted pages are visible to editors only (and to
everyone on an unprotected localhost editor, which already lets anyone edit
them). A `roles` value that cannot be read restricts to nobody.

Two things it does not cover: **uploaded images** are served to anyone who has
their address, and in **GitHub publishing mode** the page files -- restricted
or not -- are committed to the repository like the rest.

## Publishing

### Site settings

`docs.config.json` holds everything the published site shows, and the editor's
**Settings** panel writes it:

```json
{
  "site": { "name": "My Docs", "description": "…", "url": "https://docs.example.com" },
  "theme": { "accentColor": "" },
  "navigation": { "githubUrl": "", "links": [{ "text": "Blog", "url": "/blog" }] },
  "publishing": {
    "includeDrafts": false,
    "repository": { "owner": "", "name": "", "branch": "main" }
  }
}
```

It drives the navbar title and links, page metadata and Open Graph URLs, the
accent colour, and the "Edit on GitHub" link on each page. Unknown keys are
dropped and malformed values fall back to defaults, so a bad edit cannot break
the build.

### Drafts

A page with `draft: true` in its frontmatter stays fully editable but is
**removed from the source**, so it disappears from the site, the page tree,
search, the sitemap and `llms.txt` together — no route is left that could leak
it. The editor shows it with a Draft badge, and the header's Publish /
Unpublish button toggles the flag.

Set `publishing.includeDrafts` to preview drafts on the site; restart the dev
server after changing it.

## The home page

`/` is a wiki-style hub rather than a landing page: a hero with the site's own
search, a card grid per section, what changed most recently, and a closing
call to action. `/docs/*` stays the reader, with the navbar across the top and
the sidebar beneath it.

Nothing on it is a hand-kept list. `src/lib/wiki.ts` derives it from the same
page tree the sidebar uses:

- each top-level folder under `content/docs` becomes a **section**, its pages
  become **cards**, and the card's "N articles" is a live count;
- loose pages at the root collect into a leading section, so a flat
  `content/docs` still produces a usable hub;
- **Recently updated** is ordered by file mtime. The editor writes these
  files, so the filesystem already knows when a page last changed and there is
  no frontmatter field to keep current. A fresh `git clone` stamps every file
  with the checkout time, so the list is only meaningful after the first edit.

The navbar links and the footer columns come from the same function, so adding
a folder updates the home page, the navbar and the footer together.

### Page metadata

Every doc page shows its reading time and when it was last updated, beside the
copy/view actions under the title. Reading time is counted from the processed
markdown rather than the MDX source -- the source would bill the reader for
imports and component attributes -- at 220 words a minute, from the same
helper the editor's status bar uses, so the two can never disagree. The date
is the file's mtime, with the caveat above.

### Settings tabs

The Settings panel is grouped into **Site**, **Navbar**, **Footer**, **Pages**,
**Maintenance** and **Publishing**. The navbar and footer each have enough
knobs that mixing them with the site name made both hard to find.

- **Navbar** -- section links, search, theme toggle, the editor pencil, the
  GitHub button and any custom links.
- **Footer** -- whether it appears at all, the tagline, the copyright line,
  which columns to build from `content/docs`, and a custom column of your own.
- **Pages** -- the **Copy Markdown** and **Open with** buttons under a page
  title. Reading time and the last-updated date stay either way.

The panel keeps a fixed height, so moving between tabs does not resize it and
the tab rail and Save button stay where you left them.

Its checkboxes and the toolbar's block dropdown are drawn by the app
(`src/editor/components/Checkbox.tsx`, `Select.tsx`) rather than by the
platform -- a native `<select>` paints its open list itself, so it arrived in
the system font next to fields that looked nothing like it. Both keep a real
focusable control underneath, so the keyboard behaviour is still the
browser's. The dropdown also leaves the editor's selection alone, which is
what the command it runs applies to.

The toolbar reads its state through Tiptap's `useEditorState`, not from the
shell's render: the shell re-renders on `dirty`, which flips true on the first
edit and never changes again, so every active state used to freeze after one
keystroke.

### Maintenance mode

Turning it on replaces the site with a notice and marks the pages `noindex`.
Two things make it safe to use:

- A **verified editor** (signed in through Discord) still sees the real pages,
  with a reminder bar. Without a Discord app configured the editor is open to
  anyone on localhost, which would mean nobody could ever see the notice -- so
  that case is deliberately *not* treated as "may edit".
- `/editor` is never gated, so the switch can always be turned back off.

The page bails out as well as the layout, so the content is not merely hidden:
it is never rendered, and does not appear in the page source.

The setting is read when a page renders, so it takes effect at once in
development and in production alike.

### The accent colour

`theme.accentColor` in `docs.config.json` sets `--color-fd-primary`, and the
text drawn *on* that fill is paired with it automatically: a light accent such
as amber would otherwise keep the preset's near-white foreground and leave
button labels at about 2:1 contrast, which is unreadable.

The same token is also used for link text, and that cannot be paired the same
way. A light accent reads well on the dark theme (amber is about 9:1 there)
but sits near 2:1 as text on the light one. If that matters for your site, set
a darker shade of the same hue -- amber `#b45309` reaches about 5:1 on white.

Surfaces are set in `src/app/global.css`: the Fumadocs `neutral` preset puts
cards *darker* than the page, which makes a bordered card sink instead of
lift, so the palette is reset to a white page with white cards and a hairline
rule. The accent colour is deliberately not set there -- it comes from
`docs.config.json`, so the editor's Settings panel stays in charge of it.

## Dialogs

Renaming, creating a page, linking and confirming a delete go through the
editor's own dialogs (`src/editor/components/dialogs.tsx`), not
`window.prompt`/`confirm`/`alert`. The native ones are not available in every
browser the editor runs in -- `prompt()` throws outright in some -- and they
block the event loop, cannot be styled and cannot be tested.

They are promise-based, so a caller still reads top to bottom:

```ts
const name = await askText({ title: 'Rename', initial: current });
if (name === null) return;
```

The queue lives outside React, so the editor store can ask a question too:
leaving a page with unsaved changes opens a real Discard dialog rather than a
browser confirm.

A name field holds the file name without its extension, which is added back on
save; typing one anyway (`guide.mdx`) is stripped rather than doubled, and the
rename dialog previews the file it will write as you type.

### Picking an icon

A page's `icon` frontmatter is chosen from a grid, not typed: a misspelt
Lucide name used to fail silently at build time with a warning nobody reads.

The icons are searched and drawn by `/api/editor/icons`, which returns SVG
built from each icon's own node data. Importing `lucide-react` on the client
to draw them would put two thousand components in the editor bundle, and
`react-dom/server` cannot be imported from a route -- but the data sits right
behind the component, so the route serialises it directly.

The names offered are `Object.keys(icons)`, the canonical PascalCase set that
`lucideIconsPlugin` looks up. The kebab list shipped with Lucide's
dynamic-import map is 289 entries longer because it includes aliases, and an
alias written into frontmatter resolves to nothing.

### The docs columns

The page tree and "On this page" stay under the navbar for the whole article.
Two things had to line up:

- `--fd-header-height` has to match the bar. Everything the layout positions
  is derived from it, and leaving it at the default 3.5rem while the bar is
  4rem puts the columns 8px under it and makes them a touch too tall to pin.
- The bar needs a higher `z-index` than the sidebar's wrapper (which is 20),
  or the sidebar scrolls *over* the bar instead of under it.

The columns are sticky **within their grid areas**, and those end where the
article ends. The site footer spans the page, below the layout, so over its
own height it does push them up. That is a real trade: a full-width footer and
columns that stay pinned past it cannot both be had with sticky positioning.
Rendering the footer inside the article instead (`#nd-page > footer`) pins the
columns all the way down, at the cost of a footer only as wide as the article.

## History

Every save keeps the file *as it was* before being overwritten, under
`.data/history/<page path>/`. The current file is never copied into it, so the
history is always "what you can go back to" rather than "what you have".

- **Restoring is itself undoable.** A restore is a write, and that write keeps
  what it replaced, so going back never costs you the state you went back from.
- **An unchanged save records nothing.** Autosave fires on a timer and opening
  a page and saving it untouched is common; neither should bury the version
  somebody actually wants.
- **A rename takes the history with it**, and a deleted page keeps its last
  state, so deleting is recoverable too.
- The newest 50 versions per page are kept.

The panel shows a version as a **diff against the page as it stands**, not as
a copy of the file: the question is "what would restoring this change?", and a
copy does not answer it. The diff is a dependency-free line LCS
(`src/editor/diff.ts`), unit-tested.

Versions live outside `content/docs` deliberately. Inside it they would be
picked up by the source, the search index and the round-trip test.

## Languages

`/docs/intro` is English and `/pt-br/docs/intro` is Portuguese. A translation
is a sibling file -- `intro.pt-br.mdx` next to `intro.mdx` -- so a page and its
translations stay together in the editor's sidebar rather than in a parallel
tree.

Turn it on in **Settings → Languages**. Then:

- English keeps the bare URLs. The site's pages live under `/[lang]`, and the
  proxy maps `/docs/...` onto the default language, so existing links do not
  move when a second language is added.
- A page with no translation **falls back** to English instead of 404ing, so
  turning a language on never breaks a link.
- The navbar gains a switcher that keeps you on the same page.

**The main language is chosen in the panel.** The proxy, which maps the bare
URLs onto it, runs in the Edge runtime and cannot read the config -- so it
rewrites onto a constant stand-in segment (`/_/docs/intro`, internal, never a
URL) and the route resolves that against the settings. The main language can
therefore change without the proxy knowing anything about it.

**An unsuffixed file is English, whatever the main language is.** That is
`defaultLanguage` in `src/lib/source.ts`, and it is deliberately separate from
which language answers on the bare URLs. Tying the two together -- which is
what Fumadocs does by default -- means switching the main language silently
relabels every existing `intro.mdx` as being written in the new one: the
English content is not translated, just renamed. Keeping them apart means
switching the main language moves which pages answer on `/docs/...` and
nothing else.

**The interface follows the language too**, not just the content. The site's
chrome -- the hero, section headings, "N articles", the footer, the reading
time on a page -- comes from `src/lib/strings.ts` and follows the URL, so
`/pt-br/docs/intro` is Portuguese down to its last label. The editor has no
locale in its URL, so it follows the **main language** setting instead.

English is the source of truth there: its shape is the type the other
languages have to satisfy, so a missing key is a build error rather than a
word that silently stays in English. A test also checks that the two
dictionaries have identical shapes and that the translations are not just
English echoed back.

One thing to know:

- `<html lang>` is the default language on every page. Making it follow the
  URL means reading headers in the root layout, which would make the whole
  site dynamic; that trade did not seem worth it for a docs site.

The source is built once at startup, so restart the dev server after changing
the language settings.

## Round-trip safety

A docs editor is only usable on a real repository if opening a file and saving
it changes nothing. That is enforced rather than hoped for:

- MDX is parsed to mdast (`remark-parse` + `remark-mdx` + `remark-gfm` +
  `remark-frontmatter`), converted to a Tiptap document, and converted back on
  save, with serialisation tuned to match what Prettier would produce.
- **Anything unrecognised is preserved verbatim.** Imports, JSX comments,
  unknown components, raw HTML, attribute spreads and non-literal expressions
  like `icon={<Hat />}` are kept as their original source in a raw MDX block
  you can still edit as code. A known component carrying a prop the editor does
  not model falls back to raw rather than losing the prop.
- `src/editor/mdx/content-files.test.ts` round-trips **every file in
  `content/docs`** and fails if any byte changes.

```bash
pnpm test          # 61 checks: round-trips, the MDX bridge, the auth policy
pnpm types:check
pnpm smoke         # 55 browser checks, needs `pnpm dev` running
```

`pnpm smoke` drives a real browser (system Chrome/Edge, no download) through
mount, block rendering, the slash menu, save, drafts, the command palette,
settings, renaming and duplication, and asserts what lands on disk -- including that the
run left every pre-existing page byte-identical and no stray page behind. Screenshots go to
`.smoke/`.

## Teaching it a new component

`src/editor/mdx/registry.ts` is the single source of truth for how a component
maps between MDX and the editor:

```ts
{
  jsx: 'Callout',        // name in MDX
  node: 'callout',       // Tiptap node
  attrs: {
    type:  { kind: 'string', default: 'info' },
    title: { kind: 'string' },
    icon:  { kind: 'expr' }, // kept verbatim
  },
  children: 'blocks',
}
```

One entry teaches both directions of the bridge. Then add a Tiptap node with a
node view in `src/editor/extensions/`, list it in `createExtensions()`, add a
slash-menu entry, and register the component in `src/components/mdx.tsx` so the
published page can render it. A component you do **not** register still
round-trips — it just appears as a raw MDX block.

## Layout

```
src/
├─ components/
│  └─ site/          Navbar logo, footer and the hero search button
├─ editor/
│  ├─ mdx/           MDX <-> Tiptap bridge (registry, parse, serialise, tests)
│  ├─ extensions/    Tiptap nodes and their node views, slash menu
│  ├─ components/    Shell, sidebar, toolbar, palette, settings, auth screens
│  ├─ api.ts         Typed client for the editor routes
│  └─ store.ts       Editor state (zustand)
├─ app/
│  ├─ editor/        The /editor route and its access gate
│  ├─ api/auth/      Better Auth handler
│  └─ api/editor/    tree, file, entry, meta, config, upload
└─ lib/
   ├─ auth/          Discord provider, guild lookup, access policy
   ├─ editor/        Server-side filesystem access
   ├─ wiki.ts        Home page sections, derived from the page tree
   └─ site-config.ts docs.config.json
```

## Safety

- Every path from the browser goes through `resolveContentPath`, which confines
  it to `content/docs`; writes are limited to `.mdx`, `.md` and `meta.json`.
- Uploads accept an image allowlist only, cap at 8 MB, and take their extension
  from the detected type rather than the filename.
- An expired session is detected on the next request and reloads into the
  sign-in screen rather than silently failing to save.

## Known limits

- Saving normalises formatting to the serialiser's style: inline
  `<Tab value="a">x</Tab>` becomes a block element, table columns are repadded,
  and a long attribute literal is wrapped. The first save of a repository that
  was not already in this style produces a formatting diff; after that, saves
  are stable.
- `publishing.includeDrafts` is read when the server starts, so changing it
  needs a restart. The per-page `draft` flag applies immediately.
- Images are referenced, not managed: deleting a page leaves its uploads in
  `public/docs-assets/`.
- There is no multi-user coordination. If a file changes on disk while it is
  open in the editor, saving overwrites it.
- Sessions live in a local SQLite file, so a multi-instance deployment needs a
  shared database instead (`src/lib/auth/server.ts`).
- Content is compiled on demand and cached until the editor says otherwise,
  so a file changed on disk by something that is not the editor — a `git
  pull`, an `scp` — is not noticed until the next editor write or a restart.
- Because pages are rendered per request rather than prerendered, a cold page
  costs a compile. It is cached afterwards, per page, until that page changes.
