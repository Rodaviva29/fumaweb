import { FALLBACK_LOCALE, type Locale } from './shared';

/**
 * Interface text, in each published language.
 *
 * English is the source of truth: its shape is the type every other language
 * has to satisfy, so a missing or misspelt key is a build error rather than a
 * word that silently stays in English. Content is translated by writing
 * `page.pt-br.mdx`; this is the chrome around it -- and the editor.
 *
 * Plain objects rather than a translation library: there are a hundred-odd
 * strings, they are all static, and a library would add a provider, a
 * loading state and a bundle for no gain at this size.
 */
const en = {
  home: {
    // No hero heading here on purpose: the hero puts the site's own name in
    // the <h1>, so the biggest words on the page are always this site's
    // rather than a stock question that would suit any other.
    searchPlaceholder: 'Search',
    popular: 'Popular pages',
    /** The documentation's own name, when its root `meta.json` gives none. */
    docsTitle: 'Documentation',
    browseAll: 'Browse all',
    articles: (count: number) => `${count} ${count === 1 ? 'article' : 'articles'}`,
    recentHeading: 'Recently updated',
    recentHint: 'The latest changes across every section.',
    ctaHeading: 'Can’t find what you need?',
    // No `ctaEditor`: the editor is not offered to readers from the home
    // page, so this panel no longer points at it and the body cannot either.
    ctaBody: 'Start from the documentation index, where every section and page is listed.',
    ctaIssue: 'Open an issue',
    ctaStart: 'Start here',
  },

  footer: {
    resources: 'Resources',
    editor: 'Editor',
    builtWith: 'Built with',
  },

  page: {
    readingTime: (minutes: number) => `${minutes} min read`,
    updated: 'Updated',
  },

  /** A page restricted to Discord roles, as a reader who may not open it meets it. */
  access: {
    title: 'This page is restricted',
    signInMessage: 'Sign in with Discord to see it, if your roles on the server give you access.',
    signIn: 'Continue with Discord',
    signInFailed: 'Could not start the Discord sign-in.',
    deniedMessage: 'Your Discord roles do not give you access to this page.',
    editorsOnly: 'Only the editors of this site can open it.',
    signedInAs: (name: string) => `Signed in as ${name}.`,
    signOut: 'Sign out',
    navSignIn: 'Sign in with Discord',
    navSignOut: (name: string) => `Sign out (${name})`,
  },

  notFound: {
    // The tab name; the root layout's template suffixes it with the site's.
    title: 'Page not found',
    heading: 'This page isn’t here',
    body: 'The address may be mistyped, or the page may have been renamed, moved or removed since the link to it was made.',
    requested: 'You asked for',
    ctaHome: 'Back to the home page',
    sections: 'Or start from a section',
  },

  maintenance: {
    barNotice:
      'Maintenance mode is on. Visitors see a notice instead of the site; you see it because you can edit.',
    barAction: 'Turn it off in Settings',
    title: 'We will be right back',
    message: 'The documentation is briefly offline for maintenance. Please check back shortly.',
  },

  editor: {
    pages: 'Pages',
    newPage: 'New page',
    newFolder: 'New folder',
    reorderHint: 'Drag to reorder (order is written to meta.json).',
    noPages: 'No pages yet.',
    search: 'Search or run a command',
    save: 'Save',
    saving: 'Saving…',
    saved: 'Saved',
    unsaved: 'Unsaved',
    publish: 'Publish',
    unpublish: 'Unpublish',
    view: 'View',
    mdx: 'MDX',
    history: 'Page history',
    settings: 'Publication settings',
    autosaveOn: 'Autosave on',
    autosaveOff: 'Autosave off',
    words: (count: number) => `${count.toLocaleString('en')} words`,
    minRead: (minutes: number) => `${minutes} min read`,
    rename: 'Rename',
    folderIcon: 'Icon and description',
    folderIconHint: 'Shown beside the folder in the sidebar and on its home page card.',
    folderDescription: 'Description',
    folderDescriptionHint: "A line under the folder's name on its home page card. Leave empty for none.",
    folderDescriptionSave: 'Save description',
    folderDescriptionSaved: 'Saved',
    duplicate: 'Duplicate',
    delete: 'Delete',
    cancel: 'Cancel',
    close: 'Close',
    create: 'Create',
    restore: 'Restore',
    name: 'Name',
    pressKey: 'Press',
    blocksHint: 'for blocks',
    linkHint: 'for a page link',
    headingPlaceholder: 'Heading',
    writePlaceholder: "Write, or press '/' for blocks",
    draft: 'Draft',
    draftBadgeHint: 'Draft: excluded from the published site',

    /** Who may read a page or a folder: the lock in the page tree. */
    access: {
      action: 'Who can see this',
      title: (name: string) => `Who can see “${name}”`,
      pageHint:
        'Tick the Discord roles that may read this page; holding any one of them is enough. With none ticked, everyone can read it.',
      folderHint:
        'Tick the Discord roles that may read what is in this folder; holding any one of them is enough. With none ticked, everyone can.',
      editorsNote: 'Anyone who may use the editor always sees everything.',
      translationNote: 'Set once for the page: it applies to every translation of it.',
      noRoles: 'No roles to choose from yet. Add them in Settings > Access.',
      unknownRole: (id: string) => `Unknown role ${id}`,
      everyone: 'Everyone',
      restrictedTo: (names: string) => `Restricted to: ${names}`,
    },
    publishHint: 'Remove the draft flag so this page appears on the site',
    unpublishHint: 'Mark as a draft and hide it from the site',
    viewHint: 'Open the published page',
    showMdx: 'Show MDX output',
    hideMdx: 'Hide MDX output',
    local: 'Local',
    signOut: 'Sign out',
    starting: 'Starting the editor…',
    pickPage: 'Select a page on the left, or create a new one.',
    dismiss: 'Dismiss',
    loading: 'Loading…',
    noPagesHint: 'No pages yet. Create one above.',
    autosaveOnHint: 'Autosave is on: changes are written 1.5s after you stop typing',
    autosaveOffHint: 'Autosave is off: save with Ctrl/Cmd + S',
    newPageRoot: 'New page at the root',
    newFolderRoot: 'New folder at the root',
    renameRoot: 'Rename the documentation',
    renameRootHint: 'The name shown for the documentation in the navbar, the home page and the footer.',
    newPageHere: 'New page here',
    newFolderHere: 'New folder here',
    nameInside: (folder: string) => `Name, inside ${folder}`,
    addTranslation: (language: string) => `Translate into ${language}`,
    renameFolderInLanguage: (language: string, dir: string) =>
      `Only the ${language} title changes. The address stays ${dir}.`,
    languageGroupHint: (language: string) =>
      `Pages written in ${language}. Renaming or moving a page here takes its translations with it.`,
    collapse: 'Collapse',
    expand: 'Expand',
    deleteFolder: (name: string) => `the folder “${name}” and everything in it`,
    deletePage: (title: string) => `“${title}”`,
    deleteMessage: (what: string) => `Delete ${what}? This cannot be undone.`,
    unsavedTitle: 'Unsaved changes',
    unsavedMessage: 'This page has changes that have not been saved. Discard them?',
    discard: 'Discard',
    confirm: 'Confirm',
    ok: 'OK',
    somethingWrong: 'Something went wrong.',
    iconsFailed: 'Could not load icons.',
    /** The env names are identifiers, so they read the same in every language. */
    unprotected: (clientId: string, clientSecret: string, tokens: string) =>
      `No sign-in is configured, so anyone who can reach this page can edit the docs. Set ${clientId} and ${clientSecret} for Discord, or ${tokens} for tokens, to require it.`,
    pickIcon: 'Pick an icon',
    searchIcons: 'Search icons...',
    removeIcon: 'Remove icon',
    noIconMatch: (query: string) => `No icon matches “${query}”.`,
    iconsShown: (shown: number, total: number) =>
      `${shown} of ${total.toLocaleString('en')} — keep typing to narrow it down.`,

    /** The title, description and YAML keys above the canvas. The key names
        themselves -- `icon`, `full`, `draft` -- are what gets written into
        the file, so they stay as they are in every language, and so does the
        word Frontmatter: it names the MDX construct, like `meta.json`. */
    frontmatter: {
      titlePlaceholder: 'Page title',
      untitled: (name: string) => `${name} (from the file name)`,
      descriptionPlaceholder: 'Short description, shown under the title and in search',
      iconHint: 'Shown beside the page in the sidebar',
      fullHint: 'Hide the table of contents and use the full width',
      draftHint: 'Keep this page out of the published site',
      rolesHint: 'Discord roles that may read the page. None: everyone',
      otherKeys: 'Other keys, preserved exactly as written:',
    },
  },

  /**
   * The Page history dialog.
   *
   * Top-level rather than under `editor` for the same reason `settings` is:
   * `editor.history` names the toolbar button that opens it, this names what
   * is inside. How long ago a version was saved is not here -- that is
   * `Intl.RelativeTimeFormat`, which already knows every language's plurals.
   */
  history: {
    justNow: 'just now',
    reasonSave: 'before a save',
    reasonRestore: 'before a restore',
    reasonDelete: 'before deletion',
    empty: 'No versions yet. One is kept each time this page is saved with changes.',
    pick: 'Pick a version.',
    noChange: 'Restoring this version would change nothing.',
    would: 'Restoring this version would:',
    bringBack: (lines: number) => `bring back ${lines} line${lines === 1 ? '' : 's'}`,
    drop: (lines: number) => `drop ${lines} line${lines === 1 ? '' : 's'}`,
    unchanged: (lines: number) => `${lines} unchanged line${lines === 1 ? '' : 's'}`,
    undoNote: 'Restoring keeps the current version, so it can be undone.',
    confirmTitle: 'Restore this version',
    confirmMessage: (when: string) =>
      `The page will go back to how it was ${when}. The current version is kept, so you can come back.`,
    confirmFallback: 'then',
    loadFailed: 'Could not load history.',
    restoreFailed: 'Could not restore.',
  },

  /**
   * The Publishing panel: every page in the tree, the state it is in, and a
   * way to change a batch of them in one go.
   *
   * Top-level like `history` and `settings`: `editor.publish` is the word on
   * the button that publishes the open page, this names the panel that does
   * it wholesale.
   */
  publish: {
    title: 'Publishing',
    subtitle: 'Every page, and whether the site shows it.',
    search: 'Filter by title or path',
    all: 'All',
    publishedOnly: 'Published',
    draftsOnly: 'Drafts',
    counts: (published: number, drafts: number) =>
      `${published} published · ${drafts} ${drafts === 1 ? 'draft' : 'drafts'}`,
    statusPublished: 'Published',
    statusDraft: 'Draft',
    selectShown: 'Select every page shown',
    selectRow: (title: string) => `Select ${title}`,
    selected: (count: number) => `${count} selected`,
    pickSome: 'Tick the pages to publish or unpublish.',
    publishSelected: 'Publish',
    unpublishSelected: 'Unpublish',
    openPage: 'Open in the editor',
    empty: 'No page matches that.',
    noPages: 'No pages yet. Create one in the sidebar.',
    confirmPublishTitle: 'Publish these pages',
    confirmPublish: (count: number) =>
      `${count} ${count === 1 ? 'page' : 'pages'} will appear on the site, in its search and in its sitemap.`,
    confirmUnpublishTitle: 'Unpublish these pages',
    confirmUnpublish: (count: number) =>
      `${count} ${count === 1 ? 'page' : 'pages'} will be kept off the site. Nothing is deleted: they stay here, editable, marked as drafts.`,
    done: (count: number) => `${count} ${count === 1 ? 'page' : 'pages'} changed.`,
    noChange: 'Those pages were already in that state.',
    someFailed: (count: number) =>
      `${count} ${count === 1 ? 'page' : 'pages'} could not be changed.`,
    draftsIncludedNote:
      'Drafts are currently built into the site, so unpublishing will not hide anything until that is turned off under Publishing in the settings.',
  },

  /** The formatting bar above the canvas, and the bubble menu in it. */
  github: {
    title: 'Publish to GitHub',
    subtitle: 'The repository the site is built from.',
    button: 'GitHub',
    buttonHint: 'Send the changes made here to GitHub, in one commit',
    refresh: 'Check again',
    checking: 'Comparing with GitHub…',
    missing: {
      mode: 'Publishing to GitHub is off. Turn it on in Settings > Publishing.',
      token: 'The server has no GITHUB_TOKEN. Set it to a fine-grained token with read and write access to Contents on the repository, and restart the server.',
      repository: 'Name the repository in Settings > Publishing.',
    },
    neverSynced:
      'This copy has never been synced: everything that differs from GitHub is listed as a change made here. Check the list before publishing.',
    changes: (count: number) => (count === 1 ? '1 change made here' : `${count} changes made here`),
    noChanges: 'Nothing to publish: this copy and GitHub agree.',
    incoming: (count: number) => (count === 1 ? '1 change on GitHub' : `${count} changes on GitHub`),
    incomingHint: 'Not here yet. Publishing brings them down too; Update brings them down alone.',
    conflicts: (count: number) => (count === 1 ? '1 file changed on both sides' : `${count} files changed on both sides`),
    conflictsHint: "Nothing is published until each is settled: keep the version here, or take GitHub's.",
    kinds: { added: 'New', modified: 'Changed', deleted: 'Deleted' },
    message: 'Commit message',
    messagePlaceholder: 'Update the documentation from the editor',
    publish: 'Publish to GitHub',
    pull: 'Update from GitHub',
    keepMine: 'Keep the version here',
    keepMineConfirm: "The files changed on both sides are published as they are here, replacing GitHub's version.",
    takeTheirs: "Take GitHub's version",
    takeTheirsConfirm: "The files changed on both sides are replaced here with GitHub's version. What was changed here is lost.",
    published: (count: number, commit: string) =>
      `Published ${count === 1 ? '1 file' : `${count} files`} in ${commit}.`,
    nothingToPublish: 'Nothing to publish.',
    pulled: (count: number) => `Brought down ${count === 1 ? '1 file' : `${count} files`} from GitHub.`,
    nothingToPull: 'Nothing new on GitHub.',
  },
  toolbar: {
    blockType: 'Block type',
    paragraph: 'Paragraph',
    heading: (level: number) => `Heading ${level}`,
    bold: 'Bold',
    italic: 'Italic',
    strikethrough: 'Strikethrough',
    /** Worth saying: this one writes HTML, since Markdown has no underline. */
    underline: 'Underline (writes <u>)',
    textColor: 'Text colour',
    underlineColor: 'Underline colour',
    highlight: 'Highlight (writes <mark>)',
    highlightColor: 'Highlight colour',
    tableTools: 'Table',
    addRowAbove: 'Add a row above',
    addRowBelow: 'Add a row below',
    addColumnLeft: 'Add a column to the left',
    addColumnRight: 'Add a column to the right',
    deleteRow: 'Delete the row',
    deleteColumn: 'Delete the column',
    headerRow: 'Header row on or off',
    mergeCells: 'Merge the selected cells',
    splitCell: 'Split the cell',
    cellAlignLeft: 'Align the cells left',
    cellAlignCenter: 'Centre the cells (a Markdown table: the whole column)',
    cellAlignRight: 'Align the cells right (a Markdown table: the whole column)',
    deleteTable: 'Delete the table',
    customColor: 'Any CSS colour',
    applyColor: 'Apply',
    removeColor: 'Remove the colour',
    alignLeft: 'Align left',
    alignCenter: 'Centre',
    alignRight: 'Align right',
    alignJustify: 'Justify',
    inlineCode: 'Inline code',
    link: 'Link',
    linkTarget: 'Target',
    bulletList: 'Bullet list',
    numberedList: 'Numbered list',
    taskList: 'Task list',
    quote: 'Quote',
    divider: 'Divider',
    image: 'Insert image',
    uploading: 'Uploading…',
    uploadFailed: 'Upload failed',
    uploadFailedBody: 'The image could not be uploaded.',
  },

  /**
   * The `/` menu.
   *
   * Titles that name an MDX component -- Callout, Cards, Tabs, Steps,
   * Accordions -- stay as they are in every language, for the same reason
   * `draft` and `meta.json` do: they are what gets written into the file.
   * The hints, which describe rather than name, are translated.
   */
  blocks: {
    basic: 'Basic',
    components: 'Components',
    noMatch: 'No blocks match.',
    noPage: 'No pages match.',
    items: {
      text: { title: 'Text', hint: 'Plain paragraph' },
      h1: { title: 'Heading 1', hint: '# Section title' },
      h2: { title: 'Heading 2', hint: '## Subsection' },
      h3: { title: 'Heading 3', hint: '### Minor heading' },
      bulletList: { title: 'Bullet list', hint: 'Unordered list' },
      numberedList: { title: 'Numbered list', hint: 'Ordered list' },
      taskList: { title: 'Task list', hint: 'Checkboxes' },
      quote: { title: 'Quote', hint: 'Blockquote' },
      codeBlock: { title: 'Code block', hint: 'Fenced code with a filename' },
      divider: { title: 'Divider', hint: 'Horizontal rule' },
      table: { title: 'Table', hint: '3x3 with a header row' },
      image: { title: 'Image', hint: 'Markdown image' },
      callout: { title: 'Callout', hint: 'Info, warning, error, success' },
      cards: { title: 'Cards', hint: 'Grid of linked cards' },
      tabs: { title: 'Tabs', hint: 'Switchable panels' },
      steps: { title: 'Steps', hint: 'Numbered walkthrough' },
      accordions: { title: 'Accordions', hint: 'Collapsible FAQ' },
      files: { title: 'File tree', hint: 'Project structure' },
      typeTable: { title: 'Type table', hint: 'API property reference' },
      rawMdx: { title: 'Raw MDX', hint: 'Escape hatch for any JSX' },
    },

    /** Text a freshly inserted block starts with, which the author replaces. */
    seeds: {
      firstCard: 'First card',
      secondCard: 'Second card',
      firstQuestion: 'First question',
      newQuestion: 'New question',
      newCard: 'New card',
    },
  },

  /** The MDX output panel. */
  mdx: {
    title: 'MDX output',
    lines: (count: number) => `${count} lines`,
    copy: 'Copy MDX',
    failed: 'Could not serialise this document',
  },

  /** Ctrl/Cmd+K. */
  palette: {
    label: 'Command palette',
    placeholder: 'Jump to a page, or run a command…',
    empty: 'Nothing matches that.',
    pages: 'Pages',
    actions: 'Actions',
    save: 'Save page',
    saveHint: 'Ctrl/Cmd + S',
    publish: 'Publish this page',
    publishHint: 'Remove draft and save',
    unpublish: 'Mark this page as a draft',
    unpublishHint: 'Hide it from the published site',
    duplicate: 'Duplicate this page',
    newPage: 'New page',
    autosaveOn: 'Turn autosave on',
    autosaveOff: 'Turn autosave off',
    settings: 'Publication settings',
    settingsHint: 'Site name, navigation, drafts',
    publishing: 'Publishing: every page',
    publishingHint: 'See what is published, and change pages in bulk',
    view: 'Open the published page',
    signOut: 'Sign out',
  },

  /**
   * The chrome around a block on the canvas: the small buttons that appear
   * on hover, and the placeholders inside a component's own fields.
   *
   * Placeholders that stand for a value rather than describe one -- `lang`,
   * `file.ts`, `/docs/target`, `string` -- are not here: they are examples of
   * what gets typed, and translating them would be translating the answer.
   */
  nodes: {
    addItem: 'Add item',
    removeItem: 'Remove item',
    removeAccordions: 'Remove accordions',
    question: 'Question',
    removeCallout: 'Remove callout',
    calloutTitle: 'Title (optional)',
    addCard: 'Add card',
    removeCards: 'Remove cards',
    removeCard: 'Remove card',
    cardTitle: 'Card title',
    cardDescription: 'Description (optional)',
    filename: 'filename (optional)',
    fenceMeta: 'Extra code fence meta, preserved on save',
    removeCodeBlock: 'Remove code block',
    addFile: 'Add file',
    addFolder: 'Add folder',
    addFileHere: 'Add file here',
    addFolderHere: 'Add folder here',
    removeFiles: 'Remove file tree',
    removeFolder: 'Remove folder',
    removeFile: 'Remove file',
    removeBlock: 'Remove block',
    inlineMdx: 'Inline MDX: click to edit',
    addStep: 'Add step',
    removeSteps: 'Remove steps',
    removeStep: 'Remove step',
    addTab: 'Add tab',
    removeTabs: 'Remove tabs',
    removeTab: 'Remove this tab',
    addProperty: 'Add property',
    removeProperty: 'Remove property',
    removeTypeTable: 'Remove type table',
    propertyDescription: 'What it does',
  },

  /** The sign-in, no-access and editor-off screens. */
  auth: {
    signInTitle: 'Sign in to edit',
    continueWithDiscord: 'Continue with Discord',
    signInFailed: 'Could not start the Discord sign-in.',
    or: 'or',
    tokenLabel: 'Editor token',
    tokenPlaceholder: 'Paste your token',
    showToken: 'Show the token',
    hideToken: 'Hide the token',
    signInWithToken: 'Sign in',
    tokenInvalid: 'That token is not valid.',
    tokenScope:
      'The token is checked once; the browser then keeps a sign-in for 30 days. Ask whoever runs this site for one.',
    scope:
      'The editor reads your membership and roles in one Discord server. It cannot see your other servers, your messages, or anything else.',
    backToDocs: 'Back to the docs',
    /** Who may edit, under the sign-in title and on the access-denied screen. */
    policy: {
      tokenOnly: 'Sign in with an editor token.',
      unprotected: 'No sign-in configured - the editor is unprotected.',
      disabled: 'No sign-in configured - the editor is disabled.',
      anyAccount: 'Any Discord account may sign in.',
      guildMembers: 'Members of the configured Discord server may edit.',
      guildRoles: (count: number) =>
        count === 1
          ? 'Server members holding the configured role may edit.'
          : `Server members holding one of the ${count} configured roles may edit.`,
      tokenToo: 'An editor token works too.',
    },
    deniedTitle: 'You do not have editor access',
    roles: (count: number) => `Your roles in that server (${count})`,
    signOut: 'Sign out',
    disabledTitle: 'The editor is turned off',
    disabledHint: (clientId: string, clientSecret: string, tokens: string) =>
      `Set ${clientId} and ${clientSecret} for Discord sign-in, or ${tokens} for token sign-in. Or run the site locally with pnpm dev.`,
  },

  /** The Publication settings panel, grouped by the tab each string is on. */
  settings: {
    title: 'Publication settings',
    sections: 'Settings sections',
    close: 'Close',
    save: 'Save settings',
    saved: 'Saved',
    unsaved: 'Unsaved changes',
    unsavedTitle: 'Unsaved settings',
    unsavedMessage: 'The settings have changes that have not been saved. Discard them?',
    discard: 'Discard',

    tabs: {
      site: 'Site',
      home: 'Home page',
      navbar: 'Navbar',
      footer: 'Footer',
      pages: 'Pages',
      languages: 'Languages',
      integrations: 'Integrations',
      import: 'Magic Import',
      backup: 'Export & import',
      access: 'Access',
      maintenance: 'Maintenance',
      publishing: 'Publishing',
      ai: 'AI (MCP)',
    },

    access: {
      title: 'Discord roles',
      hint: 'The roles a page or a folder can be restricted to. Give each a name to recognise it by; the ID is what is checked.',
      namePlaceholder: 'Members',
      idPlaceholder: 'Role ID',
      idHint:
        'In Discord, with Developer Mode on: Server Settings > Roles > right-click a role > Copy Role ID.',
      invalidId: 'A role ID is a long number, 17 to 20 digits.',
      add: 'Add role',
      remove: 'Remove role',
      note: 'A role with no valid ID is dropped when saved. Removing a role here does not open the pages restricted to it.',
      howTitle: 'Restricting a page or a folder',
      how: 'In the page tree, point at a page or a folder and click the lock. A restricted page is left out of the sidebar, the search and llms.txt for everyone else, and asks for a Discord sign-in when opened by its address. Uploaded images are not restricted.',
      notConfigured:
        'Discord sign-in with a server (DISCORD_GUILD_ID) is not set up here, so nobody can be shown to hold a role: restricted pages are visible to editors only.',
    },

    site: {
      title: 'Site',
      hint: 'Shown in the navbar, the tab title and search engines.',
      name: 'Name',
      namePlaceholder: 'My Docs',
      description: 'Description',
      descriptionPlaceholder: 'What these docs cover',
      browserTitle: 'Browser tab',
      browserTitleHint: 'Shown in the tab and on bookmarks. Empty uses the name.',
      url: 'URL',
      urlHint: 'Used for canonical links and social previews.',
      favicon: 'Favicon',
      faviconHint: 'SVG, PNG or ICO. Empty uses the bundled mark.',
      faviconUpload: 'Upload',
      faviconUploading: 'Uploading…',
      faviconRemove: 'Use the default',
      faviconFailed: 'That icon could not be uploaded.',
      logo: 'Logo',
      logoHint: 'Shown in the navbar and the footer. Empty uses the bundled mark.',
      logoFailed: 'That logo could not be uploaded.',
      showName: 'Site name beside the logo',
      showNameHint: 'Turn off when the logo already spells the name out.',
      social: 'Link preview',
      socialHint:
        'What Discord, Slack and the rest show under a pasted link to the home page. Docs pages draw their own card, from their title and folder.',
      socialImage: 'Image',
      socialImageHint:
        'PNG or JPG, 1200 × 630. Empty draws a card from the title and description.',
      socialImageFailed: 'That image could not be uploaded.',
      socialTitle: 'Title',
      socialDescription: 'Description',
      socialPreview: 'Preview',
      socialPreviewHint: 'The card as last saved. Apps keep a preview for a while after it changes.',
      home: 'Home page',
      homeHint: 'What the address / does.',
      docsAtRoot: 'Documentation without /docs',
      docsAtRootHint:
        'Pages answer at /guides/intro instead of /docs/guides/intro, and the docs index becomes the front page. The old /docs addresses redirect.',
      docsAtRootNote:
        'Top-level folders named editor, api or og cannot be reached this way.',
      keepHome: 'Keep the home page',
      keepHomeHint:
        'The address / stays the home page instead of becoming the docs index, which gets the address below.',
      indexSlug: 'Docs index address',
      indexSlugHint: (path: string) =>
        `The first page of the documentation answers at ${path}. /docs redirects there.`,
      homeRedirect: 'Redirect / to',
      homeRedirectHint:
        'A path such as /docs, or a full URL. Empty shows the home page with the sections.',
      startUrl: 'Start button',
      startUrlHint: 'Where the home page\'s main button leads. Empty uses /docs.',
      theme: 'Theme',
      accent: 'Accent',
      accentHint: 'Any CSS colour. The text drawn on it is paired automatically for contrast.',
      darkMode: 'Dark mode',
      darkModeHint:
        'Which palette dark mode draws. Light mode is the same either way, and the accent above is kept whichever is chosen.',
      darkPresets: {
        default: {
          label: 'This site',
          hint: 'The neutral near-black the site has always used.',
        },
        graphite: {
          label: 'Graphite',
          hint: 'One flat grey for the page, the sidebar and the cards, told apart by hairlines, in the manner of GitBook.',
        },
      },
    },

    home: {
      replaced:
        'The documentation is served without /docs, so its index is the front page and there is no home page to configure.',
      redirected: 'The address / is redirected, so the home page below is not shown to anyone.',
      buttons: 'Buttons',
      startLabel: 'Start button label',
      browseAllLabel: '"Browse all" link',
      articleLabel: 'Article, one',
      articleLabelHint: 'After the count under a card: "1 article".',
      articlesLabel: 'Articles, any other count',
      articlesLabelHint: '"3 articles".',
      recentHeading: 'Recent pages heading',
      recentHint: 'Line under it',
      helpUrl: 'Help button link',
      helpUrlHint:
        'The first button of the closing panel. Empty uses the GitHub repository from the Navbar tab.',
      helpLabel: 'Help button label',
      helpHeading: 'Closing panel heading',
      helpBody: 'Closing panel body',
      helpActionUrl: 'Closing panel second button link',
      helpActionUrlHint: 'Empty reuses the start button link above.',
      helpActionLabel: 'Closing panel second button label',
      helpActionLabelHint: 'Empty reuses the start button label.',
      sections: 'Sections',
      sectionsHint: 'What the home page shows, top to bottom.',
      popular: 'Shortcuts under the search',
      popularHint: 'A few page links below the hero.',
      cards: 'Documentation sections',
      cardsHint: 'A band of cards per top-level folder.',
      foldersOnly: 'Top-level folders only',
      folderDescriptionPlaceholder: 'Description on the card (optional)',
      folderDescriptionHint:
        'The description is the line under each folder on its card. It is saved as soon as you leave the field, not by the Save button.',
      foldersOnlyHint:
        'One card per top-level folder in a single band, instead of a band per folder with a card for everything inside it.',
      rootSection: 'Loose pages',
      recent: 'Recently updated',
      help: 'Closing panel',
      helpHint: 'The "can\'t find what you need?" box with the two buttons.',
      css: 'Custom CSS',
      cssHint:
        'Loaded after the site\'s own styles, on the home page only. The page is #home; its parts are #home-hero, .home-section, #home-recent and #home-help.',
    },

    navbar: {
      title: 'Navbar',
      hint: 'The bar across the top of every page.',
      sectionLinks: 'Section links',
      sectionLinksHint: 'A link per top-level folder in content/docs, up to four.',
      search: 'Search',
      searchHint: 'The search field and its Ctrl/Cmd + K shortcut.',
      searchLabel: 'Search label',
      searchEmpty: 'No results text',
      themeToggle: 'Theme toggle',
      editorLink: 'Editor link',
      editorLinkHint:
        'Links to /editor in the navbar and the footer. The route stays reachable either way.',
      github: 'GitHub',
      repositoryUrl: 'Repository URL',
      repositoryUrlHint: 'Shown as a button at the end of the navbar.',
      customLinks: 'Custom links',
      customLinksHint:
        'A path on this site or a full URL to another one. Links follow the section links; buttons sit where chosen below.',
      buttonSide: 'Buttons',
      buttonSideHint: 'Where the button links sit on a wide screen. On a phone they are in the menu either way.',
      buttonSides: {
        start: 'Beside the site name',
        end: 'At the end of the bar',
      },
      css: 'Custom CSS',
      cssHint:
        'Loaded after the site\'s own styles, so it overrides them. The bar is #nd-nav on the home page and #nd-subnav on docs pages; the logo is .site-logo and a button link is .nav-button.',
    },

    footer: {
      title: 'Footer',
      show: 'Show the footer',
      showOnDocs: 'On documentation pages too',
      showOnDocsHint: 'Off keeps the footer on the home page and the 404 only.',
      tagline: 'Tagline',
      taglineHint: 'Under the logo. Empty uses the site description.',
      copyright: 'Copyright',
      copyrightHint: (fallback: string) => `Empty uses "${fallback}"`,
      showCredit: 'Credit line',
      showCreditHint: 'The line opposite the copyright, "Built with Fumadocs" by default.',
      credit: 'Credit text',
      creditHint:
        'Empty uses "Built with Fumadocs". Write {heart} where a heart should be drawn: grey, and the accent colour on hover.',
      creditHeart: 'Insert heart',
      creditPlaceholder: 'Built with Fumadocs',
      creditUrl: 'Credit link',
      creditUrlHint: 'Where the text above leads. Empty leaves it as plain text.',
      columns: 'Columns',
      docsSections: 'Docs sections',
      docsSectionsHint: 'A column per top-level folder, with its pages.',
      resources: 'Resources',
      resourcesHint: 'Editor, llms.txt and llms-full.txt.',
      customColumn: 'Custom column',
      customColumnHint: 'Only appears once it has a link.',
      heading: 'Heading',
      css: 'Custom CSS',
      cssHint:
        'Loaded after the site\'s own styles, so it overrides them. The footer is #site-footer.',
    },

    pages: {
      title: 'Page actions',
      hint: 'The buttons under the title of every docs page.',
      copyMarkdown: 'Copy Markdown',
      copyMarkdownHint: "Copies the page's source for pasting into a chat or an issue.",
      openWith: 'Open with',
      openWithHint:
        'View as Markdown, open in an AI chat, and Edit on GitHub when a repository is set.',
      note: 'Reading time and the last-updated date stay on the page either way.',
      sidebar: 'Sidebar',
      images: 'Pictures',
      imagesHint: 'The pictures in a docs page.',
      zoomImages: 'Open pictures in a viewer',
      zoomImagesHint:
        'A click opens the picture with zoom, its caption and the other pictures of the page. A picture inside a link stays a link.',
      sidebarHint: 'The list of pages beside every docs page.',
      openFolders: 'Every folder open',
      openFoldersHint:
        'The whole tree is in view from the start. Off, only the folder of the page being read opens, and the rest open on a click.',
      notFound: '404 page',
      notFoundHint: 'Shown for an address that matches no page.',
      notFoundCss: 'Custom CSS',
      notFoundCssHint:
        'Loaded after the site\'s own styles, on the 404 page only. The page is #not-found.',
    },

    languages: {
      title: 'Languages',
      hint: 'A page is translated by saving it beside the original: guides/intro.pt-br.mdx next to guides/intro.mdx.',
      publishMore: 'Publish more than one language',
      publishMoreHint:
        'Off, the site is served in the main language only and every URL stays as it is.',
      list: 'Languages of the site',
      listHint:
        'The main language answers on the bare URLs, /docs/intro; every other one under its code, /pt-br/docs/intro.',
      mainBadge: 'Main',
      makeMain: 'Make main',
      published: 'Published',
      alwaysOn: 'Always published',
      notEnabled: 'Only the main language is served until more than one is published, above.',
      texts: 'Texts',
      textsHint:
        'The words readers meet around the content, written per language. An empty field uses the built-in wording in that language, shown greyed out in it.',
      editing: 'Language to edit',
      filled: (count: number, total: number) => `${count} of ${total} written`,
      groups: {
        home: {
          title: 'Home page',
          hint: 'The main button of the hero, and the closing panel with its two buttons.',
        },
        sections: {
          title: 'Sections and recent pages',
          hint: 'The words around the cards of each section and the recently updated pages.',
        },
        search: {
          title: 'Search',
          hint: "On the navbar's button, in the search dialog, and on the search buttons of the home page and the 404.",
        },
        maintenance: {
          title: 'Maintenance notice',
          hint: 'Shown in place of the site while maintenance mode is on.',
        },
      },
      textsLink: {
        home: 'Texts of the buttons and the closing panel',
        sections: 'Texts of the sections and recent pages',
        search: 'Texts of the search',
        maintenance: 'Heading and message of the notice',
      },
      textsLinkHint: 'Written per language, in the Languages tab',
      howItWorks: 'How it works',
      fallbackNote:
        'A page with no translation falls back to the main language rather than 404ing, so turning a language on never breaks a link.',
      mainNote:
        'The main language is the one whose files have no suffix (intro.mdx). Changing it changes which files are read as which language, so rename the pages along with it.',
      interfaceNote:
        'A language added here has its own pages and its own folder titles; the interface of the site (search, "On this page") is in English for it, as only English and Portuguese have that text built in.',
      add: 'Add a language',
      addHint: 'Its code is its URL prefix and its file suffix: es gives /es/docs/intro and intro.es.mdx.',
      code: 'Code',
      name: 'Name',
      namePlaceholder: 'Name, e.g. Español',
      addButton: 'Add',
      invalidCode: 'Lower case letters, then optionally a dash and a region: es, fr, pt-pt, zh-hans.',
      takenCode: 'That language is already here.',
      remove: (language: string) => `Remove ${language}`,
      removeHint:
        'Its pages stay on disk; they are simply no longer published until the language is added back.',
    },

    integrations: {
      intro:
        'Loaded on the published site only, never in the editor, so editing is not counted as a visit. Each service stays off until its ID is filled in.',
      on: 'On',
      off: 'Off',
      invalidId: 'Not a valid ID, so it will not be saved.',
      invalidUrl: 'Use an https:// address, or a path on this site.',
      analytics: 'Analytics',
      analyticsHint: 'A page view is sent when a page opens and after every navigation.',
      umamiWebsiteId: 'Website ID',
      umamiWebsiteIdHint: 'In Umami: Settings, Websites, Edit. The ID under the name.',
      umamiScriptUrl: 'Tracker script',
      umamiScriptUrlHint: 'Umami Cloud as it is. For a self-hosted Umami, its script.js.',
      gaId: 'Measurement ID',
      gaIdHint: 'In Google Analytics: Admin, Data streams. The ID that starts with G-.',
      trackPrivate: 'Count restricted pages and drafts',
      trackPrivateHint:
        'Off, a page only some roles may read, or a draft being previewed, sends no page view, so its address stays on this site.',
      chat: 'Chat',
      chatHint: 'A support chat in the corner of every published page.',
      intercomAppId: 'App ID',
      intercomAppIdHint: 'In Intercom: Settings, Installation. The app_id in the snippet.',
      intercomRegion: 'Data hosted in',
      regions: { us: 'the United States', eu: 'Europe', au: 'Australia' },
      crispWebsiteId: 'Website ID',
      crispWebsiteIdHint: 'In Crisp: Settings, Website settings, Setup instructions. The website ID.',
      custom: 'Custom code',
      customHint: 'For a service not listed here: its snippet, as the service gives it.',
      customHead: 'In <head>',
      customHeadHint: 'Added once per visit, after the page has loaded. Scripts in it run.',
      customBody: 'At the end of <body>',
      customBodyHint: 'The same, at the end of the page.',
      customWarning:
        'This runs as JavaScript for every visitor, so paste only code from services you trust. An AI key cannot change it: only someone in this editor can.',
      consent:
        'Intercom, Crisp and Google Analytics set cookies, which in the EU usually call for a consent banner, and the site has none. Umami sets no cookies.',
    },

    ai: {
      title: 'AI (MCP)',
      hint: 'Lets an AI client, such as Claude Code, Claude Desktop or Cursor, read and edit this site through the Model Context Protocol, with the same safeguards as the editor: every page it overwrites keeps a version, and MDX that would break a page is refused.',
      on: 'On: a client with one of the keys below can connect.',
      off: 'Off: there is no key, so the endpoint answers no one.',
      fromEnv: 'FUMAWEB_MCP_TOKEN is also set on the server: one more key, with full access, managed there and not shown here.',
      keys: 'API keys',
      keysHint: 'Give each client its own key, allowed only what it needs. A key can be changed or deleted without touching the others.',
      noKeys: 'No keys yet.',
      newKey: 'New key',
      defaultName: (count: number) => `Key ${count}`,
      name: 'Name',
      namePlaceholder: 'Claude Code on my laptop',
      access: 'What it may do',
      presets: {
        read: 'Read only',
        edit: 'Edit',
        full: 'Full access',
      },
      presetHints: {
        read: 'Reads the public pages and the settings, changes nothing.',
        edit: 'Reads, creates, edits and moves the public pages. Does not delete, change settings or publish.',
        full: 'Everything the editor can do, private pages and drafts included.',
      },
      custom: 'Custom',
      groups: {
        pages: 'Pages and folders',
        settings: 'Site settings',
        github: 'GitHub',
      },
      permissions: {
        'pages:read': { label: 'Read', hint: 'List, read and search the public pages, and read folder settings.' },
        'pages:private': {
          label: 'Private pages and drafts',
          hint: 'Pages and folders restricted to Discord roles, and drafts: read with their own tools, so a client can offer them apart from the public ones, and changed with the other tools. Without it the key cannot see or touch them, or make anything private.',
        },
        'pages:create': { label: 'Create', hint: 'New pages, folders and translations.' },
        'pages:edit': { label: 'Edit', hint: 'Rewrite pages, and folder settings: title, order, roles.' },
        'pages:move': { label: 'Move and rename', hint: 'Pages and folders.' },
        'pages:delete': { label: 'Delete', hint: 'Pages. Their last state stays in the page history.' },
        'settings:read': { label: 'Read', hint: 'Site name, home page, navbar, footer, languages, publishing.' },
        'settings:edit': { label: 'Change', hint: 'Any of the settings.' },
        'github:read': { label: 'Compare', hint: 'What differs between this site and the repository.' },
        'github:pull': { label: 'Update from GitHub', hint: 'Bring down what changed there.' },
        'github:publish': { label: 'Publish', hint: 'Commit every change made here, from anyone, in one commit.' },
      },
      tools: 'Tools',
      folders: 'Where',
      allFolders: 'The whole site',
      someFolders: 'Only some folders',
      foldersHint: 'Page tools see and change only what is inside these folders. Settings and GitHub always act on the whole site. A folder that is moved or renamed has to be chosen again.',
      noFolders: 'There are no folders yet.',
      missingFolder: 'no longer exists',
      choosePermission: 'Choose at least one permission.',
      chooseFolder: 'Choose at least one folder, or the whole site.',
      create: 'Create key',
      save: 'Save',
      cancel: 'Cancel',
      edit: 'Edit',
      connectKey: 'Connect',
      delete: 'Delete key',
      deleteConfirm: (name: string) => `Clients using "${name}" are refused from now on. This cannot be undone.`,
      regenerate: 'New token',
      regenerateConfirm: 'The current token stops working at once, and every client using it has to be given the new one. What the key may do stays the same.',
      wholeSite: 'whole site',
      created: (when: string) => `created ${when}`,
      lastUsed: (when: string) => `used ${when}`,
      neverUsed: 'never used',
      justNow: 'just now',
      token: 'Token',
      tokenHint: 'Anyone with it can do what this key allows. It is kept in .data/ on the server, never in the settings file.',
      show: 'Show',
      hide: 'Hide',
      copy: 'Copy',
      copied: 'Copied',
      connect: 'Connect a client',
      connectHint: 'Paste one of these into the AI client.',
      claudeCode: 'Claude Code',
      jsonConfig: 'JSON config (Claude Desktop, Cursor, ...)',
      offered: 'Tools it is offered',
      offeredHint: 'The client asks before each change, unless told not to.',
    },

    backup: {
      exportTitle: 'Export',
      exportHint:
        'Download the whole site as one zip: every page, the uploaded images and the settings. Keep it as a backup, or import it into another copy of this site.',
      exportButton: 'Download the export',
      importTitle: 'Import',
      importHint:
        'Read a zip exported from this site, or from another copy of it, back in. Pages and images are added to what is already here.',
      choose: 'Choose a zip file',
      overwrite: 'Replace what is already here',
      overwriteHint:
        'A page or image with the same path is overwritten. Off, it is left as it is and only what is missing is added.',
      settings: 'Import the settings too',
      settingsHint:
        'Replaces every setting in this panel with the ones in the file. The editor reloads afterwards.',
      importButton: 'Import',
      importing: 'Importing...',
      done: (pages: number, assets: number) =>
        `Imported ${pages} ${pages === 1 ? 'file' : 'files'} of pages and ${assets} ${assets === 1 ? 'image' : 'images'}.`,
      skipped: (count: number) =>
        `${count} already here and left as ${count === 1 ? 'it was' : 'they were'}.`,
      ignored: (count: number) =>
        `${count} ${count === 1 ? 'file' : 'files'} in the archive ${count === 1 ? 'is' : 'are'} not part of a site and ${count === 1 ? 'was' : 'were'} ignored.`,
      settingsDone: 'The settings were replaced. Reloading...',
      unsaved: 'Save or discard the changes in this panel before importing settings.',
    },

    import: {
      title: 'Magic Import',
      hint: 'Read another documentation site and write its pages into this one as MDX.',
      address: 'Wiki address',
      addressHint: 'The site, or its llms.txt directly.',
      presets: 'Or start from one of these',
      preview: 'Preview',
      previewing: 'Reading the index…',
      requirement:
        'The wiki has to publish an llms.txt — the index of every page and its Markdown source. GitBook and Mintlify both do.',

      found: (pages: number) =>
        `${pages} ${pages === 1 ? 'page' : 'pages'} found`,
      truncated: (count: number) => `${count} more are listed but will not be imported.`,
      noPages: 'That index lists no pages this editor can place.',

      where: 'Where the pages land',
      destination: 'Import into',
      destinationRoot: 'The top level',
      destinationHint: 'A folder keeps the imported wiki separate from what is already here.',
      sourceLocale: 'Unprefixed pages are written in',
      sourceLocaleHint:
        'Pages under a /en/ style prefix use that language. This says what the rest are, which cannot be read from their addresses.',
      overwrite: 'Replace pages that already exist',
      overwriteHint:
        'Off, a page already in the tree is left alone. On, the version it replaces is kept in that page’s history.',

      selectAll: 'Select all',
      selectNone: 'Select none',
      selected: (count: number) => `${count} selected`,
      existsBadge: 'exists',
      noSection: 'Ungrouped',

      run: (count: number) =>
        `Import ${count} ${count === 1 ? 'page' : 'pages'}`,
      running: 'Importing…',
      runNone: 'Select at least one page.',

      done: 'Import finished',
      imported: (count: number) =>
        `${count} ${count === 1 ? 'page' : 'pages'} written`,
      skipped: (count: number) => `${count} already there, left alone`,
      failed: (count: number) => `${count} could not be imported`,
      foldersWritten: (count: number) =>
        `${count} meta.json ${count === 1 ? 'file' : 'files'} written for the new folders`,
      afterNote:
        'Imported pages are drafts of nobody: they publish like any other page. Check a few before publishing — a converted page is a best effort, not a copy.',
    },

    maintenance: {
      title: 'Maintenance mode',
      replace: 'Replace the site with a notice',
      replaceHint: 'Anyone who may use the editor still sees the real pages, with a reminder bar.',
      heading: 'Heading',
      message: 'Message',
      warning:
        'Maintenance is on. The pages are also marked noindex while it lasts. In a production build the setting is read at build time, so a deployed site needs rebuilding; the dev server picks it up at once.',
      css: 'Custom CSS',
      cssHint:
        'Loaded after the site\'s own styles, on the maintenance notice only. The notice is #maintenance-screen.',
    },

    publishing: {
      drafts: 'Drafts',
      publishDrafts: 'Publish drafts',
      publishDraftsHint:
        'Off: drafts are excluded from the site, its search index and its sitemap. Restart the dev server after changing this.',
      repository: 'Repository',
      repositoryHint: 'Powers the Edit on GitHub link on each page, and is where GitHub mode publishes.',
      mode: 'Where changes go',
      modeHint: 'Whether saving in the editor is enough, or the repository is where the site lives.',
      modes: { local: 'On this server', github: 'To GitHub' },
      modeHints: {
        local: 'The site is served from the files the editor saves, so a save is live at once.',
        github:
          'The site is built from the repository. Saving keeps the work here; the GitHub button in the editor sends it, in one commit.',
      },
      tokenNote:
        'The server needs GITHUB_TOKEN in its environment: a fine-grained token for this repository with read and write access to Contents. It is never stored in these settings.',
    },

    links: {
      label: 'Label',
      remove: 'Remove link',
      add: 'Add link',
      note: 'A link with an empty label or URL is dropped when saved.',
      style: 'Style',
      styles: {
        link: 'Link',
        outline: 'Outlined button',
        solid: 'Filled button',
      },
      color: 'Button colour',
      colorPlaceholder: 'Accent',
    },
  },
} as const;

