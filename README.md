<div align="center">

<img src=".github/assets/banner.webp" width="720" alt="Fuma Editor UI" />

**A visual, block-based editor for [Fumadocs](https://fumadocs.dev) sites.**<br />
Write docs the way you would in GitBook or Mintlify, and keep them as plain MDX files you own.

[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![Fumadocs 17](https://img.shields.io/badge/Fumadocs-17-f59e0b)](https://fumadocs.dev)
[![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](https://react.dev)
[![Tiptap 3](https://img.shields.io/badge/Tiptap-3-1a1a1a)](https://tiptap.dev)
[![Node ≥ 22.5](https://img.shields.io/badge/Node-%E2%89%A5%2022.5-5fa04e?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Docker](https://img.shields.io/badge/Docker-ready-2496ed?logo=docker&logoColor=white)](#deploying-with-docker)
[![CI](https://github.com/Rodaviva29/fumaweb/actions/workflows/ci.yml/badge.svg)](https://github.com/Rodaviva29/fumaweb/actions/workflows/ci.yml)
[![Docker image](https://github.com/Rodaviva29/fumaweb/actions/workflows/docker.yml/badge.svg)](https://github.com/Rodaviva29/fumaweb/actions/workflows/docker.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-a42e2b)](LICENSE)

[Quick start](#quick-start) · [Features](#features) · [Deploy](#deploying-with-docker) · [Configuration](#configuration) · [Development](#development) · [License](#license)

</div>

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/editor-dark.png" />
  <img alt="The editor with a page of callouts open as editable blocks" src=".github/assets/editor-light.png" />
</picture>

<br />

Fuma Editor UI is an ordinary Fumadocs site with an editor built in. The pages are
MDX files in `content/docs`; the editor at `/editor` opens them as blocks and
writes them back, and **a save is live on the site at the next request**: no
rebuild, no redeploy. Anything the editor does not understand is kept byte for
byte, so it is safe to point at a repository you already have.

<table>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset=".github/assets/home-dark.png" />
        <img alt="The home page: a hero with search and a card per section" src=".github/assets/home-light.png" />
      </picture>
      <p align="center"><sub><b>A wiki-style home page</b>, built from the page tree</sub></p>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset=".github/assets/docs-dark.png" />
        <img alt="A docs page with its sidebar, page actions and table of contents" src=".github/assets/docs-light.png" />
      </picture>
      <p align="center"><sub><b>The Fumadocs reader</b>, with reading time and page actions</sub></p>
    </td>
  </tr>
</table>

## Quick start

```bash
pnpm install
pnpm dev
```

| Open                          | to see                                     |
| ----------------------------- | ------------------------------------------ |
| http://localhost:3000         | the home page                              |
| http://localhost:3000/docs    | the docs                                   |
| http://localhost:3000/editor  | the editor (open on localhost, no sign-in) |

Requires **Node 22.5 or newer**. Sessions are stored with the built-in
`node:sqlite`, so there is no native module to build and no database server to
run. The module is flagged experimental until Node 24, and `.npmrc` silences
just that warning.

> [!TIP]
> To go live, set up [sign-in](#signing-in-to-the-editor) first: without it the
> editor is open to anyone on localhost and **switched off** in production.

## Features

### ✍️ Editing

- **Blocks, not source.** Headings, lists, task lists, quotes, tables, images,
  code fences with a filename, and the Fumadocs components, each an editable
  block: a callout's type is a click, a type table's rows are a grid of fields.
- **Fumadocs components.** `Callout`, `Cards`/`Card`, `Tabs`/`Tab`,
  `Steps`/`Step`, `Accordions`/`Accordion`, `Files`/`Folder`/`File` and
  `TypeTable`, plus a raw MDX block for anything else.
- **Keyboard first.** `/` inserts any block, `[[` links to another page,
  `Ctrl`/`Cmd` + `K` opens the command palette, `Ctrl`/`Cmd` + `S` saves.
- **Text styling.** Text colour, coloured underlines and highlights, and
  alignment.
- **Images.** Upload from the toolbar, or paste and drop them onto the page;
  they are optimised, cached and written to `public/docs-assets/`.
- **Page tree.** Create, duplicate, rename, delete and drag to reorder. The
  order is written to each folder's `meta.json`.
- **Autosave**, 1.5 s after you stop typing, with a toggle in the status bar.
- **MDX panel.** The exact file a save would write, live beside the canvas.
- **Frontmatter and icons.** Title, description and the rest in a bar above
  the page; the `icon` chosen from a searchable grid of Lucide icons. The
  title is optional: a page without one is named after its file, and the
  editor shows that name where the title would be.
- **Wrapped paragraphs stay wrapped.** A paragraph written over several lines
  keeps its line breaks as they were, however much you type around them.
- **History.** Every save keeps the version it replaced; any of them is shown
  as a diff and restored in one click.

### 🌐 The published site

- **Wiki-style home page**: a hero with search and page shortcuts, a card per
  section and the most recently updated pages, all derived from
  `content/docs`. Or skip it and serve the docs at `/`.
- **Languages.** Translations live beside the original (`intro.pt-br.mdx` next
  to `intro.mdx`); a missing one falls back instead of 404ing, and the
  interface follows the language too. English and Brazilian Portuguese ship.
- **Made for search engines and AI.** Per-page Open Graph images, a sitemap of
  the public pages, `robots.txt`, `llms.txt`, `llms-full.txt` and a Markdown
  copy of every page, with *Copy Markdown* and *Open with* buttons under each
  title.
- **Pictures in a viewer.** A click opens a picture with zoom, its caption and
  the page's other pictures; a picture inside a link stays a link. One switch
  in **Settings → Pages** turns it off.
- **Yours to style.** Name, logo, favicon, accent colour, two dark palettes,
  navbar links and buttons, footer columns and credit, and custom CSS for the
  home, navbar, footer, 404 and maintenance pages, all from **Settings**.
- **Maintenance mode** that replaces the site with a notice in every language,
  while signed-in editors keep seeing the real pages.
- **Analytics and chat.** Umami and Google Analytics, Intercom and Crisp, set
  up with their IDs in **Settings → Integrations**, plus custom code for any
  other service. They load on the published site only, never in the editor,
  and leave restricted pages and drafts out of the counts unless told
  otherwise.

### 🔐 Access

- **Sign in with Discord**, limited to one server and, optionally, to some of
  its roles, or **with a token** for teams that are not on Discord.
- **Restricted pages and folders.** Readers holding the right Discord role see
  them; everyone else sees nothing, in the sidebar, search, `llms.txt` or the
  link previews.
- **Drafts.** `draft: true` keeps a page editable and off the site, with
  publish and unpublish in bulk.

### 🚚 Moving content

- **Magic Import.** Point it at a GitBook or Mintlify site and it reads the
  `llms.txt`, shows what it would write, and converts every page to MDX that
  renders.
- **Export and import.** The whole site, pages, images and settings, as one
  zip: a backup, or the way to move a wiki between servers.
- **Publish to GitHub.** Keep the repository as the source of truth: the
  editor sends what changed as one commit, pulls what changed there, and stops
  at a conflict instead of overwriting.

### 🤖 AI editing over MCP

An [MCP](https://modelcontextprotocol.io) endpoint lets Claude Code, Claude
Desktop, Cursor and other clients read and edit the site with the editor's own
safeguards: paths confined to `content/docs`, a version kept of every page
overwritten, and MDX that would break a page refused with the reason. Each API
key gets only what it is given. See [AI editing](#ai-editing-mcp).

## Deploying with Docker

```bash
docker compose up -d        # http://localhost:3000
```

That builds and serves a production build. The editor is **off** unless
sign-in is configured, so out of the box this is a public, read-only site. Put
the credentials and `BETTER_AUTH_URL` in a `.env` beside `compose.yaml`; it is
picked up if present.

Four directories are mounted from the host, because the app writes to all of
them and they must outlive the container:

| Path                  | Holds                                               |
| --------------------- | --------------------------------------------------- |
| `content/`            | the pages                                           |
| `config/`             | the site settings, written by **Settings**          |
| `public/docs-assets/` | uploaded images                                     |
| `.data/`              | sessions, the generated secret, history, API keys   |

An empty mount is seeded from the copy baked into the image on first start, so
a fresh volume serves the pages and settings that shipped. After that the
volume is the source of truth and is never written over (see
`docker-entrypoint.sh`).

<details>
<summary><b>Why directories, and why no published port</b></summary>

<br />

All four mounts are directories, never single files. Docker creates a missing
host path as a directory, so bind-mounting `docs.config.json` itself fails with
*"not a directory"* the moment the file is absent, which is every first deploy
on a platform that pre-creates volume paths. The settings file lives inside
`config/` instead, named by `FUMAWEB_CONFIG_FILE`.

`compose.yaml` only exposes port 3000 to the compose network. Locally,
`compose.override.yaml`, merged in by a bare `docker compose up`, publishes it
on the host, and `FUMAWEB_PORT` changes which port. On Coolify, which deploys
with `-f compose.yaml` and so skips the override, set the domain on the
service and let its proxy route to port 3000; a published port there fails the
deploy with *"port is already allocated"*.

</details>

### Prebuilt image

Every push to `master` publishes an image for amd64 and arm64 to the GitHub
Container Registry, built by [`.github/workflows/docker.yml`](.github/workflows/docker.yml).
To run it without building anything, with the same four directories:

```bash
docker run -d -p 3000:3000   -v ./content:/app/content   -v ./config:/app/config   -v ./public/docs-assets:/app/public/docs-assets   -v ./.data:/app/.data   -e FUMAWEB_CONFIG_FILE=/app/config/docs.config.json   ghcr.io/rodaviva29/fuma-editor-ui:latest
```

Add `--env-file .env` to pass the sign-in settings. With Compose, put `image: ghcr.io/rodaviva29/fuma-editor-ui:latest` in place
of the `build:` block in `compose.yaml`.

| Tag              | Published by                           |
| ---------------- | -------------------------------------- |
| `latest`         | every push to `master`                 |
| `sha-<commit>`   | the same push, pinned to that commit   |
| `1.2.3`, `1.2`   | a `v1.2.3` tag (and `1` from 1.0 on)   |

Pull requests build the image to prove it still builds, and publish nothing.

> [!WARNING]
> Pages are compiled from `content/docs` when they are requested, which is what
> makes a save instant. It also means everything in that directory runs as
> JavaScript on the server, so **editor access is equivalent to server
> access**. Give it to the same people you would give deploy access.

## Configuration

### Environment

Copy `.env.example` to `.env`. Every variable is optional.

| Variable                                         | What it does                                                                                   |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `DISCORD_CLIENT_ID`<br />`DISCORD_CLIENT_SECRET` | Turns on Discord sign-in.                                                                      |
| `DISCORD_GUILD_ID`                               | The server whose members may edit. Also what restricted pages are checked against.             |
| `DISCORD_EDITOR_ROLE_IDS`                        | Comma-separated role IDs; holding any one grants editing.                                      |
| `DISCORD_ROLE_CACHE_SECONDS`                     | How long a role lookup is reused. Default `60`.                                                |
| `FUMAWEB_EDITOR_TOKENS`                          | Token sign-in: `alice:<token>,bob:<token>`, each at least 16 characters.                       |
| `BETTER_AUTH_URL`                                | The site's public origin. Default `http://localhost:3000`.                                     |
| `BETTER_AUTH_SECRET`                             | Signs the sessions. Generated into `.data/auth-secret` when unset.                             |
| `GITHUB_TOKEN`                                   | For GitHub publishing: a fine-grained token with *Contents: Read and write* on the repository. |
| `FUMAWEB_MCP_TOKEN`                              | One more MCP API key, with full access, for deployments that manage their own secrets.         |
| `FUMAWEB_CONFIG_FILE`                            | Where the settings are written. Default `docs.config.json` at the project root.                |
| `FUMAWEB_EDITOR`                                 | `enabled` opens the editor in production with no sign-in, only sensible behind another layer.  |
| `FUMAWEB_IMPORT_ALLOW_PRIVATE`                   | `1` lets Magic Import read private and loopback addresses.                                     |
| `FUMAWEB_PORT`                                   | The host port `docker compose up` publishes locally. Default `3000`.                           |

### Site settings

Everything the published site shows lives in `docs.config.json`, and the
editor's **Settings** panel writes it, in tabs: *Site*, *Home page*, *Navbar*,
*Footer*, *Pages*, *Languages*, *Integrations*, *Magic Import*, *Export &
import*, *Access*, *Maintenance*, *Publishing* and *AI (MCP)*.

**Integrations** load scripts for every visitor, custom code included, so
they are the one part of the settings an AI key cannot change:
`update_settings` refuses a patch that touches them. Intercom, Crisp and
Google Analytics set cookies, which in the EU usually call for a consent
banner the site does not have; Umami sets none.

```jsonc
{
  "site": { "name": "My Docs", "description": "…", "url": "https://docs.example.com" },
  "theme": { "accentColor": "#f59e0b", "darkPreset": "default" },
  "navigation": { "githubUrl": "", "links": [{ "text": "Blog", "url": "/blog" }] },
  "publishing": {
    "includeDrafts": false,
    "repository": { "owner": "", "name": "", "branch": "main" }
  }
  // …and home, footer, pageActions, i18n, maintenance and more
}
```

Unknown keys are dropped and malformed values fall back to defaults, so a bad
hand edit cannot take the site down. The settings are read when a page
renders, so most changes apply at once; `publishing.includeDrafts` and the
language settings need a restart.

## Signing in to the editor

### With Discord

Access is decided by **membership in one Discord server and the roles held
there**; sessions are handled by [Better Auth](https://better-auth.com).

1. Create an application in the
   [Discord Developer Portal](https://discord.com/developers/applications).
2. Under **OAuth2**, add the redirect URL
   `http://localhost:3000/api/auth/callback/discord`, and the same path on
   your production origin.
3. Turn on **Developer Mode** in Discord (Settings → Advanced), then
   right-click your server → **Copy Server ID**, and each role → **Copy Role ID**.
4. Fill in `.env`:

```bash
DISCORD_CLIENT_ID=...
DISCORD_CLIENT_SECRET=...
DISCORD_GUILD_ID=...                 # which server to check
DISCORD_EDITOR_ROLE_IDS=id1,id2      # any one of these grants access
```

| `DISCORD_GUILD_ID` | `DISCORD_EDITOR_ROLE_IDS` | Who may edit                |
| ------------------ | ------------------------- | --------------------------- |
| unset              | —                         | any Discord account         |
| set                | unset                     | any member of that server   |
| set                | set                       | members holding one of them |

On every editor request the server asks Discord for the user's membership in
that one server, with the `guilds.members.read` scope, which cannot list their
other servers. The rule **fails closed**: not a member, no matching role, or
Discord unreachable all deny access. Lookups are cached for
`DISCORD_ROLE_CACHE_SECONDS`, so a role change applies within a minute.

### With a token

For editors who are not on Discord, or one person who just wants a password:

```bash
# openssl rand -base64 24
FUMAWEB_EDITOR_TOKENS=alice:change-me-to-a-long-random-token,bob:another-long-random-token
```

A token is typed once; the browser then holds a signed cookie for 30 days.
Changing or removing a token ends every session it opened. Both methods can be
on at the same time.

### With neither

The editor is open on localhost, with a warning across the top, and disabled
in production. The `/editor` page and every `/api/editor/*` route ask the same
`getEditorAccess()`, so the interface and the API can never disagree about who
is allowed in.

## Restricted pages and folders

With Discord sign-in and `DISCORD_GUILD_ID` set, a page or a folder can be
limited to readers holding certain roles in that server.

1. **Settings → Access**: list the roles to choose from, each a name and its
   Discord Role ID.
2. In the page tree, point at a page or a folder, click the **lock** and tick
   the roles that may read it. Any one of them is enough.

The restriction is written to the page's frontmatter, or to the folder's
`meta.json`, so it moves with what it restricts:

```yaml
---
title: Staff handbook
roles:
  - "112233445566778899"   # quote the ID: unquoted, YAML rounds it and nobody gets in
---
```

- A folder restricts everything inside it; a restricted page in a restricted
  folder needs a role from each.
- Translations follow their main-language page.
- Editors see everything.

For a reader without the role the page is simply not there: not in the
sidebar, the home page, search, `llms.txt`, the Markdown copies or the link
preview. Opened by its address it shows a sign-in notice rather than a 404.

It fails closed: with no Discord app and server configured, restricted pages
are visible to editors only, and a `roles` value that cannot be read
restricts to nobody.

> [!NOTE]
> Two things are not covered. **Uploaded images** are served to anyone who has
> their address, and in **GitHub publishing mode** every page file, restricted
> or not, is committed to the repository.

## Publishing

| Mode                      | How a change reaches readers                                                                                     |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **On this server** (default) | The site is served from the files the editor saves, so a save is live at once.                               |
| **To GitHub**             | The site is built from the repository. Saving keeps the work on the server; the **GitHub** button sends it in one commit. |

GitHub mode is chosen in **Settings → Publishing** and needs `GITHUB_TOKEN`.
What was last synced is kept in `.data/github-sync.json`: a file changed here
is sent, a file changed on GitHub is brought down, and a file changed on both
sides is a conflict that stops the sync until it is settled.

**Drafts.** A page with `draft: true` stays editable but is removed from the
site, its search, its sitemap and `llms.txt` together. The header's
*Publish* / *Unpublish* button toggles it, and the publishing panel does it in
bulk, changing that one line and nothing else in each file. Set
`publishing.includeDrafts` to preview drafts on the site.

## AI editing (MCP)

1. Open **Settings → AI (MCP)** and create an API key. Start from *read*,
   *edit* or *full*, then tick exactly what it may do; optionally confine it
   to some folders.
2. Add the server to your client, for example Claude Code:

```bash
claude mcp add --transport http docs https://docs.example.com/api/mcp \
  --header "Authorization: Bearer <api-key>"
```

| Group    | Permissions                                                               |
| -------- | ------------------------------------------------------------------------- |
| Pages    | `read`, `private`, `create`, `edit`, `move`, `delete`                     |
| Settings | `read`, `edit`                                                            |
| GitHub   | `read`, `pull`, `publish`                                                 |

A key without `pages:private` does not see drafts or restricted pages at all.
Keys are stored in `.data/`, never in `docs.config.json`, and the endpoint is
off until the first key exists. Requests from a browser on another site are
refused.

## Languages

Turn them on in **Settings → Languages**. `/docs/intro` is the main language
and `/pt-br/docs/intro` the Portuguese translation, which is the sibling file
`intro.pt-br.mdx`, so a page and its translations stay together in the
editor's sidebar.

- The main language keeps the bare URLs, so existing links do not move when a
  second language is added.
- A page with no translation falls back to the main language instead of 404ing.
- The navbar gains a switcher that keeps you on the same page.
- The site's interface, from the hero to "N articles", follows the URL; the
  editor follows the main language.
- Every word a reader meets around the content, from the home page's buttons
  to the search and the maintenance notice, is written per language in the
  same tab, one language at a time. An empty field keeps the built-in wording
  in that language.

An unsuffixed file is written in the main language. Changing the main
language reads every unsuffixed file as the new one, so rename the pages
along with it (`intro.mdx` becomes `intro.en.mdx`, and the translation takes
the bare name).

## Development

```bash
pnpm dev            # the site and the editor, with hot reload
pnpm test           # 300+ unit tests: round-trips, the MDX bridge, access, MCP, import
pnpm types:check    # route types and tsc
pnpm smoke          # a real browser through the editor, needs `pnpm dev` running
pnpm build          # the production build (standalone output, as in the image)
```

`pnpm smoke` drives system Chrome or Edge (no download) through mounting,
block rendering, the slash menu, saving, drafts, the command palette, settings,
renaming and duplication, and asserts what lands on disk, including that every
pre-existing page is left byte-identical. Screenshots go to `.smoke/`.

### Round-trip safety

A docs editor is only usable on a real repository if opening a file and saving
it changes nothing. That is enforced rather than hoped for:

- MDX is parsed to mdast (`remark-parse`, `remark-mdx`, `remark-gfm`,
  `remark-frontmatter`), converted to a Tiptap document, and converted back on
  save, with output tuned to match what Prettier would write.
- **Anything unrecognised is preserved verbatim.** Imports, JSX comments,
  unknown components, raw HTML, attribute spreads and expressions like
  `icon={<Hat />}` become a raw MDX block you can still edit as code. A known
  component carrying a prop the editor does not model falls back to raw rather
  than losing the prop.
- `src/editor/mdx/content-files.test.ts` round-trips **every file in
  `content/docs`** and fails if a single byte changes.

### Updating Fumadocs

Fumadocs is most of the site: the layout, the sidebar, search, the
components, and `@fumadocs/local-md` reading the pages from disk. Its three
packages are pinned and move together: `fumadocs-ui` requires the
`fumadocs-core` of its own version, exactly. (Before Fumadocs 17, the Base UI
version of the UI was a package of its own, `@fumadocs/base-ui`, installed
under the name `fumadocs-ui`.)

- **Every Monday**, [`fumadocs-update.yml`](.github/workflows/fumadocs-update.yml)
  asks npm for newer versions, updates all three on a `fumadocs/<version>`
  branch, runs CI on it and opens a pull request saying how the checks went.
  Run it from the Actions tab to check now. Where workflows may not open pull
  requests, it opens an issue with the link to open one instead.
- **Dependabot** keeps every other dependency and the workflows' actions up
  to date, one pull request a week. It leaves Fumadocs alone, as it would
  update `fumadocs-core` without its UI.
- **[CI](.github/workflows/ci.yml)** runs the type check, the unit tests, the
  production build and the editor smoke test on every push and pull request.

By hand, it is the same three packages at once:

```bash
pnpm add fumadocs-core@17.x.y fumadocs-ui@17.x.y "@fumadocs/local-md@^0.x.y"
pnpm types:check && pnpm test && pnpm build
pnpm dev            # then, in another terminal: pnpm smoke
```

The checks catch type and build errors, interface text Fumadocs renamed (the
strings test reads the keys out of the installed package), and any change to
how a page is read or saved. They cannot see the page, so look at the site
and the editor once before merging. What leans on Fumadocs' internals:

- CSS in `src/app/global.css` aimed at Fumadocs' markup: `#nd-nav`,
  `#nd-subnav`, `#nd-page`, `--fd-header-height`, the sidebar's stacking and
  the image viewer's `[data-ramka-trigger]`.
- `fileTitle()` in `src/lib/shared.ts` copies Fumadocs' rule for naming an
  untitled page, and the `untitledPages` and `withoutDrafts` plugins in
  `src/lib/source.ts` read the page data `@fumadocs/local-md` produces.

### Teaching it a new component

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
slash-menu entry, and register the component in `src/components/mdx.tsx` so
the published page renders it. A component you do **not** register still
round-trips; it just appears as a raw MDX block.

### Project layout

```
content/docs/          the pages: MDX and meta.json
docs.config.json       the site settings
src/
├─ app/
│  ├─ [lang]/          the site: home page and docs, per language
│  ├─ editor/          the /editor route and its access gate
│  ├─ api/editor/      the editor's API: tree, files, upload, history, import, GitHub…
│  ├─ api/mcp/         the MCP endpoint
│  └─ og/, llms*.txt, sitemap.ts, robots.ts
├─ components/         MDX components and the site's chrome
├─ editor/
│  ├─ mdx/             MDX <-> Tiptap bridge (registry, parse, serialise, tests)
│  ├─ extensions/      Tiptap nodes and their node views, slash menu
│  ├─ components/      shell, sidebar, toolbar, palette, settings, dialogs
│  ├─ api.ts           typed client for the editor routes
│  └─ store.ts         editor state (zustand)
└─ lib/
   ├─ auth/            Discord, tokens and the access policy
   ├─ editor/          server-side files, history, backup, import, GitHub
   ├─ mcp/             MCP server, API keys and permissions
   ├─ strings.ts       every interface string, in each language
   ├─ wiki.ts          home page sections, derived from the page tree
   └─ site-config.ts   reading and validating docs.config.json
```

<details>
<summary><b>Design notes</b></summary>

<br />

**History.** Every save keeps the file *as it was* under
`.data/history/<page path>/`; the current file is never copied in, so history
is always "what you can go back to". A restore is itself a write, so it is
undoable. An unchanged save records nothing, so autosave cannot bury the
version somebody wants. A rename takes the history along, a deleted page keeps
its last state, and the newest 50 versions per page are kept. A version is
shown as a dependency-free line diff against the page as it stands
(`src/editor/diff.ts`), because the question is "what would restoring this
change?".

**The home page** is derived, not hand-kept. `src/lib/wiki.ts` turns each
top-level folder into a section and its pages into cards; loose pages at the
root collect into a leading section. *Recently updated* is ordered by file
mtime, which the editor keeps current, so a fresh `git clone`, which stamps
every file with the checkout time, only orders meaningfully after the first
edit. The navbar links and footer columns come from the same function.

**Reading time** is counted from the processed Markdown rather than the MDX
source, which would bill the reader for imports and attributes, at 220 words a
minute, with the same helper the editor's status bar uses.

**The accent colour** sets `--color-fd-primary`, and the text drawn on it is
paired automatically, so a light accent like amber does not leave button
labels at 2:1. Link text cannot be paired that way: on a light theme, pick a
darker shade of the hue (amber `#b45309` reaches about 5:1 on white).

**Dialogs** are the editor's own (`src/editor/components/dialogs.tsx`), not
`window.prompt`/`confirm`, which some browsers do not provide, block the event
loop and cannot be styled. They are promise-based, so callers still read top
to bottom:

```ts
const name = await askText({ title: 'Rename', initial: current });
if (name === null) return;
```

**Icons** are searched and drawn by `/api/editor/icons`, which serialises each
Lucide icon's node data to SVG, so the editor bundle does not carry two
thousand components. Only canonical names are offered; an alias written into
frontmatter would resolve to nothing.

**The docs columns** stay pinned under the navbar because
`--fd-header-height` matches the bar and the bar sits above the sidebar's
`z-index`. They are sticky within their grid areas, so the full-width footer
pushes them up over its own height: a full-width footer and columns pinned
past it cannot both be had with sticky positioning.

**Languages and the proxy.** The proxy maps bare URLs onto the main language,
but runs in the Edge runtime and cannot read the settings, so it rewrites onto
an internal stand-in segment that the route resolves against them. The main
language can change without the proxy knowing.

**Maintenance mode** bails out of the page as well as the layout, so hidden
content is never rendered or sent. Without a sign-in method, the open
localhost editor deliberately does not count as "may edit", or nobody could
ever see the notice; `/editor` is never gated, so the switch can always be
turned back off.

</details>

## Security

- Every path from the browser goes through `resolveContentPath`, which confines
  it to `content/docs`; writes are limited to `.mdx`, `.md` and `meta.json`.
- Uploads accept an image allowlist only, cap at 8 MB, and take their extension
  from the detected type rather than the filename.
- Secrets (`GITHUB_TOKEN`, MCP keys, the auth secret) live in the environment
  or `.data/`, never in `docs.config.json`, which may be committed and is sent
  to the editor whole.
- Magic Import refuses private and loopback addresses unless told otherwise.
- An expired session is caught on the next request and reloads into the
  sign-in screen rather than silently failing to save.

## Known limits

- Saving normalises formatting to the serialiser's style: an inline
  `<Tab value="a">x</Tab>` becomes a block, table columns are repadded, and a
  long attribute is wrapped. The first save of a repository not already in
  this style produces a formatting diff; after that, saves are stable.
- There is no multi-user coordination: if a file changes on disk while it is
  open in the editor, saving overwrites it.
- A file changed on disk by something other than the editor (a `git pull`, an
  `scp`) is not noticed until the next editor write or a restart.
- Pages are compiled per request rather than prerendered, so a cold page costs
  a compile; it is cached afterwards until that page changes.
- Images are referenced, not managed: deleting a page leaves its uploads in
  `public/docs-assets/`.
- Sessions live in a local SQLite file, so running several instances needs a
  shared database instead (`src/lib/auth/server.ts`).

## License

Fuma Editor UI is free software, released under the
[GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`).

You may use it, change it and host it, commercially too. If you run a
**modified** version for other people over a network, you must offer them its
source code under the same license, which is what keeps improvements to Fuma
Editor UI open.

## Built with

[Fumadocs](https://fumadocs.dev) · [Next.js](https://nextjs.org) ·
[Tiptap](https://tiptap.dev) · [Better Auth](https://better-auth.com) ·
[unified / remark](https://unifiedjs.com) · [Highlights](https://diffs.com/highlights) ·
[Lucide](https://lucide.dev) · [Plus Jakarta Sans](https://fonts.google.com/specimen/Plus+Jakarta+Sans) (OFL)