/**
 * The shape every language has to provide.
 *
 * `as const` above gives each English string its own literal type, which
 * would make "Criar" an error rather than a translation. This widens the
 * values back to `string` while keeping the keys exact, so a missing key is
 * still caught and a different word is not.
 *
 * It recurses, so an area can be grouped further -- `settings` is grouped by
 * the tab each string appears on, which is the only way seventy-odd of them
 * stay findable.
 */
type Widen<T> = T extends (...args: infer Args) => string
  ? (...args: Args) => string
  : T extends string
    ? string
    : { [Key in keyof T]: Widen<T[Key]> };

type Strings = Widen<typeof en>;

const ptBr: Strings = {
  home: {
    searchPlaceholder: 'Buscar',
    popular: 'Páginas populares',
    docsTitle: 'Documentação',
    browseAll: 'Ver tudo',
    articles: (count: number) => `${count} ${count === 1 ? 'artigo' : 'artigos'}`,
    recentHeading: 'Atualizado recentemente',
    recentHint: 'As últimas mudanças em todas as seções.',
    ctaHeading: 'Não encontrou o que procurava?',
    ctaBody: 'Comece pelo índice da documentação, onde todas as seções e páginas estão listadas.',
    ctaIssue: 'Abrir uma issue',
    ctaStart: 'Começar aqui',
  },

  footer: {
    resources: 'Recursos',
    editor: 'Editor',
    builtWith: 'Feito com',
  },

  page: {
    readingTime: (minutes: number) => `${minutes} min de leitura`,
    updated: 'Atualizado em',
  },

  notFound: {
    title: 'Página não encontrada',
    heading: 'Esta página não está aqui',
    body: 'O endereço pode estar digitado errado, ou a página pode ter sido renomeada, movida ou removida depois que o link foi criado.',
    requested: 'Você pediu',
    ctaHome: 'Voltar para a página inicial',
    sections: 'Ou comece por uma seção',
  },

  maintenance: {
    barNotice:
      'O modo de manutenção está ligado. Os visitantes veem um aviso no lugar do site; você vê o site porque pode editar.',
    barAction: 'Desligue em Configurações',
    title: 'Já voltamos',
    message: 'A documentação está brevemente fora do ar para manutenção. Volte daqui a pouco.',
  },

  access: {
    title: 'Esta página é restrita',
    signInMessage: 'Entre com o Discord para vê-la, se os seus cargos no servidor derem acesso.',
    signIn: 'Continuar com o Discord',
    signInFailed: 'Não foi possível iniciar o login com o Discord.',
    deniedMessage: 'Os seus cargos no Discord não dão acesso a esta página.',
    editorsOnly: 'Só os editores deste site podem abri-la.',
    signedInAs: (name: string) => `Conectado como ${name}.`,
    signOut: 'Sair',
    navSignIn: 'Entrar com o Discord',
    navSignOut: (name: string) => `Sair (${name})`,
  },

  editor: {
    pages: 'Páginas',
    newPage: 'Nova página',
    newFolder: 'Nova pasta',
    reorderHint: 'Arraste para reordenar (gravada em meta.json).',
    noPages: 'Nenhuma página ainda.',
    search: 'Buscar ou executar um comando',
    save: 'Salvar',
    saving: 'Salvando…',
    saved: 'Salvo',
    unsaved: 'Não salvo',
    publish: 'Publicar',
    unpublish: 'Despublicar',
    view: 'Ver',
    mdx: 'MDX',
    history: 'Histórico da página',
    settings: 'Configurações de publicação',
    autosaveOn: 'Salvamento automático ligado',
    autosaveOff: 'Salvamento automático desligado',
    words: (count: number) => `${count.toLocaleString('pt-BR')} palavras`,
    minRead: (minutes: number) => `${minutes} min de leitura`,
    rename: 'Renomear',
    folderIcon: 'Ícone e descrição',
    folderIconHint: 'Aparece ao lado da pasta na barra lateral e no cartão dela na página inicial.',
    folderDescription: 'Descrição',
    folderDescriptionHint: 'Uma linha por baixo do nome da pasta no cartão dela na página inicial. Deixe vazio para não mostrar.',
    folderDescriptionSave: 'Salvar descrição',
    folderDescriptionSaved: 'Salvo',
    duplicate: 'Duplicar',
    delete: 'Excluir',
    cancel: 'Cancelar',
    close: 'Fechar',
    create: 'Criar',
    restore: 'Restaurar',
    name: 'Nome',
    pressKey: 'Pressione',
    blocksHint: 'para blocos',
    linkHint: 'para um link de página',
    headingPlaceholder: 'Título',
    writePlaceholder: "Escreva, ou pressione '/' para blocos",
    draft: 'Rascunho',
    draftBadgeHint: 'Rascunho: fica fora do site publicado',

    access: {
      action: 'Quem pode ver',
      title: (name: string) => `Quem pode ver “${name}”`,
      pageHint:
        'Marque os cargos do Discord que podem ler esta página; basta ter um deles. Sem nenhum marcado, todos podem ler.',
      folderHint:
        'Marque os cargos do Discord que podem ler o que está nesta pasta; basta ter um deles. Sem nenhum marcado, todos podem.',
      editorsNote: 'Quem pode usar o editor sempre vê tudo.',
      translationNote: 'Definido uma vez para a página: vale para todas as traduções dela.',
      noRoles: 'Ainda não há cargos para escolher. Adicione-os em Configurações > Acesso.',
      unknownRole: (id: string) => `Cargo desconhecido ${id}`,
      everyone: 'Todos',
      restrictedTo: (names: string) => `Restrito a: ${names}`,
    },
    publishHint: 'Tirar a marca de rascunho para esta página aparecer no site',
    unpublishHint: 'Marcar como rascunho e esconder do site',
    viewHint: 'Abrir a página publicada',
    showMdx: 'Mostrar a saída MDX',
    hideMdx: 'Esconder a saída MDX',
    local: 'Local',
    signOut: 'Sair',
    starting: 'Iniciando o editor…',
    pickPage: 'Escolha uma página à esquerda, ou crie uma nova.',
    dismiss: 'Dispensar',
    loading: 'Carregando…',
    noPagesHint: 'Nenhuma página ainda. Crie uma acima.',
    autosaveOnHint:
      'O salvamento automático está ligado: as mudanças são gravadas 1,5s depois que você para de digitar',
    autosaveOffHint: 'O salvamento automático está desligado: salve com Ctrl/Cmd + S',
    newPageRoot: 'Nova página na raiz',
    newFolderRoot: 'Nova pasta na raiz',
    renameRoot: 'Renomear a documentação',
    renameRootHint: 'O nome mostrado para a documentação na navbar, na página inicial e no rodapé.',
    newPageHere: 'Nova página aqui',
    newFolderHere: 'Nova pasta aqui',
    nameInside: (folder: string) => `Nome, dentro de ${folder}`,
    addTranslation: (language: string) => `Traduzir para ${language}`,
    renameFolderInLanguage: (language: string, dir: string) =>
      `Só muda o título em ${language}. O endereço continua ${dir}.`,
    languageGroupHint: (language: string) =>
      `Páginas escritas em ${language}. Renomear ou mover uma página aqui leva as traduções junto.`,
    collapse: 'Recolher',
    expand: 'Expandir',
    deleteFolder: (name: string) => `a pasta “${name}” e tudo que há nela`,
    deletePage: (title: string) => `“${title}”`,
    deleteMessage: (what: string) => `Excluir ${what}? Isso não pode ser desfeito.`,
    unsavedTitle: 'Mudanças não salvas',
    unsavedMessage: 'Esta página tem mudanças que não foram salvas. Descartar?',
    discard: 'Descartar',
    confirm: 'Confirmar',
    ok: 'OK',
    somethingWrong: 'Algo deu errado.',
    iconsFailed: 'Não foi possível carregar os ícones.',
    unprotected: (clientId: string, clientSecret: string, tokens: string) =>
      `Nenhum login está configurado, então qualquer pessoa que chegar a esta página pode editar a documentação. Defina ${clientId} e ${clientSecret} para o Discord, ou ${tokens} para tokens, para exigir login.`,
    pickIcon: 'Escolher um ícone',
    searchIcons: 'Buscar ícones...',
    removeIcon: 'Remover ícone',
    noIconMatch: (query: string) => `Nenhum ícone corresponde a “${query}”.`,
    iconsShown: (shown: number, total: number) =>
      `${shown} de ${total.toLocaleString('pt-BR')} — continue digitando para afinar a busca.`,

    frontmatter: {
      titlePlaceholder: 'Título da página',
      untitled: (name: string) => `${name} (do nome do arquivo)`,
      descriptionPlaceholder: 'Descrição curta, mostrada sob o título e na busca',
      iconHint: 'Aparece ao lado da página na barra lateral',
      fullHint: 'Esconder o índice e usar a largura toda',
      draftHint: 'Manter esta página fora do site publicado',
      rolesHint: 'Cargos do Discord que podem ler a página. Nenhum: todos',
      otherKeys: 'Outras chaves, preservadas exatamente como foram escritas:',
    },
  },

  history: {
    justNow: 'agora mesmo',
    reasonSave: 'antes de salvar',
    reasonRestore: 'antes de restaurar',
    reasonDelete: 'antes de excluir',
    empty: 'Nenhuma versão ainda. Uma é guardada cada vez que a página é salva com mudanças.',
    pick: 'Escolha uma versão.',
    noChange: 'Restaurar esta versão não mudaria nada.',
    would: 'Restaurar esta versão iria:',
    bringBack: (lines: number) => `trazer de volta ${lines} linha${lines === 1 ? '' : 's'}`,
    drop: (lines: number) => `descartar ${lines} linha${lines === 1 ? '' : 's'}`,
    unchanged: (lines: number) => `${lines} linha${lines === 1 ? '' : 's'} sem mudança`,
    undoNote: 'Restaurar mantém a versão atual, então dá para voltar atrás.',
    confirmTitle: 'Restaurar esta versão',
    confirmMessage: (when: string) =>
      `A página volta a como estava ${when}. A versão atual é guardada, então dá para voltar.`,
    confirmFallback: 'naquele momento',
    loadFailed: 'Não foi possível carregar o histórico.',
    restoreFailed: 'Não foi possível restaurar.',
  },

  publish: {
    title: 'Publicação',
    subtitle: 'Todas as páginas, e se o site as mostra.',
    search: 'Filtrar por título ou caminho',
    all: 'Todas',
    publishedOnly: 'Publicadas',
    draftsOnly: 'Rascunhos',
    counts: (published: number, drafts: number) =>
      `${published} ${published === 1 ? 'publicada' : 'publicadas'} · ${drafts} ${drafts === 1 ? 'rascunho' : 'rascunhos'}`,
    statusPublished: 'Publicada',
    statusDraft: 'Rascunho',
    selectShown: 'Selecionar todas as páginas mostradas',
    selectRow: (title: string) => `Selecionar ${title}`,
    selected: (count: number) => `${count} ${count === 1 ? 'selecionada' : 'selecionadas'}`,
    pickSome: 'Marque as páginas para publicar ou despublicar.',
    publishSelected: 'Publicar',
    unpublishSelected: 'Despublicar',
    openPage: 'Abrir no editor',
    empty: 'Nenhuma página corresponde a isso.',
    noPages: 'Nenhuma página ainda. Crie uma na barra lateral.',
    confirmPublishTitle: 'Publicar estas páginas',
    confirmPublish: (count: number) =>
      `${count} ${count === 1 ? 'página vai aparecer' : 'páginas vão aparecer'} no site, na busca e no sitemap.`,
    confirmUnpublishTitle: 'Despublicar estas páginas',
    confirmUnpublish: (count: number) =>
      `${count} ${count === 1 ? 'página fica' : 'páginas ficam'} fora do site. Nada é excluído: continuam aqui, editáveis, marcadas como rascunho.`,
    done: (count: number) =>
      `${count} ${count === 1 ? 'página alterada' : 'páginas alteradas'}.`,
    noChange: 'Essas páginas já estavam nesse estado.',
    someFailed: (count: number) =>
      `Não foi possível alterar ${count} ${count === 1 ? 'página' : 'páginas'}.`,
    draftsIncludedNote:
      'Os rascunhos estão sendo incluídos no site, então despublicar não vai esconder nada enquanto isso não for desligado em Publicação, nas configurações.',
  },

  github: {
    title: 'Publicar no GitHub',
    subtitle: 'O repositório a partir do qual o site é construído.',
    button: 'GitHub',
    buttonHint: 'Enviar as alterações feitas aqui para o GitHub, num só commit',
    refresh: 'Verificar de novo',
    checking: 'A comparar com o GitHub…',
    missing: {
      mode: 'Publicar no GitHub está desligado. Ligue em Configurações > Publicação.',
      token: 'O servidor não tem GITHUB_TOKEN. Defina-o com um token fine-grained com leitura e escrita em Contents no repositório, e reinicie o servidor.',
      repository: 'Indique o repositório em Configurações > Publicação.',
    },
    neverSynced:
      'Esta cópia nunca foi sincronizada: tudo o que difere do GitHub aparece como alteração feita aqui. Confira a lista antes de publicar.',
    changes: (count: number) => (count === 1 ? '1 alteração feita aqui' : `${count} alterações feitas aqui`),
    noChanges: 'Nada para publicar: esta cópia e o GitHub estão iguais.',
    incoming: (count: number) => (count === 1 ? '1 alteração no GitHub' : `${count} alterações no GitHub`),
    incomingHint: 'Ainda não estão aqui. Publicar também as traz; Atualizar traz só elas.',
    conflicts: (count: number) =>
      count === 1 ? '1 ficheiro alterado dos dois lados' : `${count} ficheiros alterados dos dois lados`,
    conflictsHint: 'Nada é publicado até cada um ficar resolvido: manter a versão daqui, ou ficar com a do GitHub.',
    kinds: { added: 'Novo', modified: 'Alterado', deleted: 'Apagado' },
    message: 'Mensagem do commit',
    messagePlaceholder: 'Atualizar a documentação pelo editor',
    publish: 'Publicar no GitHub',
    pull: 'Atualizar do GitHub',
    keepMine: 'Manter a versão daqui',
    keepMineConfirm: 'Os ficheiros alterados dos dois lados são publicados como estão aqui, substituindo a versão do GitHub.',
    takeTheirs: 'Ficar com a do GitHub',
    takeTheirsConfirm: 'Os ficheiros alterados dos dois lados são substituídos aqui pela versão do GitHub. O que foi alterado aqui perde-se.',
    published: (count: number, commit: string) =>
      `${count === 1 ? '1 ficheiro publicado' : `${count} ficheiros publicados`} em ${commit}.`,
    nothingToPublish: 'Nada para publicar.',
    pulled: (count: number) => `${count === 1 ? '1 ficheiro trazido' : `${count} ficheiros trazidos`} do GitHub.`,
    nothingToPull: 'Nada de novo no GitHub.',
  },
  toolbar: {
    blockType: 'Tipo de bloco',
    paragraph: 'Parágrafo',
    heading: (level: number) => `Título ${level}`,
    bold: 'Negrito',
    italic: 'Itálico',
    strikethrough: 'Tachado',
    underline: 'Sublinhado (escreve <u>)',
    textColor: 'Cor do texto',
    underlineColor: 'Cor do sublinhado',
    highlight: 'Realçar (escreve <mark>)',
    highlightColor: 'Cor do realce',
    tableTools: 'Tabela',
    addRowAbove: 'Adicionar uma linha acima',
    addRowBelow: 'Adicionar uma linha abaixo',
    addColumnLeft: 'Adicionar uma coluna à esquerda',
    addColumnRight: 'Adicionar uma coluna à direita',
    deleteRow: 'Apagar a linha',
    deleteColumn: 'Apagar a coluna',
    headerRow: 'Ligar ou desligar a linha de cabeçalho',
    mergeCells: 'Juntar as células selecionadas',
    splitCell: 'Dividir a célula',
    cellAlignLeft: 'Alinhar as células à esquerda',
    cellAlignCenter: 'Centrar as células (numa tabela Markdown: a coluna toda)',
    cellAlignRight: 'Alinhar as células à direita (numa tabela Markdown: a coluna toda)',
    deleteTable: 'Apagar a tabela',
    customColor: 'Qualquer cor CSS',
    applyColor: 'Aplicar',
    removeColor: 'Remover a cor',
    alignLeft: 'Alinhar à esquerda',
    alignCenter: 'Centralizar',
    alignRight: 'Alinhar à direita',
    alignJustify: 'Justificar',
    inlineCode: 'Código em linha',
    link: 'Link',
    linkTarget: 'Destino',
    bulletList: 'Lista com marcadores',
    numberedList: 'Lista numerada',
    taskList: 'Lista de tarefas',
    quote: 'Citação',
    divider: 'Divisória',
    image: 'Inserir imagem',
    uploading: 'Enviando…',
    uploadFailed: 'Falha no envio',
    uploadFailedBody: 'Não foi possível enviar a imagem.',
  },

  blocks: {
    basic: 'Básico',
    components: 'Componentes',
    noMatch: 'Nenhum bloco corresponde.',
    noPage: 'Nenhuma página corresponde.',
    items: {
      text: { title: 'Texto', hint: 'Parágrafo simples' },
      h1: { title: 'Título 1', hint: '# Título de seção' },
      h2: { title: 'Título 2', hint: '## Subseção' },
      h3: { title: 'Título 3', hint: '### Título menor' },
      bulletList: { title: 'Lista com marcadores', hint: 'Lista não ordenada' },
      numberedList: { title: 'Lista numerada', hint: 'Lista ordenada' },
      taskList: { title: 'Lista de tarefas', hint: 'Caixas de seleção' },
      quote: { title: 'Citação', hint: 'Bloco de citação' },
      codeBlock: { title: 'Bloco de código', hint: 'Código cercado, com nome de arquivo' },
      divider: { title: 'Divisória', hint: 'Linha horizontal' },
      table: { title: 'Tabela', hint: '3x3 com linha de cabeçalho' },
      image: { title: 'Imagem', hint: 'Imagem em Markdown' },
      callout: { title: 'Callout', hint: 'Informação, aviso, erro, sucesso' },
      cards: { title: 'Cards', hint: 'Grade de cards com link' },
      tabs: { title: 'Tabs', hint: 'Painéis alternáveis' },
      steps: { title: 'Steps', hint: 'Passo a passo numerado' },
      accordions: { title: 'Accordions', hint: 'FAQ recolhível' },
      files: { title: 'Árvore de arquivos', hint: 'Estrutura do projeto' },
      typeTable: { title: 'Tabela de tipos', hint: 'Referência de propriedades da API' },
      rawMdx: { title: 'MDX bruto', hint: 'Saída de emergência para qualquer JSX' },
    },

    seeds: {
      firstCard: 'Primeiro card',
      secondCard: 'Segundo card',
      firstQuestion: 'Primeira pergunta',
      newQuestion: 'Nova pergunta',
      newCard: 'Novo card',
    },
  },

  mdx: {
    title: 'Saída MDX',
    lines: (count: number) => `${count} ${count === 1 ? 'linha' : 'linhas'}`,
    copy: 'Copiar MDX',
    failed: 'Não foi possível serializar este documento',
  },

  palette: {
    label: 'Paleta de comandos',
    placeholder: 'Ir para uma página, ou executar um comando…',
    empty: 'Nada corresponde a isso.',
    pages: 'Páginas',
    actions: 'Ações',
    save: 'Salvar página',
    saveHint: 'Ctrl/Cmd + S',
    publish: 'Publicar esta página',
    publishHint: 'Tirar o rascunho e salvar',
    unpublish: 'Marcar esta página como rascunho',
    unpublishHint: 'Esconder do site publicado',
    duplicate: 'Duplicar esta página',
    newPage: 'Nova página',
    autosaveOn: 'Ligar o salvamento automático',
    autosaveOff: 'Desligar o salvamento automático',
    settings: 'Configurações de publicação',
    settingsHint: 'Nome do site, navegação, rascunhos',
    publishing: 'Publicação: todas as páginas',
    publishingHint: 'Ver o que está publicado e mudar páginas em lote',
    view: 'Abrir a página publicada',
    signOut: 'Sair',
  },

  nodes: {
    addItem: 'Adicionar item',
    removeItem: 'Remover item',
    removeAccordions: 'Remover accordions',
    question: 'Pergunta',
    removeCallout: 'Remover callout',
    calloutTitle: 'Título (opcional)',
    addCard: 'Adicionar card',
    removeCards: 'Remover cards',
    removeCard: 'Remover card',
    cardTitle: 'Título do card',
    cardDescription: 'Descrição (opcional)',
    filename: 'nome do arquivo (opcional)',
    fenceMeta: 'Meta extra da cerca de código, preservada ao salvar',
    removeCodeBlock: 'Remover bloco de código',
    addFile: 'Adicionar arquivo',
    addFolder: 'Adicionar pasta',
    addFileHere: 'Adicionar arquivo aqui',
    addFolderHere: 'Adicionar pasta aqui',
    removeFiles: 'Remover árvore de arquivos',
    removeFolder: 'Remover pasta',
    removeFile: 'Remover arquivo',
    removeBlock: 'Remover bloco',
    inlineMdx: 'MDX em linha: clique para editar',
    addStep: 'Adicionar passo',
    removeSteps: 'Remover steps',
    removeStep: 'Remover passo',
    addTab: 'Adicionar aba',
    removeTabs: 'Remover tabs',
    removeTab: 'Remover esta aba',
    addProperty: 'Adicionar propriedade',
    removeProperty: 'Remover propriedade',
    removeTypeTable: 'Remover tabela de tipos',
    propertyDescription: 'O que ela faz',
  },

  auth: {
    signInTitle: 'Entre para editar',
    continueWithDiscord: 'Continuar com o Discord',
    signInFailed: 'Não foi possível iniciar o login com o Discord.',
    or: 'ou',
    tokenLabel: 'Token de editor',
    tokenPlaceholder: 'Cole o seu token',
    showToken: 'Mostrar o token',
    hideToken: 'Esconder o token',
    signInWithToken: 'Entrar',
    tokenInvalid: 'Esse token não é válido.',
    tokenScope:
      'O token é verificado uma vez; depois o navegador mantém o login por 30 dias. Peça um a quem gere este site.',
    scope:
      'O editor lê sua participação e seus cargos em um servidor do Discord. Ele não vê seus outros servidores, suas mensagens, nem qualquer outra coisa.',
    backToDocs: 'Voltar para a documentação',
    policy: {
      tokenOnly: 'Entre com um token de editor.',
      unprotected: 'Nenhum login configurado - o editor está desprotegido.',
      disabled: 'Nenhum login configurado - o editor está desligado.',
      anyAccount: 'Qualquer conta do Discord pode entrar.',
      guildMembers: 'Os membros do servidor do Discord configurado podem editar.',
      guildRoles: (count: number) =>
        count === 1
          ? 'Os membros do servidor com o cargo configurado podem editar.'
          : `Os membros do servidor com um dos ${count} cargos configurados podem editar.`,
      tokenToo: 'Um token de editor também funciona.',
    },
    deniedTitle: 'Você não tem acesso de edição',
    roles: (count: number) => `Seus cargos naquele servidor (${count})`,
    signOut: 'Sair',
    disabledTitle: 'O editor está desligado',
    disabledHint: (clientId: string, clientSecret: string, tokens: string) =>
      `Defina ${clientId} e ${clientSecret} para o login com Discord, ou ${tokens} para o login por token. Ou rode o site localmente com pnpm dev.`,
  },

  settings: {
    title: 'Configurações de publicação',
    sections: 'Seções das configurações',
    close: 'Fechar',
    save: 'Salvar configurações',
    saved: 'Salvo',
    unsaved: 'Mudanças não salvas',
    unsavedTitle: 'Configurações não salvas',
    unsavedMessage: 'As configurações têm mudanças que não foram salvas. Descartar?',
    discard: 'Descartar',

    tabs: {
      site: 'Site',
      home: 'Página inicial',
      navbar: 'Navbar',
      footer: 'Rodapé',
      pages: 'Páginas',
      languages: 'Idiomas',
      integrations: 'Integrações',
      import: 'Importação mágica',
      backup: 'Exportar e importar',
      access: 'Acesso',
      maintenance: 'Manutenção',
      publishing: 'Publicação',
      ai: 'IA (MCP)',
    },

    access: {
      title: 'Cargos do Discord',
      hint: 'Os cargos aos quais uma página ou uma pasta pode ser restrita. Dê a cada um um nome para reconhecê-lo; o ID é o que é verificado.',
      namePlaceholder: 'Membros',
      idPlaceholder: 'ID do cargo',
      idHint:
        'No Discord, com o Modo Desenvolvedor ligado: Configurações do servidor > Cargos > clique direito em um cargo > Copiar ID do cargo.',
      invalidId: 'O ID de um cargo é um número longo, de 17 a 20 dígitos.',
      add: 'Adicionar cargo',
      remove: 'Remover cargo',
      note: 'Um cargo sem ID válido é descartado ao salvar. Remover um cargo aqui não abre as páginas restritas a ele.',
      howTitle: 'Restringir uma página ou uma pasta',
      how: 'Na árvore de páginas, aponte para uma página ou pasta e clique no cadeado. Uma página restrita fica fora da barra lateral, da busca e do llms.txt para todos os outros, e pede login com o Discord quando aberta pelo endereço. As imagens enviadas não são restritas.',
      notConfigured:
        'O login com Discord com um servidor (DISCORD_GUILD_ID) não está configurado aqui, então não há como saber quem tem um cargo: as páginas restritas ficam visíveis só para os editores.',
    },

    site: {
      title: 'Site',
      hint: 'Aparece na navbar, no título da aba e nos buscadores.',
      name: 'Nome',
      namePlaceholder: 'Minha documentação',
      description: 'Descrição',
      descriptionPlaceholder: 'O que esta documentação cobre',
      browserTitle: 'Aba do navegador',
      browserTitleHint: 'Aparece na aba e nos favoritos. Vazio usa o nome.',
      url: 'URL',
      urlHint: 'Usada nos links canônicos e nas prévias para redes sociais.',
      favicon: 'Favicon',
      faviconHint: 'SVG, PNG ou ICO. Vazio usa o ícone padrão.',
      faviconUpload: 'Enviar',
      faviconUploading: 'Enviando…',
      faviconRemove: 'Usar o padrão',
      faviconFailed: 'Não foi possível enviar esse ícone.',
      logo: 'Logo',
      logoHint: 'Aparece na navbar e no rodapé. Vazio usa o ícone padrão.',
      logoFailed: 'Não foi possível enviar esse logo.',
      showName: 'Nome do site ao lado do logo',
      showNameHint: 'Desative quando o logo já traz o nome escrito.',
      social: 'Prévia do link',
      socialHint:
        'O que o Discord, o Slack e os demais mostram sob um link colado para a página inicial. As páginas da documentação desenham o próprio cartão, com o título e a pasta.',
      socialImage: 'Imagem',
      socialImageHint:
        'PNG ou JPG, 1200 × 630. Vazio desenha um cartão com o título e a descrição.',
      socialImageFailed: 'Não foi possível enviar essa imagem.',
      socialTitle: 'Título',
      socialDescription: 'Descrição',
      socialPreview: 'Prévia',
      socialPreviewHint:
        'O cartão como foi salvo pela última vez. Os aplicativos guardam a prévia por um tempo depois que ela muda.',
      home: 'Página inicial',
      homeHint: 'O que o endereço / faz.',
      docsAtRoot: 'Documentação sem /docs',
      docsAtRootHint:
        'As páginas respondem em /guides/intro em vez de /docs/guides/intro, e o índice da documentação vira a página inicial. Os endereços antigos com /docs redirecionam.',
      docsAtRootNote:
        'Pastas de primeiro nível chamadas editor, api ou og não ficam acessíveis assim.',
      keepHome: 'Manter a página inicial',
      keepHomeHint:
        'O endereço / continua sendo a página inicial em vez de virar o índice da documentação, que passa a ter o endereço abaixo.',
      indexSlug: 'Endereço do índice da documentação',
      indexSlugHint: (path: string) =>
        `A primeira página da documentação responde em ${path}. O /docs redireciona para lá.`,
      homeRedirect: 'Redirecionar / para',
      homeRedirectHint:
        'Um caminho como /docs, ou uma URL completa. Vazio mostra a página inicial com as seções.',
      startUrl: 'Botão de início',
      startUrlHint: 'Para onde leva o botão principal da página inicial. Vazio usa /docs.',
      theme: 'Tema',
      accent: 'Cor de destaque',
      accentHint:
        'Qualquer cor CSS. O texto desenhado sobre ela é escolhido automaticamente para dar contraste.',
      darkMode: 'Modo escuro',
      darkModeHint:
        'Qual paleta o modo escuro desenha. O modo claro é o mesmo nos dois casos, e a cor de destaque acima é mantida em qualquer um.',
      darkPresets: {
        default: {
          label: 'Deste site',
          hint: 'O quase-preto neutro que o site sempre usou.',
        },
        graphite: {
          label: 'Grafite',
          hint: 'Um cinza único para a página, a barra lateral e os cards, separados por linhas finas, no estilo do GitBook.',
        },
      },
    },

    home: {
      replaced:
        'A documentação está sendo servida sem /docs, então o índice dela é a página inicial e não há página inicial para configurar.',
      redirected:
        'O endereço / está sendo redirecionado, então a página inicial abaixo não é mostrada a ninguém.',
      buttons: 'Botões',
      startLabel: 'Texto do botão de início',
      browseAllLabel: 'Link "Ver tudo"',
      articleLabel: 'Artigo, um',
      articleLabelHint: 'Depois da contagem por baixo de um cartão: "1 artigo".',
      articlesLabel: 'Artigos, qualquer outra contagem',
      articlesLabelHint: '"3 artigos".',
      recentHeading: 'Título das páginas recentes',
      recentHint: 'Linha por baixo',
      helpUrl: 'Link do botão de ajuda',
      helpUrlHint:
        'O primeiro botão do painel final. Vazio usa o repositório do GitHub da aba Navbar.',
      helpLabel: 'Texto do botão de ajuda',
      helpHeading: 'Título do painel final',
      helpBody: 'Texto do painel final',
      helpActionUrl: 'Link do segundo botão do painel final',
      helpActionUrlHint: 'Vazio reutiliza o link do botão de início acima.',
      helpActionLabel: 'Texto do segundo botão do painel final',
      helpActionLabelHint: 'Vazio reutiliza o texto do botão de início.',
      sections: 'Seções',
      sectionsHint: 'O que a página inicial mostra, de cima para baixo.',
      popular: 'Atalhos abaixo da busca',
      popularHint: 'Alguns links de páginas abaixo do hero.',
      cards: 'Seções da documentação',
      cardsHint: 'Uma faixa de cartões por pasta de primeiro nível.',
      foldersOnly: 'Só as pastas principais',
      folderDescriptionPlaceholder: 'Descrição no cartão (opcional)',
      folderDescriptionHint:
        'A descrição é a linha por baixo de cada pasta no cartão dela. Fica salva assim que sai do campo, não pelo botão Salvar.',
      foldersOnlyHint:
        'Um cartão por pasta de primeiro nível numa única faixa, em vez de uma faixa por pasta com um cartão para cada coisa dentro dela.',
      rootSection: 'Páginas soltas',
      recent: 'Atualizado recentemente',
      help: 'Painel final',
      helpHint: 'A caixa "não encontrou o que procurava?" com os dois botões.',
      css: 'CSS personalizado',
      cssHint:
        'Carregado depois dos estilos do site, só na página inicial. A página é #home; as partes são #home-hero, .home-section, #home-recent e #home-help.',
    },

    navbar: {
      title: 'Navbar',
      hint: 'A barra no topo de todas as páginas.',
      sectionLinks: 'Links das seções',
      sectionLinksHint: 'Um link por pasta de primeiro nível em content/docs, até quatro.',
      search: 'Busca',
      searchHint: 'O campo de busca e o atalho Ctrl/Cmd + K.',
      searchLabel: 'Texto da busca',
      searchEmpty: 'Texto sem resultados',
      themeToggle: 'Alternador de tema',
      editorLink: 'Link do editor',
      editorLinkHint:
        'Links para /editor na navbar e no rodapé. A rota continua acessível de qualquer forma.',
      github: 'GitHub',
      repositoryUrl: 'URL do repositório',
      repositoryUrlHint: 'Aparece como um botão no fim da navbar.',
      customLinks: 'Links personalizados',
      customLinksHint:
        'Um caminho deste site ou uma URL completa de outro. Os links vêm depois dos links das seções; os botões ficam onde for escolhido abaixo.',
      buttonSide: 'Botões',
      buttonSideHint: 'Onde ficam os links em botão numa tela larga. No celular ficam no menu de qualquer forma.',
      buttonSides: {
        start: 'Ao lado do nome do site',
        end: 'No fim da barra',
      },
      css: 'CSS personalizado',
      cssHint:
        'Carregado depois dos estilos do site, então os sobrescreve. A barra é #nd-nav na página inicial e #nd-subnav nas páginas da documentação; o logo é .site-logo e um link em botão é .nav-button.',
    },

    footer: {
      title: 'Rodapé',
      show: 'Mostrar o rodapé',
      showOnDocs: 'Também nas páginas da documentação',
      showOnDocsHint: 'Desligado, o rodapé fica só na página inicial e no 404.',
      tagline: 'Slogan',
      taglineHint: 'Abaixo do logo. Vazio usa a descrição do site.',
      copyright: 'Direitos autorais',
      copyrightHint: (fallback: string) => `Vazio usa "${fallback}"`,
      showCredit: 'Linha de crédito',
      showCreditHint: 'A linha ao lado dos direitos autorais, "Feito com Fumadocs" por padrão.',
      credit: 'Texto do crédito',
      creditHint:
        'Vazio usa "Feito com Fumadocs". Escreva {heart} onde um coração deve aparecer: cinza, e na cor de destaque ao passar o mouse.',
      creditHeart: 'Inserir coração',
      creditPlaceholder: 'Feito com Fumadocs',
      creditUrl: 'Link do crédito',
      creditUrlHint: 'Para onde o texto acima leva. Vazio deixa como texto simples.',
      columns: 'Colunas',
      docsSections: 'Seções da documentação',
      docsSectionsHint: 'Uma coluna por pasta de primeiro nível, com as páginas dela.',
      resources: 'Recursos',
      resourcesHint: 'Editor, llms.txt e llms-full.txt.',
      customColumn: 'Coluna personalizada',
      customColumnHint: 'Só aparece depois que tiver um link.',
      heading: 'Título',
      css: 'CSS personalizado',
      cssHint:
        'Carregado depois dos estilos do site, então os sobrescreve. O rodapé é #site-footer.',
    },

    pages: {
      title: 'Ações da página',
      hint: 'Os botões abaixo do título de cada página da documentação.',
      copyMarkdown: 'Copiar Markdown',
      copyMarkdownHint: 'Copia o código-fonte da página para colar num chat ou numa issue.',
      openWith: 'Abrir com',
      openWithHint:
        'Ver como Markdown, abrir num chat de IA e Editar no GitHub quando houver um repositório configurado.',
      note: 'O tempo de leitura e a data de atualização continuam na página de qualquer forma.',
      sidebar: 'Barra lateral',
      images: 'Imagens',
      imagesHint: 'As imagens de uma página da documentação.',
      zoomImages: 'Abrir as imagens num visualizador',
      zoomImagesHint:
        'Um clique abre a imagem com zoom, a legenda e as outras imagens da página. Uma imagem dentro de um link continua a ser um link.',
      sidebarHint: 'A lista de páginas ao lado de cada página da documentação.',
      openFolders: 'Todas as pastas abertas',
      openFoldersHint:
        'A árvore inteira fica à vista desde o início. Desligado, só abre a pasta da página que está a ser lida, e as outras abrem com um clique.',
      notFound: 'Página 404',
      notFoundHint: 'Aparece para um endereço que não corresponde a nenhuma página.',
      notFoundCss: 'CSS personalizado',
      notFoundCssHint:
        'Carregado depois dos estilos do site, só na página 404. A página é #not-found.',
    },

    languages: {
      title: 'Idiomas',
      hint: 'Uma página é traduzida salvando-a ao lado da original: guides/intro.pt-br.mdx junto de guides/intro.mdx.',
      publishMore: 'Publicar em mais de um idioma',
      publishMoreHint:
        'Desligado, o site é servido só no idioma principal e todas as URLs continuam como estão.',
      list: 'Idiomas do site',
      listHint:
        'O idioma principal responde nas URLs sem prefixo, /docs/intro; cada um dos outros sob o seu código, /en/docs/intro.',
      mainBadge: 'Principal',
      makeMain: 'Tornar principal',
      published: 'Publicado',
      alwaysOn: 'Sempre publicado',
      notEnabled: 'Só o idioma principal é servido até que mais de um seja publicado, acima.',
      texts: 'Textos',
      textsHint:
        'As palavras que os leitores encontram à volta do conteúdo, escritas por idioma. Um campo vazio usa o texto padrão nesse idioma, mostrado em cinza.',
      editing: 'Idioma a editar',
      filled: (count: number, total: number) => `${count} de ${total} escritos`,
      groups: {
        home: {
          title: 'Página inicial',
          hint: 'O botão principal do hero e o painel final com os seus dois botões.',
        },
        sections: {
          title: 'Seções e páginas recentes',
          hint: 'As palavras à volta dos cards de cada seção e das páginas atualizadas recentemente.',
        },
        search: {
          title: 'Busca',
          hint: 'No botão da navbar, na janela de busca e nos botões de busca da página inicial e do 404.',
        },
        maintenance: {
          title: 'Aviso de manutenção',
          hint: 'Mostrado no lugar do site enquanto o modo de manutenção está ligado.',
        },
      },
      textsLink: {
        home: 'Textos dos botões e do painel final',
        sections: 'Textos das seções e das páginas recentes',
        search: 'Textos da busca',
        maintenance: 'Título e mensagem do aviso',
      },
      textsLinkHint: 'Escritos por idioma, na aba Idiomas',
      howItWorks: 'Como funciona',
      fallbackNote:
        'Uma página sem tradução cai no idioma principal em vez de dar 404, então ligar um idioma nunca quebra um link.',
      mainNote:
        'O idioma principal é o dos ficheiros sem sufixo (intro.mdx). Trocá-lo muda que ficheiros são lidos como que idioma, por isso renomeie as páginas junto.',
      interfaceNote:
        'Um idioma adicionado aqui tem as suas páginas e os seus títulos de pasta; a interface do site (busca, "Nesta página") fica em inglês para ele, já que só o inglês e o português têm esse texto de origem.',
      add: 'Adicionar um idioma',
      addHint: 'O código é o prefixo na URL e o sufixo do ficheiro: es dá /es/docs/intro e intro.es.mdx.',
      code: 'Código',
      name: 'Nome',
      namePlaceholder: 'Nome, por ex. Español',
      addButton: 'Adicionar',
      invalidCode: 'Letras minúsculas e, opcionalmente, um traço e uma região: es, fr, pt-pt, zh-hans.',
      takenCode: 'Esse idioma já está aqui.',
      remove: (language: string) => `Remover ${language}`,
      removeHint:
        'As páginas dele ficam no disco; só deixam de ser publicadas até o idioma voltar a ser adicionado.',
    },

    integrations: {
      intro:
        'Carregados só no site publicado, nunca no editor, por isso editar não conta como visita. Cada serviço fica desligado até o seu ID ser preenchido.',
      on: 'Ligado',
      off: 'Desligado',
      invalidId: 'Não é um ID válido, por isso não vai ser salvo.',
      invalidUrl: 'Use um endereço https:// ou um caminho neste site.',
      analytics: 'Analytics',
      analyticsHint: 'Uma visualização é enviada quando a página abre e a cada navegação.',
      umamiWebsiteId: 'ID do site',
      umamiWebsiteIdHint: 'No Umami: Settings, Websites, Edit. O ID por baixo do nome.',
      umamiScriptUrl: 'Script de rastreio',
      umamiScriptUrlHint: 'O do Umami Cloud, tal como está. Para um Umami próprio, o script.js dele.',
      gaId: 'ID de medição',
      gaIdHint: 'No Google Analytics: Administrador, Streams de dados. O ID que começa por G-.',
      trackPrivate: 'Contar páginas restritas e rascunhos',
      trackPrivateHint:
        'Desligado, uma página que só alguns cargos podem ler, ou um rascunho em pré-visualização, não envia visualização, e o seu endereço fica neste site.',
      chat: 'Chat',
      chatHint: 'Um chat de suporte no canto de cada página publicada.',
      intercomAppId: 'App ID',
      intercomAppIdHint: 'No Intercom: Settings, Installation. O app_id do snippet.',
      intercomRegion: 'Dados alojados em',
      regions: { us: 'Estados Unidos', eu: 'Europa', au: 'Austrália' },
      crispWebsiteId: 'ID do site',
      crispWebsiteIdHint: 'No Crisp: Settings, Website settings, Setup instructions. O website ID.',
      custom: 'Código personalizado',
      customHint: 'Para um serviço que não está aqui: o snippet dele, tal como o serviço o dá.',
      customHead: 'No <head>',
      customHeadHint: 'Adicionado uma vez por visita, depois de a página carregar. Os scripts nele correm.',
      customBody: 'No fim do <body>',
      customBodyHint: 'O mesmo, no fim da página.',
      customWarning:
        'Isto corre como JavaScript para cada visitante, por isso cole só código de serviços em que confia. Uma chave de IA não o pode mudar: só quem usa este editor.',
      consent:
        'O Intercom, o Crisp e o Google Analytics usam cookies, o que na UE costuma pedir um aviso de consentimento, e o site não tem nenhum. O Umami não usa cookies.',
    },

    ai: {
      title: 'IA (MCP)',
      hint: 'Deixa um cliente de IA, como Claude Code, Claude Desktop ou Cursor, ler e editar este site pelo Model Context Protocol, com as mesmas proteções do editor: cada página que reescreve guarda uma versão, e MDX que partiria uma página é recusado.',
      on: 'Ligado: um cliente com uma das chaves abaixo pode ligar-se.',
      off: 'Desligado: não há nenhuma chave, por isso o endpoint não responde a ninguém.',
      fromEnv: 'Há também FUMAWEB_MCP_TOKEN no servidor: mais uma chave, com acesso total, gerida lá e não mostrada aqui.',
      keys: 'API keys',
      keysHint: 'Dê a cada cliente a sua própria chave, só com o que precisa. Uma chave pode ser alterada ou apagada sem mexer nas outras.',
      noKeys: 'Ainda não há chaves.',
      newKey: 'Nova chave',
      defaultName: (count: number) => `Chave ${count}`,
      name: 'Nome',
      namePlaceholder: 'Claude Code no meu portátil',
      access: 'O que pode fazer',
      presets: {
        read: 'Só leitura',
        edit: 'Edição',
        full: 'Acesso total',
      },
      presetHints: {
        read: 'Lê as páginas públicas e as configurações, não muda nada.',
        edit: 'Lê, cria, edita e move as páginas públicas. Não apaga, não muda configurações nem publica.',
        full: 'Tudo o que o editor faz, páginas privadas e rascunhos incluídos.',
      },
      custom: 'Personalizado',
      groups: {
        pages: 'Páginas e pastas',
        settings: 'Configurações do site',
        github: 'GitHub',
      },
      permissions: {
        'pages:read': { label: 'Ver', hint: 'Listar, ler e pesquisar as páginas públicas, e ler as configurações das pastas.' },
        'pages:private': {
          label: 'Páginas privadas e rascunhos',
          hint: 'Páginas e pastas restritas a cargos do Discord, e rascunhos: lidas com ferramentas próprias, para um cliente as poder oferecer à parte das públicas, e alteradas com as outras. Sem isto a chave não as vê, não mexe nelas nem pode tornar nada privado.',
        },
        'pages:create': { label: 'Criar', hint: 'Páginas, pastas e traduções novas.' },
        'pages:edit': { label: 'Editar', hint: 'Reescrever páginas, e as configurações das pastas: título, ordem, cargos.' },
        'pages:move': { label: 'Mover e renomear', hint: 'Páginas e pastas.' },
        'pages:delete': { label: 'Apagar', hint: 'Páginas. O último estado fica no histórico da página.' },
        'settings:read': { label: 'Ver', hint: 'Nome do site, página inicial, navbar, rodapé, idiomas, publicação.' },
        'settings:edit': { label: 'Alterar', hint: 'Qualquer uma das configurações.' },
        'github:read': { label: 'Comparar', hint: 'O que difere entre este site e o repositório.' },
        'github:pull': { label: 'Atualizar do GitHub', hint: 'Trazer o que mudou lá.' },
        'github:publish': { label: 'Publicar', hint: 'Fazer commit de todas as alterações feitas aqui, de quem for, num só commit.' },
      },
      tools: 'Ferramentas',
      folders: 'Onde',
      allFolders: 'O site inteiro',
      someFolders: 'Só algumas pastas',
      foldersHint: 'As ferramentas de páginas só veem e mudam o que está dentro destas pastas. As configurações e o GitHub agem sempre sobre o site inteiro. Uma pasta movida ou renomeada tem de ser escolhida de novo.',
      noFolders: 'Ainda não há pastas.',
      missingFolder: 'já não existe',
      choosePermission: 'Escolha pelo menos uma permissão.',
      chooseFolder: 'Escolha pelo menos uma pasta, ou o site inteiro.',
      create: 'Criar chave',
      save: 'Guardar',
      cancel: 'Cancelar',
      edit: 'Editar',
      connectKey: 'Ligar',
      delete: 'Apagar chave',
      deleteConfirm: (name: string) => `Os clientes que usam "${name}" passam a ser recusados. Não dá para desfazer.`,
      regenerate: 'Novo token',
      regenerateConfirm: 'O token atual deixa de funcionar na hora, e cada cliente que o usa tem de receber o novo. O que a chave pode fazer continua igual.',
      wholeSite: 'site inteiro',
      created: (when: string) => `criada ${when}`,
      lastUsed: (when: string) => `usada ${when}`,
      neverUsed: 'nunca usada',
      justNow: 'agora mesmo',
      token: 'Token',
      tokenHint: 'Quem o tiver pode fazer o que esta chave permite. Fica em .data/ no servidor, nunca no ficheiro de configurações.',
      show: 'Mostrar',
      hide: 'Esconder',
      copy: 'Copiar',
      copied: 'Copiado',
      connect: 'Ligar um cliente',
      connectHint: 'Cole um destes no cliente de IA.',
      claudeCode: 'Claude Code',
      jsonConfig: 'Configuração JSON (Claude Desktop, Cursor, ...)',
      offered: 'Ferramentas oferecidas',
      offeredHint: 'O cliente pergunta antes de cada alteração, a menos que lhe digam que não.',
    },

    backup: {
      exportTitle: 'Exportar',
      exportHint:
        'Baixa o site inteiro num único zip: todas as páginas, as imagens enviadas e as configurações. Guarde como cópia de segurança ou importe noutra cópia deste site.',
      exportButton: 'Baixar a exportação',
      importTitle: 'Importar',
      importHint:
        'Lê de volta um zip exportado deste site, ou de outra cópia dele. As páginas e imagens somam-se ao que já existe.',
      choose: 'Escolher um ficheiro zip',
      overwrite: 'Substituir o que já existe',
      overwriteHint:
        'Uma página ou imagem com o mesmo caminho é sobrescrita. Desligado, fica como está e só se acrescenta o que falta.',
      settings: 'Importar também as configurações',
      settingsHint:
        'Substitui todas as configurações deste painel pelas do ficheiro. O editor recarrega em seguida.',
      importButton: 'Importar',
      importing: 'A importar...',
      done: (pages: number, assets: number) =>
        `${pages} ${pages === 1 ? 'ficheiro de páginas importado' : 'ficheiros de páginas importados'} e ${assets} ${assets === 1 ? 'imagem' : 'imagens'}.`,
      skipped: (count: number) =>
        `${count} já ${count === 1 ? 'existia e ficou como estava' : 'existiam e ficaram como estavam'}.`,
      ignored: (count: number) =>
        `${count} ${count === 1 ? 'ficheiro do arquivo não faz parte de um site e foi ignorado' : 'ficheiros do arquivo não fazem parte de um site e foram ignorados'}.`,
      settingsDone: 'As configurações foram substituídas. A recarregar...',
      unsaved: 'Salve ou descarte as alterações deste painel antes de importar configurações.',
    },

    import: {
      title: 'Importação mágica',
      hint: 'Lê outro site de documentação e escreve as páginas dele neste, como MDX.',
      address: 'Endereço do wiki',
      addressHint: 'O site, ou o llms.txt dele diretamente.',
      presets: 'Ou comece por um destes',
      preview: 'Pré-visualizar',
      previewing: 'Lendo o índice…',
      requirement:
        'O wiki precisa publicar um llms.txt — o índice de todas as páginas e do Markdown de cada uma. GitBook e Mintlify publicam.',

      found: (pages: number) =>
        `${pages} ${pages === 1 ? 'página encontrada' : 'páginas encontradas'}`,
      truncated: (count: number) => `Outras ${count} estão listadas, mas não serão importadas.`,
      noPages: 'Esse índice não lista nenhuma página que este editor consiga posicionar.',

      where: 'Onde as páginas vão',
      destination: 'Importar para',
      destinationRoot: 'O primeiro nível',
      destinationHint: 'Uma pasta mantém o wiki importado separado do que já está aqui.',
      sourceLocale: 'As páginas sem prefixo estão em',
      sourceLocaleHint:
        'Páginas sob um prefixo tipo /en/ usam aquele idioma. Isto diz qual é o das outras, que não dá para ler pelo endereço.',
      overwrite: 'Substituir páginas que já existem',
      overwriteHint:
        'Desligado, uma página que já está na árvore fica intacta. Ligado, a versão substituída fica no histórico dela.',

      selectAll: 'Selecionar todas',
      selectNone: 'Limpar seleção',
      selected: (count: number) => `${count} selecionadas`,
      existsBadge: 'já existe',
      noSection: 'Sem seção',

      run: (count: number) =>
        `Importar ${count} ${count === 1 ? 'página' : 'páginas'}`,
      running: 'Importando…',
      runNone: 'Selecione pelo menos uma página.',

      done: 'Importação concluída',
      imported: (count: number) =>
        `${count} ${count === 1 ? 'página escrita' : 'páginas escritas'}`,
      skipped: (count: number) => `${count} já estavam lá e ficaram intactas`,
      failed: (count: number) => `${count} não puderam ser importadas`,
      foldersWritten: (count: number) =>
        `${count} ${count === 1 ? 'arquivo' : 'arquivos'} meta.json escritos para as pastas novas`,
      afterNote:
        'As páginas importadas não são rascunhos: publicam como qualquer outra. Confira algumas antes de publicar — uma página convertida é a melhor tentativa, não uma cópia.',
    },

    maintenance: {
      title: 'Modo de manutenção',
      replace: 'Substituir o site por um aviso',
      replaceHint: 'Quem pode usar o editor continua vendo as páginas reais, com uma barra de aviso.',
      heading: 'Título',
      message: 'Mensagem',
      warning:
        'A manutenção está ligada. As páginas também ficam marcadas como noindex enquanto durar. Num build de produção a configuração é lida na hora do build, então um site publicado precisa ser reconstruído; o servidor de desenvolvimento já pega na hora.',
      css: 'CSS personalizado',
      cssHint:
        'Carregado depois dos estilos do site, só no aviso de manutenção. O aviso é #maintenance-screen.',
    },

    publishing: {
      drafts: 'Rascunhos',
      publishDrafts: 'Publicar rascunhos',
      publishDraftsHint:
        'Desligado: os rascunhos ficam fora do site, do índice de busca e do sitemap. Reinicie o servidor de desenvolvimento depois de mudar isto.',
      repository: 'Repositório',
      repositoryHint: 'Alimenta o link Editar no GitHub de cada página, e é onde o modo GitHub publica.',
      mode: 'Para onde vão as alterações',
      modeHint: 'Se gravar no editor basta, ou se o repositório é onde o site vive.',
      modes: { local: 'Neste servidor', github: 'Para o GitHub' },
      modeHints: {
        local: 'O site é servido a partir dos ficheiros que o editor grava, por isso uma gravação fica no ar na hora.',
        github:
          'O site é construído a partir do repositório. Gravar guarda o trabalho aqui; o botão GitHub do editor envia-o, num só commit.',
      },
      tokenNote:
        'O servidor precisa de GITHUB_TOKEN no ambiente: um token fine-grained para este repositório com leitura e escrita em Contents. Nunca fica guardado nestas configurações.',
    },

    links: {
      label: 'Rótulo',
      remove: 'Remover o link',
      add: 'Adicionar link',
      note: 'Um link com rótulo ou URL vazio é descartado ao salvar.',
      style: 'Estilo',
      styles: {
        link: 'Link',
        outline: 'Botão com borda',
        solid: 'Botão preenchido',
      },
      color: 'Cor do botão',
      colorPlaceholder: 'Destaque',
    },
  },
};

/**
 * Fumadocs' own interface text: its search dialog, table of contents,
 * sidebar toggles, page actions and 404 page.
 *
 * Fumadocs translates through `@fuma-translate/react`, which keys a string by
 * **the English text plus the context note of the call site**: the search
 * dialog asks for `Search` with `note: 'search dialog'`, so its key is
 * `Search(search dialog)` and a plain `Search` entry here would never match.
 * Two notes stack in order -- the one on the hook, then the one on the call --
 * giving keys like `Close Search(search dialog)(aria-label)`.
 *
 * So these keys are not free text: they are an exact copy of what the
 * installed Fumadocs asks for. A key that no longer matches silently falls
 * back to English rather than failing, which is why `strings.test.ts` reads
 * them back out of the package and fails -- naming the key -- if an upgrade
 * moves one.
 *
 * Keys Fumadocs asks for but we leave out stay in English, so this is a plain
 * map rather than a checked shape -- the set of keys belongs to the library.
 *
 * English has no entries: it is what the library already ships. `fumadocsText`
 * fills them in, because a map that only *adds* translations cannot take them
 * away again -- see there.
 */
const FUMADOCS_TEXT: Record<Locale, Record<string, string>> = {
  en: {},
  'pt-br': {
    // Ctrl+K dialog
    'Search(search dialog)': 'Buscar',
    'Close Search(search dialog)(aria-label)': 'Fechar a busca',
    'No results found(search dialog)': 'Nenhum resultado',
    'Search failed(search dialog)': 'A busca falhou',
    'Search failed, showing results for {query}(search dialog)':
      'A busca falhou; mostrando resultados para {query}',

    // the navbar button that opens it
    'Search(search trigger)': 'Buscar',
    'Open Search(search trigger)(aria-label)': 'Abrir a busca',

    // table of contents
    'On this page(table of contents)': 'Nesta página',
    'No Headings(table of contents)': 'Sem títulos',
    'Table of Contents(inline table of contents)': 'Índice',

    // below the article
    'Last updated on(page footer)': 'Atualizado em',
    'Edit on GitHub(edit page)': 'Editar no GitHub',
    'Previous Page(pagination)': 'Página anterior',
    'Next Page(pagination)': 'Próxima página',

    // page actions
    'Copy Markdown(page actions)': 'Copiar Markdown',
    'Copied Markdown(page actions)': 'Markdown copiado',
    'View as Markdown(page actions)': 'Ver como Markdown',
    'Open(page actions)': 'Abrir',
    'Open in ChatGPT(page actions)': 'Abrir no ChatGPT',
    'Open in Claude(page actions)': 'Abrir no Claude',
    'Open in Cursor(page actions)': 'Abrir no Cursor',
    'Open in GitHub(page actions)': 'Abrir no GitHub',
    'Open in Scira AI(page actions)': 'Abrir no Scira AI',
    'Read {url}, I want to ask questions about it.(page actions)':
      'Leia {url}, quero fazer perguntas sobre essa página.',

    // sidebar
    'Open Sidebar(sidebar)(aria-label)': 'Abrir a barra lateral',
    'Close Sidebar(sidebar)(aria-label)': 'Fechar a barra lateral',
    'Collapse Sidebar(sidebar)(aria-label)': 'Recolher a barra lateral',
    'Open Sidebar(aria-label)': 'Abrir a barra lateral',
    'Close Sidebar(aria-label)': 'Fechar a barra lateral',
    'Show Sidebar(sidebar)': 'Mostrar a barra lateral',
    'Hide Sidebar(sidebar)': 'Ocultar a barra lateral',

    // theme and the menu it sits in
    'Toggle Theme(theme switcher)(aria-label)': 'Alternar o tema',
    'Light(theme switcher)(aria-label)': 'Claro',
    'Dark(theme switcher)(aria-label)': 'Escuro',
    'System(theme switcher)(aria-label)': 'Sistema',
    'Theme(site menu)': 'Tema',
    'Options(aria-label)': 'Opções',

    // Fumadocs' own language select (this site uses its own switcher, but the
    // strings are here so turning it on is not a half-translated menu)
    'Language(language switcher)': 'Idioma',
    'Choose a language(language switcher)': 'Escolha um idioma',

    // header and shell
    'Toggle Menu(home layout header)(aria-label)': 'Alternar o menu',
    'Skip to Content(skip link)': 'Pular para o conteúdo',
    'Layout Tab(layout tab trigger)': 'Aba de layout',
    'Close Banner(banner)(aria-label)': 'Fechar o aviso',
    'Ask AI(AI chat button)': 'Perguntar à IA',

    // 404
    'Page Not Found(404 not found page)': 'Página não encontrada',
    'Back to Home(404 not found page)': 'Voltar ao início',
    'The page you are looking for might have been removed, had its name changed, or is temporarily unavailable.(404 not found page)':
      'A página que você procura pode ter sido removida, renomeada ou estar temporariamente indisponível.',

    // content components
    'Copy Text(code block)(aria-label)': 'Copiar o texto',
    'Copied Text(code block)(aria-label)': 'Texto copiado',
    'Copy Anchor Link(heading anchor)(aria-label)': 'Copiar o link da seção',
    'Copied Anchor Link(heading anchor)(aria-label)': 'Link da seção copiado',
    'Copy Link(accordion)(aria-label)': 'Copiar o link',
    'Copied Link(accordion)(aria-label)': 'Link copiado',
    // the image viewer, on ramka since fumadocs-ui 16.19.11
    'Image Viewer(image zoom)(aria-label)': 'Visualizador de imagem',
    'Close(image zoom)(aria-label)': 'Fechar',
    'Zoom In(image zoom)(aria-label)': 'Aproximar',
    'Zoom Out(image zoom)(aria-label)': 'Afastar',
    'Images(image zoom)(aria-label)': 'Imagens',
    'Image Thumbnails(image zoom)(aria-label)': 'Miniaturas das imagens',
    'carousel(image zoom)(aria-roledescription)': 'carrossel',
    'slide(image zoom)(aria-roledescription)': 'slide',
    '{index} of {total}(image zoom)': '{index} de {total}',
    'Prop(type table)': 'Propriedade',
    'Type(type table)': 'Tipo',
    'Default(type table)': 'Padrão',
    'Parameters(type table)': 'Parâmetros',
    'Returns(type table)': 'Retorna',
  },
};

/**
 * The English text a key encodes, without its context notes.
 *
 * A key is exactly what Fumadocs passed to `t()` plus the notes appended to
 * it, so dropping the trailing `(...)` groups gives the original string back.
 */
function withoutNotes(key: string): string {
  return key.replace(/(?:\([^()]*\))+$/, '');
}

/**
 * Every key, in every language, so that one language can replace another.
 *
 * These maps are stacked -- the site's main language at the root, the URL's
 * language under `[lang]` -- and stacking merges, so a language that listed
 * only its own translations could add to the one underneath but never undo
 * it: on `/en/docs` the English map would be empty and the Portuguese navbar
 * would show through. Filling each language out over the whole key set makes
 * the inner one win outright.
 */
const FUMADOCS_KEYS = [...new Set(Object.values(FUMADOCS_TEXT).flatMap(Object.keys))];

const FUMADOCS_DICTIONARIES = Object.fromEntries(
  Object.entries(FUMADOCS_TEXT).map(([locale, translated]) => [
    locale,
    Object.fromEntries(FUMADOCS_KEYS.map((key) => [key, translated[key] ?? withoutNotes(key)])),
  ]),
) as Record<Locale, Record<string, string>>;

/** Fumadocs' own interface text for a language. */
export function fumadocsText(locale: string | null | undefined): Record<string, string> {
  return (
    FUMADOCS_DICTIONARIES[(locale ?? FALLBACK_LOCALE) as Locale] ??
    FUMADOCS_DICTIONARIES[FALLBACK_LOCALE]
  );
}

const DICTIONARIES: Record<Locale, Strings> = {
  en,
  'pt-br': ptBr,
};

/** Interface text for a language, falling back rather than showing a key. */
export function strings(locale: string | null | undefined): Strings {
  return DICTIONARIES[(locale ?? FALLBACK_LOCALE) as Locale] ?? DICTIONARIES[FALLBACK_LOCALE];
}

export type { Strings };
