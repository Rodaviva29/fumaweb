'use client';

import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Bot,
  Check,
  Download,
  FileText,
  Globe,
  Heart,
  Home,
  Image as ImageIcon,
  Info,
  KeyRound,
  Languages,
  Loader2,
  Lock,
  Minus,
  PanelBottom,
  Plug,
  Plus,
  Sparkles,
  Trash,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/cn';
import { Checkbox } from './Checkbox';
import { askConfirm } from './dialogs';
import { Select } from './Select';
import { Logomark } from '@/components/site/logo';
import { isRoleId } from '@/lib/access-rules';
import {
  MCP_PERMISSION_GROUPS,
  MCP_PRESETS,
  normaliseFolders,
  normalisePermissions,
  presetOf,
  type McpPermission,
  type McpPreset,
} from '@/lib/mcp/permissions';
import { slugify, slugifyPath } from '@/lib/slug';
import { fumadocsText, strings as builtInText } from '@/lib/strings';
import { useSlidingThumb } from '@/lib/use-sliding-thumb';
import {
  DARK_PRESETS,
  DEFAULT_FAVICON,
  HEART_TOKEN,
  INTERCOM_REGIONS,
  LOCALES,
  NAV_BUTTON_SIDES,
  NAV_LINK_STYLES,
  isIntercomAppId,
  isLocaleCode,
  isMeasurementId,
  isScriptUrl,
  isServiceUuid,
  localeLabel,
  WIKI_PRESETS,
  type DarkPreset,
  type IntercomRegion,
  type NavButtonSide,
  type NavLinkStyle,
} from '@/lib/shared';
import {
  api,
  type BackupImportResult,
  type McpKey,
  type McpKeyInput,
  type McpStatus,
  type ImportPlan,
  type ImportResult,
  type SiteConfig,
  type TreeEntry,
} from '../api';
import { useLocale, useStrings } from '../strings';
import { useEditorStore } from '../store';
import { ago } from './HistoryPanel';

type TabId =
  | 'site'
  | 'home'
  | 'navbar'
  | 'footer'
  | 'pages'
  | 'languages'
  | 'integrations'
  | 'import'
  | 'backup'
  | 'access'
  | 'maintenance'
  | 'publishing'
  | 'ai';

/** Icons only: the labels are translated, so they come from the dictionary. */
const TABS: { id: TabId; icon: typeof Globe }[] = [
  { id: 'site', icon: Globe },
  { id: 'home', icon: Home },
  { id: 'navbar', icon: Minus },
  { id: 'footer', icon: PanelBottom },
  { id: 'pages', icon: FileText },
  { id: 'languages', icon: Languages },
  { id: 'integrations', icon: Plug },
  { id: 'import', icon: Sparkles },
  { id: 'backup', icon: Archive },
  { id: 'access', icon: Lock },
  { id: 'maintenance', icon: Wrench },
  { id: 'publishing', icon: Upload },
  { id: 'ai', icon: Bot },
];

/** The groups of reader-facing text, all edited in the Languages tab. */
type TextGroup = 'home' | 'sections' | 'search' | 'maintenance';

/**
 * Opens the Languages tab at one group of texts. The other tabs keep a link
 * where those texts used to be, so a setting is still found from where one
 * would look for it, and written in one place for every language.
 */
const OpenTexts = createContext<(group: TextGroup) => void>(() => {});

/**
 * Publication settings for the docs site, saved to `docs.config.json`.
 *
 * Grouped into tabs rather than one long scroll: the navbar and the footer
 * each have enough knobs that mixing them with the site name made both hard
 * to find.
 */
export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const t = useStrings().settings;
  const stored = useEditorStore((state) => state.siteConfig);
  const loadConfig = useEditorStore((state) => state.loadConfig);
  const saveConfig = useEditorStore((state) => state.saveConfig);

  const [draft, setDraft] = useState<SiteConfig | null>(stored);
  const [tab, setTab] = useState<TabId>('site');
  const [textsFocus, setTextsFocus] = useState<TextGroup | null>(null);
  // one scrolling panel for every tab, so a tab would otherwise open
  // wherever the last one was scrolled to
  const panel = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!stored) void loadConfig();
  }, [stored, loadConfig]);

  useEffect(() => {
    if (stored && !draft) setDraft(stored);
  }, [stored, draft]);

  // Whether closing now would throw work away. Compared as text because the
  // draft is rebuilt on every keystroke: it is never the same object as what
  // was loaded, and usually the same content.
  const dirty =
    draft !== null && stored !== null && JSON.stringify(draft) !== JSON.stringify(stored);

  /**
   * Every way out goes through here: the X, the Close button, Escape, and a
   * click on the backdrop. With unsaved changes it asks first -- the backdrop
   * is most of the screen, and one stray click on it used to discard a whole
   * session of edits without a word.
   */
  const asking = useRef(false);
  const requestClose = useEffectEvent(async () => {
    if (asking.current) return;

    if (dirty) {
      asking.current = true;
      const discard = await askConfirm({
        title: t.unsavedTitle,
        message: t.unsavedMessage,
        confirmLabel: t.discard,
        danger: true,
      });
      asking.current = false;
      if (!discard) return;
    }

    onClose();
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') void requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Leaving the page is the other way to lose it, and the browser's own
  // prompt is the only thing that can stand in the way of that.
  useEffect(() => {
    if (!dirty) return;

    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  // A click counts as "on the backdrop" only if it also began there. Dragging
  // to select the text of a field and letting go past the panel's edge ends
  // on the backdrop too, and is nobody's idea of closing the dialog.
  const pressedBackdrop = useRef(false);

  const openTexts = (group: TextGroup) => {
    setTab('languages');
    setTextsFocus(group);
  };

  const patch = (next: Partial<SiteConfig>) => {
    setSaved(false);
    setDraft((current) => (current ? { ...current, ...next } : current));
  };

  const submit = async () => {
    if (!draft) return;
    setSaving(true);
    const ok = await saveConfig(draft);
    setSaving(false);
    if (ok) {
      // what was saved is the normalised form -- trimmed, defaults filled --
      // so the draft adopts it, or it would count as unsaved against itself
      setDraft(useEditorStore.getState().siteConfig);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 backdrop-blur-sm"
      onPointerDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && pressedBackdrop.current) void requestClose();
        pressedBackdrop.current = false;
      }}
    >
      {/* A fixed height, not a max: the panel should not resize as you move
          between tabs, so the tab rail and the Save button stay put. Which is
          also why it is centred on the overlay rather than offset from the
          top -- at a fixed height there is nothing left for the offset to
          accommodate, and it only pushed the panel off balance. */}
      <div
        role="dialog"
        aria-label={t.title}
        className="flex h-[min(85vh,40rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-fd-border bg-fd-background shadow-xl"
      >
        <header className="flex items-center gap-2 border-b border-fd-border px-5 py-3">
          <h2 className="flex-1 font-semibold">{t.title}</h2>
          <button
            type="button"
            onClick={() => void requestClose()}
            title={t.close}
            className="rounded-md p-1 text-fd-muted-foreground hover:bg-fd-accent"
          >
            <X className="size-4" />
          </button>
        </header>

        {!draft ? (
          <div className="flex items-center justify-center p-10 text-fd-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1">
            <nav
              role="tablist"
              aria-label={t.sections}
              // wide enough for the longest name on one line, "Exportar e importar"
              className="flex w-52 shrink-0 flex-col gap-0.5 overflow-y-auto border-e border-fd-border bg-fd-muted/30 p-2"
            >
              {TABS.map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => {
                    setTab(id);
                    setTextsFocus(null);
                    panel.current?.scrollTo({ top: 0 });
                  }}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-start text-sm whitespace-nowrap transition-colors',
                    tab === id
                      ? 'bg-fd-primary/10 font-medium text-fd-primary'
                      : 'text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground',
                  )}
                >
                  <Icon className="size-3.5 shrink-0" />
                  {t.tabs[id]}
                </button>
              ))}
            </nav>

            <div ref={panel} role="tabpanel" className="flex-1 space-y-6 overflow-y-auto p-5">
              <OpenTexts value={openTexts}>
              {tab === 'site' ? <SiteTab draft={draft} patch={patch} /> : null}
              {tab === 'home' ? <HomeTab draft={draft} patch={patch} /> : null}
              {tab === 'navbar' ? <NavbarTab draft={draft} patch={patch} /> : null}
              {tab === 'footer' ? <FooterTab draft={draft} patch={patch} /> : null}
              {tab === 'pages' ? <PagesTab draft={draft} patch={patch} /> : null}
              {tab === 'languages' ? (
                <LanguagesTab
                  draft={draft}
                  patch={patch}
                  focus={textsFocus}
                  onFocused={() => setTextsFocus(null)}
                />
              ) : null}
              {tab === 'integrations' ? <IntegrationsTab draft={draft} patch={patch} /> : null}
              {tab === 'access' ? <AccessTab draft={draft} patch={patch} /> : null}
              {tab === 'maintenance' ? <MaintenanceTab draft={draft} patch={patch} /> : null}
              {tab === 'publishing' ? <PublishingTab draft={draft} patch={patch} /> : null}
              {tab === 'ai' ? <AiTab siteName={draft.site.name} /> : null}
              {tab === 'backup' ? <BackupTab dirty={dirty} /> : null}

              {/* Mounted whether or not it is the visible tab, unlike the
                  others. Everything on it is the result of a request to
                  another website -- an index that was read, a selection made
                  over forty rows -- and glancing at the Site tab should not
                  throw that away and make somebody fetch it again. */}
              <div className={cn('space-y-6', tab !== 'import' && 'hidden')}>
                <ImportTab draft={draft} />
              </div>
              </OpenTexts>
            </div>
          </div>
        )}

        <footer className="flex items-center gap-2 border-t border-fd-border px-5 py-3">
          <span className="flex-1 font-mono text-xs text-fd-muted-foreground">
            docs.config.json
            {dirty ? <span className="ms-2 font-sans text-fd-warning">{t.unsaved}</span> : null}
          </span>
          <button
            type="button"
            onClick={() => void requestClose()}
            className="rounded-lg px-3 py-1.5 text-sm hover:bg-fd-accent"
          >
            {t.close}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving || !draft}
            className="flex items-center gap-1.5 rounded-lg bg-fd-primary px-3 py-1.5 text-sm font-medium text-fd-primary-foreground disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : saved ? (
              <Check className="size-3.5" />
            ) : null}
            {saved ? t.saved : t.save}
          </button>
        </footer>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Tabs                                                                      */
/* -------------------------------------------------------------------------- */

interface TabProps {
  draft: SiteConfig;
  patch: (next: Partial<SiteConfig>) => void;
}

function SiteTab({ draft, patch }: TabProps) {
  const t = useStrings().settings.site;
  // changes when a save lands, which is when the drawn card can have changed
  const saved = useEditorStore((state) => state.siteConfig);
  const previewKey = useMemo(
    () => [...JSON.stringify([saved?.site, saved?.social, saved?.theme])].reduce(
      (hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0,
      0,
    ),
    [saved],
  );

  return (
    <>
      <Section title={t.title} hint={t.hint}>
        <Field label={t.name}>
          <Input
            value={draft.site.name}
            onChange={(name) => patch({ site: { ...draft.site, name } })}
            placeholder={t.namePlaceholder}
          />
        </Field>
        <Field label={t.description}>
          <Input
            value={draft.site.description}
            onChange={(description) => patch({ site: { ...draft.site, description } })}
            placeholder={t.descriptionPlaceholder}
          />
        </Field>
        <Field label={t.browserTitle} hint={t.browserTitleHint}>
          <Input
            value={draft.site.title}
            onChange={(title) => patch({ site: { ...draft.site, title } })}
            placeholder={draft.site.name || t.namePlaceholder}
          />
        </Field>
        <Field label={t.url} hint={t.urlHint}>
          <Input
            value={draft.site.url}
            onChange={(url) => patch({ site: { ...draft.site, url } })}
            placeholder="https://docs.example.com"
            mono
          />
        </Field>
        <ImageField
          label={t.favicon}
          hint={t.faviconHint}
          failed={t.faviconFailed}
          accept="image/svg+xml,image/png,image/x-icon,image/vnd.microsoft.icon"
          value={draft.site.favicon}
          onChange={(favicon) => patch({ site: { ...draft.site, favicon } })}
          placeholder={DEFAULT_FAVICON}
          empty={<img src={DEFAULT_FAVICON} alt="" className="size-5 object-contain" />}
        />
        <ImageField
          label={t.logo}
          hint={t.logoHint}
          failed={t.logoFailed}
          accept="image/svg+xml,image/png,image/jpeg,image/webp,image/avif,image/gif"
          value={draft.site.logo}
          onChange={(logo) => patch({ site: { ...draft.site, logo } })}
          placeholder="/logo.svg"
          empty={<Logomark className="size-5" />}
        />
        {/* the bundled mark never spells the name, so there is nothing to
            turn off until a logo of the author's own is in place */}
        {draft.site.logo ? (
          <Toggle
            label={t.showName}
            hint={t.showNameHint}
            checked={draft.site.showName}
            onChange={(showName) => patch({ site: { ...draft.site, showName } })}
          />
        ) : null}
      </Section>

      <Section title={t.social} hint={t.socialHint}>
        <ImageField
          label={t.socialImage}
          hint={t.socialImageHint}
          failed={t.socialImageFailed}
          // no SVG: the apps that draw previews do not render one
          accept="image/png,image/jpeg"
          value={draft.social.image}
          onChange={(image) => patch({ social: { ...draft.social, image } })}
          placeholder="/og/site.png"
          empty={<ImageIcon className="size-4 text-fd-muted-foreground" />}
        />
        {/* the card's own words, which an uploaded picture does not use --
            but the text beside the picture in the preview still does */}
        <Field label={t.socialTitle}>
          <Input
            value={draft.social.title}
            onChange={(title) => patch({ social: { ...draft.social, title } })}
            placeholder={draft.site.title || draft.site.name}
          />
        </Field>
        <Field label={t.socialDescription}>
          <Input
            value={draft.social.description}
            onChange={(description) => patch({ social: { ...draft.social, description } })}
            placeholder={draft.site.description}
          />
        </Field>
        <Field
          label={t.socialPreview}
          hint={draft.social.image ? undefined : t.socialPreviewHint}
        >
          <img
            // the saved settings' fingerprint, so the picture is fetched again
            // after a save rather than served from the browser's copy
            src={draft.social.image || `/og/site.png?t=${previewKey}`}
            alt=""
            className="aspect-[1200/630] w-full max-w-sm rounded-md border border-fd-border bg-fd-muted object-cover"
          />
        </Field>
      </Section>

      <Section title={t.theme}>
        <Field label={t.accent} hint={t.accentHint}>
          <div className="flex items-center gap-2">
            <Input
              value={draft.theme.accentColor}
              onChange={(accentColor) =>
                patch({ theme: { ...draft.theme, accentColor } })
              }
              placeholder="#5865F2"
              mono
            />
            <span
              aria-hidden
              className="size-7 shrink-0 rounded-md border border-fd-border"
              style={{ background: draft.theme.accentColor || 'var(--color-fd-primary)' }}
            />
          </div>
        </Field>

        <DarkModeField
          value={draft.theme.darkPreset}
          onChange={(darkPreset) => patch({ theme: { ...draft.theme, darkPreset } })}
        />
      </Section>
    </>
  );
}

/**
 * The home page: what `/` does, and what the page shows when it is shown.
 *
 * The first section decides whether there is a home page at all -- the docs
 * can take `/` over, or `/` can redirect -- and the rest is hidden or flagged
 * accordingly, rather than offering switches for a page nobody will see.
 */
function HomeTab({ draft, patch }: TabProps) {
  const site = useStrings().settings.site;
  const t = useStrings().settings.home;
  const tree = useEditorStore((state) => state.tree);
  const home = draft.home;
  const set = (next: Partial<SiteConfig['home']>) => patch({ home: { ...home, ...next } });

  // The bands the home page can draw: loose pages at the root, then one per
  // top-level folder -- the same reading of the tree as `getWikiSections`.
  const sections = [
    ...(tree.some((entry) => entry.kind === 'page' && !/^index\.mdx?$/i.test(entry.name))
      ? [{ id: 'root', title: t.rootSection, folder: null }]
      : []),
    ...tree
      .filter((entry) => entry.kind === 'folder')
      .map((entry) => ({ id: entry.name, title: entry.title, folder: entry })),
  ];

  // there is a home page unless the docs index has taken `/` over
  const hasHome = !home.docsAtRoot || home.keepHome;

  const toggleSection = (id: string, shown: boolean) =>
    set({
      hiddenSections: shown
        ? home.hiddenSections.filter((hidden) => hidden !== id)
        : [...new Set([...home.hiddenSections, id])],
    });

  return (
    <>
      <Section title={site.home} hint={site.homeHint}>
        <Toggle
          label={site.docsAtRoot}
          hint={site.docsAtRootHint}
          checked={home.docsAtRoot}
          onChange={(docsAtRoot) => set({ docsAtRoot })}
        />
        {home.docsAtRoot ? (
          <>
            <p className="text-xs text-fd-muted-foreground">{site.docsAtRootNote}</p>
            <Toggle
              label={site.keepHome}
              hint={site.keepHomeHint}
              checked={home.keepHome}
              onChange={(keepHome) => set({ keepHome })}
            />
            {home.keepHome ? (
              <Field
                label={site.indexSlug}
                hint={site.indexSlugHint(`/${slugifyPath(home.indexSlug) || 'index'}`)}
              >
                <Input
                  value={home.indexSlug}
                  onChange={(indexSlug) => set({ indexSlug })}
                  placeholder="index"
                  mono
                />
              </Field>
            ) : null}
          </>
        ) : null}
        {hasHome ? (
          <Field label={site.homeRedirect} hint={site.homeRedirectHint}>
            <Input
              value={home.redirect}
              onChange={(redirect) => set({ redirect })}
              placeholder="/docs"
              mono
            />
          </Field>
        ) : null}
      </Section>

      {!hasHome ? (
        <p className="text-sm text-fd-muted-foreground">{t.replaced}</p>
      ) : (
        <>
          {home.redirect.trim() ? (
            <p className="rounded-lg border border-fd-warning/30 bg-fd-warning/10 px-3 py-2 text-xs text-fd-warning">
              {t.redirected}
            </p>
          ) : null}

          <Section title={t.buttons}>
            <Field label={site.startUrl} hint={site.startUrlHint}>
              <Input
                value={home.startUrl}
                onChange={(startUrl) => set({ startUrl })}
                placeholder="/docs"
                mono
              />
            </Field>
            <Field label={t.helpUrl} hint={t.helpUrlHint}>
              <Input
                value={home.helpUrl}
                onChange={(helpUrl) => set({ helpUrl })}
                placeholder={draft.navigation.githubUrl || 'https://discord.gg/…'}
                mono
              />
            </Field>
            <Field label={t.helpActionUrl} hint={t.helpActionUrlHint}>
              <Input
                value={home.helpActionUrl}
                onChange={(helpActionUrl) => set({ helpActionUrl })}
                placeholder={home.startUrl || '/docs'}
                mono
              />
            </Field>
            <TextsLink group="home" />
          </Section>

          <Section title={t.sections} hint={t.sectionsHint}>
            <Toggle
              label={t.popular}
              hint={t.popularHint}
              checked={home.showPopular}
              onChange={(showPopular) => set({ showPopular })}
            />
            <Toggle
              label={t.cards}
              hint={t.cardsHint}
              checked={home.showSections}
              onChange={(showSections) => set({ showSections })}
            />
            {home.showSections ? (
              <div className="ms-6">
                <Toggle
                  label={t.foldersOnly}
                  hint={t.foldersOnlyHint}
                  checked={home.foldersOnly}
                  onChange={(foldersOnly) => set({ foldersOnly })}
                />
              </div>
            ) : null}
            {home.showSections && sections.length > 0 ? (
              <div className="ms-6 space-y-2 border-s border-fd-border ps-3">
                {sections
                  // loose pages are not a folder, so that view never draws them
                  .filter((section) => !(home.foldersOnly && section.id === 'root'))
                  .map((section) => (
                    <div key={section.id} className="space-y-1">
                      <Toggle
                        label={section.title}
                        checked={!home.hiddenSections.includes(section.id)}
                        onChange={(shown) => toggleSection(section.id, shown)}
                      />
                      {section.folder ? (
                        <FolderDescriptionField
                          path={section.folder.path}
                          saved={section.folder.description ?? ''}
                        />
                      ) : null}
                    </div>
                  ))}
                <p className="text-xs text-fd-muted-foreground">{t.folderDescriptionHint}</p>
              </div>
            ) : null}
            <Toggle
              label={t.recent}
              checked={home.showRecent}
              onChange={(showRecent) => set({ showRecent })}
            />
            <Toggle
              label={t.help}
              hint={t.helpHint}
              checked={home.showHelp}
              onChange={(showHelp) => set({ showHelp })}
            />
            <TextsLink group="sections" />
          </Section>

          <Section title={t.css} hint={t.cssHint}>
            <CodeArea
              label={t.css}
              value={home.css}
              onChange={(css) => set({ css })}
              placeholder={'#home-hero h1 {\n  letter-spacing: 0;\n}'}
            />
          </Section>
        </>
      )}
    </>
  );
}

function NavbarTab({ draft, patch }: TabProps) {
  const t = useStrings().settings.navbar;
  const nav = draft.navigation;
  const set = (next: Partial<SiteConfig['navigation']>) =>
    patch({ navigation: { ...nav, ...next } });

  return (
    <>
      <Section title={t.title} hint={t.hint}>
        <Toggle
          label={t.sectionLinks}
          hint={t.sectionLinksHint}
          checked={nav.showSectionLinks}
          onChange={(showSectionLinks) => set({ showSectionLinks })}
        />
        <Toggle
          label={t.search}
          hint={t.searchHint}
          checked={nav.showSearch}
          onChange={(showSearch) => set({ showSearch })}
        />
        {nav.showSearch ? (
          <div className="ms-6">
            <TextsLink group="search" />
          </div>
        ) : null}
        <Toggle
          label={t.themeToggle}
          checked={nav.showThemeToggle}
          onChange={(showThemeToggle) => set({ showThemeToggle })}
        />
        <Toggle
          label={t.editorLink}
          hint={t.editorLinkHint}
          checked={nav.showEditorLink}
          onChange={(showEditorLink) => set({ showEditorLink })}
        />
      </Section>

      <Section title={t.github}>
        <Field label={t.repositoryUrl} hint={t.repositoryUrlHint}>
          <Input
            value={nav.githubUrl}
            onChange={(githubUrl) => set({ githubUrl })}
            placeholder="https://github.com/owner/repo"
            mono
          />
        </Field>
      </Section>

      <Section title={t.customLinks} hint={t.customLinksHint}>
        <NavLinkRows links={nav.links} onChange={(links) => set({ links })} />

        <Field label={t.buttonSide} hint={t.buttonSideHint}>
          <Select<NavButtonSide>
            value={nav.buttonSide}
            onChange={(buttonSide) => set({ buttonSide })}
            label={t.buttonSide}
            options={NAV_BUTTON_SIDES.map((side) => ({ value: side, label: t.buttonSides[side] }))}
            className="w-56"
          />
        </Field>
      </Section>

      <Section title={t.css} hint={t.cssHint}>
        <CodeArea
          label={t.css}
          value={nav.css}
          onChange={(css) => set({ css })}
          placeholder={'#nd-nav, #nd-subnav {\n  border-bottom-color: transparent;\n}'}
        />
      </Section>
    </>
  );
}

function FooterTab({ draft, patch }: TabProps) {
  const t = useStrings().settings.footer;
  const footer = draft.footer;
  const set = (next: Partial<SiteConfig['footer']>) => patch({ footer: { ...footer, ...next } });

  // what the site falls back to, so the hint and the placeholder agree
  const copyright = `© ${new Date().getFullYear()} ${draft.site.name}.`;

  return (
    <>
      <Section title={t.title}>
        <Toggle label={t.show} checked={footer.enabled} onChange={(enabled) => set({ enabled })} />
        {footer.enabled ? (
          <Toggle
            label={t.showOnDocs}
            hint={t.showOnDocsHint}
            checked={footer.showOnDocs}
            onChange={(showOnDocs) => set({ showOnDocs })}
          />
        ) : null}

        <Field label={t.tagline} hint={t.taglineHint}>
          <Input
            value={footer.tagline}
            onChange={(tagline) => set({ tagline })}
            placeholder={draft.site.description}
          />
        </Field>

        <Field label={t.copyright} hint={t.copyrightHint(copyright)}>
          <Input
            value={footer.copyright}
            onChange={(value) => set({ copyright: value })}
            placeholder={copyright}
          />
        </Field>

        <Toggle
          label={t.showCredit}
          hint={t.showCreditHint}
          checked={footer.showCredit}
          onChange={(showCredit) => set({ showCredit })}
        />
        {footer.showCredit ? (
          <>
            <Field label={t.credit} hint={t.creditHint}>
              <div className="flex items-center gap-2">
                <Input
                  value={footer.credit}
                  onChange={(credit) => set({ credit })}
                  placeholder={t.creditPlaceholder}
                />
                {/* writes the token, so nobody has to remember how it is spelt */}
                <button
                  type="button"
                  title={t.creditHeart}
                  aria-label={t.creditHeart}
                  onClick={() =>
                    set({ credit: `${footer.credit.trimEnd()} ${HEART_TOKEN} `.trimStart() })
                  }
                  className="shrink-0 rounded-md p-1.5 text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-primary"
                >
                  <Heart className="size-3.5" />
                </button>
              </div>
            </Field>
            {/* the default line carries its own link */}
            {footer.credit.trim() ? (
              <Field label={t.creditUrl} hint={t.creditUrlHint}>
                <Input
                  value={footer.creditUrl}
                  onChange={(creditUrl) => set({ creditUrl })}
                  placeholder="https://example.com"
                  mono
                />
              </Field>
            ) : null}
          </>
        ) : null}
      </Section>

      <Section title={t.columns}>
        <Toggle
          label={t.docsSections}
          hint={t.docsSectionsHint}
          checked={footer.showSectionColumns}
          onChange={(showSectionColumns) => set({ showSectionColumns })}
        />
        <Toggle
          label={t.resources}
          hint={t.resourcesHint}
          checked={footer.showResources}
          onChange={(showResources) => set({ showResources })}
        />
      </Section>

      <Section title={t.customColumn} hint={t.customColumnHint}>
        <Field label={t.heading}>
          <Input
            value={footer.linksTitle}
            onChange={(linksTitle) => set({ linksTitle })}
            // the literal fallback in `site-footer.tsx`, not a translation
            placeholder="Links"
          />
        </Field>
        <LinkRows links={footer.links} onChange={(links) => set({ links })} />
      </Section>

      <Section title={t.css} hint={t.cssHint}>
        <CodeArea
          label={t.css}
          value={footer.css}
          onChange={(css) => set({ css })}
          placeholder={'#site-footer {\n  background: transparent;\n}'}
        />
      </Section>
    </>
  );
}

function PagesTab({ draft, patch }: TabProps) {
  const t = useStrings().settings.pages;
  const actions = draft.pageActions;
  const set = (next: Partial<SiteConfig['pageActions']>) =>
    patch({ pageActions: { ...actions, ...next } });

  return (
    <>
    <Section title={t.title} hint={t.hint}>
      <Toggle
        label={t.copyMarkdown}
        hint={t.copyMarkdownHint}
        checked={actions.copyMarkdown}
        onChange={(copyMarkdown) => set({ copyMarkdown })}
      />
      <Toggle
        label={t.openWith}
        hint={t.openWithHint}
        checked={actions.viewOptions}
        onChange={(viewOptions) => set({ viewOptions })}
      />
      <p className="text-xs text-fd-muted-foreground">{t.note}</p>
    </Section>

    <Section title={t.sidebar} hint={t.sidebarHint}>
      <Toggle
        label={t.openFolders}
        hint={t.openFoldersHint}
        checked={draft.sidebar.openFolders}
        onChange={(openFolders) => patch({ sidebar: { ...draft.sidebar, openFolders } })}
      />
    </Section>

    <Section title={t.images} hint={t.imagesHint}>
      <Toggle
        label={t.zoomImages}
        hint={t.zoomImagesHint}
        checked={draft.images.zoom}
        onChange={(zoom) => patch({ images: { ...draft.images, zoom } })}
      />
    </Section>

    <Section title={t.notFound} hint={t.notFoundHint}>
      <Field label={t.notFoundCss} hint={t.notFoundCssHint}>
        <CodeArea
          label={t.notFoundCss}
          value={draft.notFound.css}
          onChange={(css) => patch({ notFound: { ...draft.notFound, css } })}
          placeholder={'#not-found h1 {\n  letter-spacing: 0;\n}'}
        />
      </Field>
    </Section>
    </>
  );
}

/**
 * Everything about languages in one place: which ones the site is published
 * in, which is the main one, and every word a reader meets around the
 * content, written per language.
 */
function LanguagesTab({
  draft,
  patch,
  focus,
  onFocused,
}: TabProps & { focus: TextGroup | null; onFocused: () => void }) {
  const t = useStrings().settings.languages;
  const { i18n } = draft;
  const [code, setCode] = useState('');
  const [name, setName] = useState('');

  // the built-in languages, then the ones added here, in the order they were
  const known = [...new Set([...LOCALES.map((locale) => locale.code as string), ...i18n.locales])];
  const builtIn = (value: string) => LOCALES.some((locale) => locale.code === value);
  const labelOf = (value: string) => localeLabel(value, i18n.labels);

  const typed = code.trim().toLowerCase();
  const problem = !typed ? null : !isLocaleCode(typed) ? t.invalidCode : known.includes(typed) ? t.takenCode : null;

  const setMain = (value: string) => {
    // the main language is always published, or the site would have no pages
    const locales = [...new Set([value, ...i18n.locales])];
    patch({ i18n: { ...i18n, defaultLocale: value, locales } });
  };

  const togglePublished = (value: string, on: boolean) => {
    if (value === i18n.defaultLocale) return;

    const locales = on
      ? [...new Set([...i18n.locales, value])]
      : i18n.locales.filter((locale) => locale !== value);

    patch({ i18n: { ...i18n, locales } });
  };

  // An added language is published from the start: adding one is asking for it.
  const add = () => {
    if (!typed || problem) return;
    patch({
      i18n: {
        ...i18n,
        locales: [...i18n.locales, typed],
        labels: { ...i18n.labels, [typed]: name.trim() || typed },
      },
    });
    setCode('');
    setName('');
  };

  const remove = (value: string) => {
    const { [value]: _removed, ...labels } = i18n.labels;
    patch({ i18n: { ...i18n, locales: i18n.locales.filter((locale) => locale !== value), labels } });
  };

  return (
    <>
      <Section title={t.title} hint={t.hint}>
        <div
          className={cn(
            'rounded-xl border p-3 transition-colors',
            i18n.enabled ? 'border-fd-primary/30 bg-fd-primary/5' : 'border-fd-border',
          )}
        >
          <Toggle
            label={t.publishMore}
            hint={t.publishMoreHint}
            checked={i18n.enabled}
            onChange={(enabled) => patch({ i18n: { ...i18n, enabled } })}
          />
        </div>
      </Section>

      <Section title={t.list} hint={t.listHint}>
        <div className="divide-y divide-fd-border overflow-hidden rounded-xl border border-fd-border">
          {known.map((value) => {
            const main = value === i18n.defaultLocale;
            const published = main || i18n.locales.includes(value);
            const removable = !builtIn(value) && !main;
            // with one language served, the others are only being prepared
            const live = main || (published && i18n.enabled);

            return (
              <div key={value} className="flex items-center gap-3 px-3 py-2.5">
                <span
                  className={cn(
                    'grid h-7 min-w-10 shrink-0 place-items-center rounded-md px-1.5 font-mono text-[11px] font-semibold tracking-wide uppercase transition-colors',
                    main
                      ? 'bg-fd-primary text-fd-primary-foreground'
                      : live
                        ? 'bg-fd-primary/10 text-fd-primary'
                        : 'bg-fd-muted text-fd-muted-foreground',
                  )}
                >
                  {value}
                </span>

                <span className={cn('min-w-0 flex-1 transition-opacity', !live && 'opacity-60')}>
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <span className="truncate">{labelOf(value)}</span>
                    {main ? (
                      <span className="shrink-0 rounded-full bg-fd-primary/10 px-2 py-px text-[11px] font-medium text-fd-primary">
                        {t.mainBadge}
                      </span>
                    ) : null}
                  </span>
                  <span className="block truncate font-mono text-xs text-fd-muted-foreground">
                    {main ? '/docs/intro' : `/${value}/docs/intro`}
                  </span>
                </span>

                {main ? (
                  <span className="shrink-0 text-xs text-fd-muted-foreground">{t.alwaysOn}</span>
                ) : (
                  <span className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setMain(value)}
                      className="rounded-md px-2 py-1 text-xs text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground"
                    >
                      {t.makeMain}
                    </button>
                    {removable ? (
                      <button
                        type="button"
                        title={t.remove(labelOf(value))}
                        aria-label={t.remove(labelOf(value))}
                        onClick={() => remove(value)}
                        className="rounded-md p-1.5 text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-error"
                      >
                        <Trash className="size-3.5" />
                      </button>
                    ) : (
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs text-fd-muted-foreground hover:bg-fd-accent">
                        <Checkbox
                          checked={published}
                          onChange={(on) => togglePublished(value, on)}
                          aria-label={`${t.published}: ${labelOf(value)}`}
                        />
                        {t.published}
                      </label>
                    )}
                  </span>
                )}
              </div>
            );
          })}

          <div className="flex flex-wrap items-center gap-2 bg-fd-muted/30 px-3 py-2.5">
            <span className="grid h-7 min-w-10 shrink-0 place-items-center rounded-md border border-dashed border-fd-border text-fd-muted-foreground">
              <Plus className="size-3.5" />
            </span>
            <span className="w-24 shrink-0">
              <Input value={code} onChange={setCode} placeholder="es" label={t.code} mono onEnter={add} />
            </span>
            <span className="min-w-32 flex-1">
              <Input value={name} onChange={setName} placeholder={t.namePlaceholder} label={t.name} onEnter={add} />
            </span>
            <button
              type="button"
              disabled={!typed || problem !== null}
              onClick={add}
              className="shrink-0 rounded-lg bg-fd-primary px-3 py-1.5 text-sm font-medium text-fd-primary-foreground transition-opacity disabled:opacity-40"
            >
              {t.addButton}
            </button>
          </div>
        </div>

        {problem ? (
          <p className="text-xs text-fd-error">{problem}</p>
        ) : (
          <p className="text-xs text-fd-muted-foreground">{t.addHint}</p>
        )}
        {!i18n.enabled && known.length > 1 ? (
          <p className="text-xs text-fd-muted-foreground">{t.notEnabled}</p>
        ) : null}
        {known.some((value) => !builtIn(value) && value !== i18n.defaultLocale) ? (
          <p className="text-xs text-fd-muted-foreground">{t.removeHint}</p>
        ) : null}
      </Section>

      <TextsSection draft={draft} patch={patch} focus={focus} onFocused={onFocused} />

      <Section title={t.howItWorks}>
        <ul className="space-y-2 rounded-xl bg-fd-muted/40 p-3 text-xs leading-relaxed text-fd-muted-foreground">
          {[t.fallbackNote, t.mainNote, t.interfaceNote].map((note) => (
            <li key={note} className="flex gap-2">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              <span>{note}</span>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

type LocalizedText = SiteConfig['home']['startLabel'];

/** A reader-facing text: where it is kept, and what shows when it is left empty. */
interface TextField {
  area: 'home' | 'navigation' | 'maintenance';
  key: string;
  label: string;
  hint?: string;
  /** The built-in wording in `code`, which an empty field leaves in place. */
  fallback: (code: string) => string;
}

/** The number a pluralised built-in phrase is drawn with, taken back off. */
function wordAfter(count: number, phrase: string): string {
  return phrase.replace(new RegExp(`^${count}\\s*`), '');
}

/**
 * Every reader-facing text the settings hold, one language at a time.
 *
 * One language is edited at once rather than every language stacked under
 * every field: a translation is written by going through a language, and
 * the fields were otherwise a wall of near-identical rows. The placeholder
 * of each is what that language shows when it is left empty -- the built-in
 * wording, which for a language added in Settings is English.
 */
function TextsSection({
  draft,
  patch,
  focus,
  onFocused,
}: TabProps & { focus: TextGroup | null; onFocused: () => void }) {
  const s = useStrings().settings;
  const t = s.languages;
  const { i18n } = draft;
  const locales = i18n.enabled ? i18n.locales : [i18n.defaultLocale];

  const [chosen, setChosen] = useState(i18n.defaultLocale);
  const code = locales.includes(chosen) ? chosen : locales[0];

  const groups: { id: TextGroup; fields: TextField[] }[] = [
    {
      id: 'home',
      fields: [
        { area: 'home', key: 'startLabel', label: s.home.startLabel, fallback: (c) => builtInText(c).home.ctaStart },
        { area: 'home', key: 'helpHeading', label: s.home.helpHeading, fallback: (c) => builtInText(c).home.ctaHeading },
        { area: 'home', key: 'helpBody', label: s.home.helpBody, fallback: (c) => builtInText(c).home.ctaBody },
        { area: 'home', key: 'helpLabel', label: s.home.helpLabel, fallback: (c) => builtInText(c).home.ctaIssue },
        {
          area: 'home',
          key: 'helpActionLabel',
          label: s.home.helpActionLabel,
          hint: s.home.helpActionLabelHint,
          // the start button's own words, in this language, come first
          fallback: (c) => draft.home.startLabel[c] || builtInText(c).home.ctaStart,
        },
      ],
    },
    {
      id: 'sections',
      fields: [
        { area: 'home', key: 'browseAllLabel', label: s.home.browseAllLabel, fallback: (c) => builtInText(c).home.browseAll },
        {
          area: 'home',
          key: 'articleLabel',
          label: s.home.articleLabel,
          hint: s.home.articleLabelHint,
          fallback: (c) => wordAfter(1, builtInText(c).home.articles(1)),
        },
        {
          area: 'home',
          key: 'articlesLabel',
          label: s.home.articlesLabel,
          hint: s.home.articlesLabelHint,
          fallback: (c) => wordAfter(3, builtInText(c).home.articles(3)),
        },
        { area: 'home', key: 'recentHeading', label: s.home.recentHeading, fallback: (c) => builtInText(c).home.recentHeading },
        { area: 'home', key: 'recentHint', label: s.home.recentHint, fallback: (c) => builtInText(c).home.recentHint },
      ],
    },
    {
      id: 'search',
      fields: [
        { area: 'navigation', key: 'searchLabel', label: s.navbar.searchLabel, fallback: (c) => builtInText(c).home.searchPlaceholder },
        {
          area: 'navigation',
          key: 'searchEmpty',
          label: s.navbar.searchEmpty,
          fallback: (c) => fumadocsText(c)['No results found(search dialog)'] ?? '',
        },
      ],
    },
    {
      id: 'maintenance',
      fields: [
        { area: 'maintenance', key: 'title', label: s.maintenance.heading, fallback: (c) => builtInText(c).maintenance.title },
        { area: 'maintenance', key: 'message', label: s.maintenance.message, fallback: (c) => builtInText(c).maintenance.message },
      ],
    },
  ];

  const read = (field: TextField): LocalizedText =>
    (draft[field.area] as unknown as Record<string, LocalizedText>)[field.key] ?? {};

  const write = (field: TextField, text: string) =>
    patch({
      [field.area]: { ...draft[field.area], [field.key]: { ...read(field), [code]: text } },
    } as Partial<SiteConfig>);

  const fields = groups.flatMap((group) => group.fields);
  const written = (language: string) =>
    fields.filter((field) => (read(field)[language] ?? '').trim()).length;

  // Arriving from another tab's link: scroll to its group and mark it for a
  // moment, so the eye lands on the fields that were asked for.
  const [marked, setMarked] = useState<TextGroup | null>(null);
  const arrived = useEffectEvent(onFocused);
  useEffect(() => {
    if (!focus) return;
    document.getElementById(`texts-${focus}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    setMarked(focus);
    arrived();
  }, [focus]);

  useEffect(() => {
    if (!marked) return;
    const timer = window.setTimeout(() => setMarked(null), 1600);
    return () => window.clearTimeout(timer);
  }, [marked]);

  return (
    <Section title={t.texts} hint={t.textsHint}>
      {locales.length > 1 ? (
        <div className="sticky -top-5 z-10 -mx-5 flex flex-wrap items-center justify-between gap-2 border-b border-fd-border bg-fd-background/95 px-5 py-2 backdrop-blur">
          <LanguageSlider
            label={t.editing}
            value={code}
            onChange={setChosen}
            options={locales.map((value) => ({
              value,
              label: locales.length > 3 ? value.toUpperCase() : localeLabel(value, i18n.labels),
              title: localeLabel(value, i18n.labels),
            }))}
          />
          <span className="text-xs text-fd-muted-foreground tabular-nums">
            {t.filled(written(code), fields.length)}
          </span>
        </div>
      ) : null}

      {/* keyed by language, so a switch fades the fields in rather than
          swapping the words under a field that keeps its focus */}
      <div key={code} lang={code} className="fd-ed-fade-in space-y-3">
        {groups.map((group) => (
          <div
            key={group.id}
            id={`texts-${group.id}`}
            className={cn(
              'scroll-mt-16 rounded-xl border p-4 transition-[border-color,box-shadow] duration-500',
              marked === group.id
                ? 'border-fd-primary/50 shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-fd-primary)_20%,transparent)]'
                : 'border-fd-border',
            )}
          >
            <div className="mb-3">
              <h4 className="text-sm font-medium">{t.groups[group.id].title}</h4>
              <p className="text-xs text-fd-muted-foreground">{t.groups[group.id].hint}</p>
            </div>
            <div className="space-y-3">
              {group.fields.map((field) => (
                <Field key={field.key} label={field.label} hint={field.hint}>
                  <Input
                    value={read(field)[code] ?? ''}
                    onChange={(text) => write(field, text)}
                    placeholder={field.fallback(code)}
                  />
                </Field>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

/**
 * Which language is being edited: a segmented control whose highlight
 * slides to the option chosen. Arrow keys move between the options, as in
 * any radio group.
 */
function LanguageSlider({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; title: string }[];
}) {
  const { ref, style, ready } = useSlidingThumb<HTMLDivElement>(value);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.value === value);
    const next = options[(index + step + options.length) % options.length];
    onChange(next.value);
    ref.current?.querySelector<HTMLElement>(`[data-thumb="${next.value}"]`)?.focus();
  };

  return (
    <div
      ref={ref}
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="relative isolate inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-fd-border bg-fd-muted/40 p-0.5"
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-0 left-0 -z-10 rounded-full bg-fd-background shadow-sm ring-1 ring-fd-border motion-reduce:transition-none',
          !ready && 'hidden',
        )}
        style={style}
      />
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            data-thumb={option.value}
            title={option.title}
            onClick={() => onChange(option.value)}
            className={cn(
              'shrink-0 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-300',
              active
                ? cn('text-fd-foreground', !ready && 'bg-fd-background shadow-sm')
                : 'text-fd-muted-foreground hover:text-fd-foreground',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Analytics and chat on the published site, and custom code for anything
 * else. A field holding something that is not an ID says so here, because
 * saving would quietly drop it.
 */
function IntegrationsTab({ draft, patch }: TabProps) {
  const t = useStrings().settings.integrations;
  const value = draft.integrations;
  const set = (next: Partial<SiteConfig['integrations']>) =>
    patch({ integrations: { ...value, ...next } });

  /** A problem with a filled-in value, or nothing. */
  const problem = (text: string, valid: (text: string) => boolean, message = t.invalidId) =>
    text.trim() && !valid(text) ? <p className="text-xs text-fd-error">{message}</p> : null;

  return (
    <>
      <p className="rounded-lg border border-fd-border bg-fd-muted/40 px-3 py-2 text-xs leading-relaxed text-fd-muted-foreground">
        {t.intro}
      </p>

      <Section title={t.analytics} hint={t.analyticsHint}>
        <ServiceCard name="Umami" href="https://umami.is" on={isServiceUuid(value.umami.websiteId)} t={t}>
          <Field label={t.umamiWebsiteId} hint={t.umamiWebsiteIdHint}>
            <Input
              value={value.umami.websiteId}
              onChange={(websiteId) => set({ umami: { ...value.umami, websiteId } })}
              placeholder="00000000-0000-0000-0000-000000000000"
              mono
            />
          </Field>
          {problem(value.umami.websiteId, isServiceUuid)}
          <Field label={t.umamiScriptUrl} hint={t.umamiScriptUrlHint}>
            <Input
              value={value.umami.scriptUrl}
              onChange={(scriptUrl) => set({ umami: { ...value.umami, scriptUrl } })}
              placeholder="https://cloud.umami.is/script.js"
              mono
            />
          </Field>
          {problem(value.umami.scriptUrl, isScriptUrl, t.invalidUrl)}
        </ServiceCard>

        <ServiceCard
          name="Google Analytics"
          href="https://analytics.google.com"
          on={isMeasurementId(value.googleAnalytics.measurementId)}
          t={t}
        >
          <Field label={t.gaId} hint={t.gaIdHint}>
            <Input
              value={value.googleAnalytics.measurementId}
              onChange={(measurementId) => set({ googleAnalytics: { measurementId } })}
              placeholder="G-XXXXXXXXXX"
              mono
            />
          </Field>
          {problem(value.googleAnalytics.measurementId, isMeasurementId)}
        </ServiceCard>

        <Toggle
          label={t.trackPrivate}
          hint={t.trackPrivateHint}
          checked={value.trackPrivatePages}
          onChange={(trackPrivatePages) => set({ trackPrivatePages })}
        />
      </Section>

      <Section title={t.chat} hint={t.chatHint}>
        <ServiceCard name="Intercom" href="https://www.intercom.com" on={isIntercomAppId(value.intercom.appId)} t={t}>
          <Field label={t.intercomAppId} hint={t.intercomAppIdHint}>
            <Input
              value={value.intercom.appId}
              onChange={(appId) => set({ intercom: { ...value.intercom, appId } })}
              placeholder="abc12345"
              mono
            />
          </Field>
          {problem(value.intercom.appId, isIntercomAppId)}
          <Field label={t.intercomRegion}>
            <Select<IntercomRegion>
              value={value.intercom.region}
              onChange={(region) => set({ intercom: { ...value.intercom, region } })}
              label={t.intercomRegion}
              options={INTERCOM_REGIONS.map((region) => ({ value: region, label: t.regions[region] }))}
              className="w-56"
            />
          </Field>
        </ServiceCard>

        <ServiceCard name="Crisp" href="https://crisp.chat" on={isServiceUuid(value.crisp.websiteId)} t={t}>
          <Field label={t.crispWebsiteId} hint={t.crispWebsiteIdHint}>
            <Input
              value={value.crisp.websiteId}
              onChange={(websiteId) => set({ crisp: { websiteId } })}
              placeholder="00000000-0000-0000-0000-000000000000"
              mono
            />
          </Field>
          {problem(value.crisp.websiteId, isServiceUuid)}
        </ServiceCard>
      </Section>

      <Section title={t.custom} hint={t.customHint}>
        <Field label={t.customHead} hint={t.customHeadHint}>
          <CodeArea
            label={t.customHead}
            value={value.customHead}
            onChange={(customHead) => set({ customHead })}
            placeholder={'<script defer src="https://example.com/widget.js"></script>'}
          />
        </Field>
        <Field label={t.customBody} hint={t.customBodyHint}>
          <CodeArea
            label={t.customBody}
            value={value.customBody}
            onChange={(customBody) => set({ customBody })}
            placeholder={'<script>\n  window.example = { id: "..." };\n</script>'}
          />
        </Field>
        <p className="flex items-start gap-2 rounded-lg border border-fd-warning/30 bg-fd-warning/10 px-3 py-2 text-xs text-fd-warning">
          <AlertTriangle className="mt-px size-3.5 shrink-0" />
          {t.customWarning}
        </p>
      </Section>

      <p className="text-xs leading-relaxed text-fd-muted-foreground">{t.consent}</p>
    </>
  );
}

/** One service: its name, whether it is on, and the fields that turn it on. */
function ServiceCard({
  name,
  href,
  on,
  t,
  children,
}: {
  name: string;
  href: string;
  on: boolean;
  t: { on: string; off: string };
  children: ReactNode;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-fd-border p-4">
      <div className="flex items-center justify-between gap-3">
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="text-sm font-medium hover:text-fd-primary hover:underline"
        >
          {name}
        </a>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium',
            on ? 'bg-fd-primary/10 text-fd-primary' : 'bg-fd-muted text-fd-muted-foreground',
          )}
        >
          <span className={cn('size-1.5 rounded-full', on ? 'bg-fd-primary' : 'bg-fd-muted-foreground/50')} />
          {on ? t.on : t.off}
        </span>
      </div>
      {children}
    </div>
  );
}

/**
 * The Discord roles a page or a folder can be restricted to.
 *
 * Only the list to choose from lives here. Which roles a page asks for is
 * written in the page (a folder's, in its `meta.json`) from the lock in the
 * page tree, so it moves and is renamed with the page.
 */
function AccessTab({ draft, patch }: TabProps) {
  const t = useStrings().settings.access;
  const discordRoles = useEditorStore((state) => state.discordRoles);
  const roles = draft.access.roles;
  const set = (next: SiteConfig['access']['roles']) => patch({ access: { roles: next } });

  const update = (index: number, next: Partial<(typeof roles)[number]>) =>
    set(roles.map((role, i) => (i === index ? { ...role, ...next } : role)));

  return (
    <>
      <Section title={t.title} hint={t.hint}>
        {discordRoles === false ? (
          <p className="rounded-lg border border-fd-warning/30 bg-fd-warning/10 px-3 py-2 text-xs text-fd-warning">
            {t.notConfigured}
          </p>
        ) : null}

        <div className="space-y-2">
          {roles.map((role, index) => {
            const invalid = role.id !== '' && !isRoleId(role.id);

            return (
              <div key={index}>
                <div className="flex items-center gap-2">
                  <Input
                    value={role.name}
                    onChange={(name) => update(index, { name })}
                    placeholder={t.namePlaceholder}
                  />
                  <Input
                    value={role.id}
                    // pasted from Discord, often with a space or a line break
                    onChange={(id) => update(index, { id: id.trim() })}
                    placeholder={t.idPlaceholder}
                    mono
                  />
                  <button
                    type="button"
                    title={t.remove}
                    onClick={() => set(roles.filter((_, i) => i !== index))}
                    className="shrink-0 rounded-md p-1.5 text-fd-muted-foreground hover:text-fd-error"
                  >
                    <Trash className="size-3.5" />
                  </button>
                </div>
                {invalid ? <p className="mt-1 text-xs text-fd-error">{t.invalidId}</p> : null}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => set([...roles, { id: '', name: '' }])}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-sm text-fd-muted-foreground hover:bg-fd-accent"
          >
            <Plus className="size-3.5" />
            {t.add}
          </button>
          <p className="text-xs text-fd-muted-foreground">{t.idHint}</p>
          <p className="text-xs text-fd-muted-foreground">{t.note}</p>
        </div>
      </Section>

      <Section title={t.howTitle} hint={t.how}>
        {null}
      </Section>
    </>
  );
}

function MaintenanceTab({ draft, patch }: TabProps) {
  const t = useStrings().settings.maintenance;
  const maintenance = draft.maintenance;
  const set = (next: Partial<SiteConfig['maintenance']>) =>
    patch({ maintenance: { ...maintenance, ...next } });

  return (
    <>
    <Section title={t.title}>
      <Toggle
        label={t.replace}
        hint={t.replaceHint}
        checked={maintenance.enabled}
        onChange={(enabled) => set({ enabled })}
      />

      <TextsLink group="maintenance" />

      {maintenance.enabled ? (
        <p className="rounded-lg border border-fd-warning/30 bg-fd-warning/10 px-3 py-2 text-xs text-fd-warning">
          {t.warning}
        </p>
      ) : null}
    </Section>

    <Section title={t.css} hint={t.cssHint}>
      <CodeArea
        label={t.css}
        value={maintenance.css}
        onChange={(css) => set({ css })}
        placeholder={'#maintenance-screen {\n  background: #0b0b0f;\n}'}
      />
    </Section>
    </>
  );
}

/**
 * The MCP endpoint, for an AI to edit the site with: its API keys, what each
 * may do, and what to paste into a client. Not part of the settings draft --
 * the keys are secrets kept apart from `docs.config.json` -- so every button
 * here acts at once rather than on Save.
 */
function AiTab({ siteName }: { siteName: string }) {
  const t = useStrings().settings.ai;
  const [status, setStatus] = useState<McpStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // the form open in place of a key (its id), or for a new one
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  // the key whose token and connection snippets are showing
  const [open, setOpen] = useState<string | null>(null);
  // a key just made: its token starts uncovered, since it is about to be copied
  const [fresh, setFresh] = useState<string | null>(null);

  useEffect(() => {
    api.mcpStatus().then(setStatus, (reason: unknown) => setError(String(reason instanceof Error ? reason.message : reason)));
  }, []);

  const act = async (action: () => Promise<McpStatus>): Promise<McpStatus | null> => {
    setError(null);
    setBusy(true);
    try {
      const next = await action();
      setStatus(next);
      return next;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      return null;
    } finally {
      setBusy(false);
    }
  };

  if (!status) {
    return (
      <Section title={t.title} hint={t.hint}>
        {error ? <p className="text-xs text-fd-error">{error}</p> : <p className="text-xs text-fd-muted-foreground">…</p>}
      </Section>
    );
  }

  return (
    <>
      <Section title={t.title} hint={t.hint}>
        <p className="flex items-center gap-2 text-sm">
          <span className={cn('size-2 rounded-full', status.enabled ? 'bg-fd-success' : 'bg-fd-muted-foreground')} />
          {status.enabled ? t.on : t.off}
        </p>
        {status.env ? <p className="text-xs text-fd-muted-foreground">{t.fromEnv}</p> : null}
      </Section>

      <Section title={t.keys} hint={t.keysHint}>
        {error ? <p className="text-xs text-fd-error">{error}</p> : null}

        <div className="space-y-2">
          {status.keys.length === 0 && editing !== 'new' ? (
            <p className="text-xs text-fd-muted-foreground">{t.noKeys}</p>
          ) : null}

          {status.keys.map((key) =>
            editing === key.id ? (
              <KeyForm
                key={key.id}
                initial={key}
                defaultName={key.name}
                tools={status.tools}
                busy={busy}
                onCancel={() => setEditing(null)}
                onSave={async (input) => {
                  if (await act(() => api.mcpUpdate(key.id, input))) setEditing(null);
                }}
              />
            ) : (
              <KeyCard
                key={key.id}
                mcpKey={key}
                tools={status.tools}
                siteName={siteName}
                open={open === key.id}
                revealed={fresh === key.id}
                onToggle={() => setOpen((current) => (current === key.id ? null : key.id))}
                onEdit={() => setEditing(key.id)}
                onRegenerate={async () => {
                  if (!(await askConfirm({ title: t.regenerate, message: t.regenerateConfirm, confirmLabel: t.regenerate }))) return;
                  if (await act(() => api.mcpRegenerate(key.id))) {
                    setOpen(key.id);
                    setFresh(key.id);
                  }
                }}
                onDelete={async () => {
                  if (!(await askConfirm({ title: t.delete, message: t.deleteConfirm(key.name), confirmLabel: t.delete, danger: true }))) return;
                  await act(() => api.mcpDelete(key.id));
                }}
              />
            ),
          )}

          {editing === 'new' ? (
            <KeyForm
              initial={null}
              defaultName={t.defaultName(status.keys.length + 1)}
              tools={status.tools}
              busy={busy}
              onCancel={() => setEditing(null)}
              onSave={async (input) => {
                const next = await act(() => api.mcpCreate(input));
                if (!next) return;
                setEditing(null);
                setOpen(next.created ?? null);
                setFresh(next.created ?? null);
              }}
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditing('new')}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-sm text-fd-muted-foreground hover:bg-fd-accent"
            >
              <Plus className="size-3.5" />
              {t.newKey}
            </button>
          )}
        </div>
      </Section>
    </>
  );
}

type McpTools = McpStatus['tools'];

/** The tools a set of permissions is offered -- what the server will list for it. */
function offeredTools(tools: McpTools, permissions: readonly McpPermission[]): string[] {
  return tools.filter((tool) => tool.needs.some((need) => permissions.includes(need))).map((tool) => tool.name);
}

/** One key, folded to a line; open, its token and what to paste into a client. */
function KeyCard({
  mcpKey,
  tools,
  siteName,
  open,
  revealed,
  onToggle,
  onEdit,
  onRegenerate,
  onDelete,
}: {
  mcpKey: McpKey;
  tools: McpTools;
  siteName: string;
  open: boolean;
  revealed: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onRegenerate: () => void;
  onDelete: () => void;
}) {
  const t = useStrings().settings.ai;
  const locale = useLocale();
  const [shown, setShown] = useState(revealed);
  const [copied, setCopied] = useState<string | null>(null);

  // a new token, from "New token", comes in uncovered like a new key's
  useEffect(() => {
    if (revealed) setShown(true);
  }, [revealed, mcpKey.token]);

  const preset = presetOf(mcpKey.permissions);
  const summary = [
    preset ? t.presets[preset] : t.custom,
    mcpKey.folders.length > 0 ? mcpKey.folders.join(', ') : t.wholeSite,
    t.created(new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(mcpKey.createdAt)),
    mcpKey.lastUsedAt ? t.lastUsed(ago(mcpKey.lastUsedAt, locale, t.justNow)) : t.neverUsed,
  ].join(' · ');

  const endpoint = typeof window === 'undefined' ? '/api/mcp' : `${window.location.origin}/api/mcp`;
  const name = slugify(siteName) || 'docs';
  const token = shown ? mcpKey.token : '<token>';
  const snippets = [
    {
      key: 'claude',
      label: t.claudeCode,
      text: `claude mcp add --transport http ${name} ${endpoint} --header "Authorization: Bearer ${token}"`,
    },
    {
      key: 'json',
      label: t.jsonConfig,
      text: JSON.stringify(
        { mcpServers: { [name]: { type: 'http', url: endpoint, headers: { Authorization: `Bearer ${token}` } } } },
        null,
        2,
      ),
    },
  ];

  const copy = async (which: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      setTimeout(() => setCopied((current) => (current === which ? null : current)), 1500);
    } catch {
      // a browser without clipboard access still shows the text to select
    }
  };

  const small = 'shrink-0 rounded-md border border-fd-border px-2 py-1 text-xs hover:bg-fd-accent';

  return (
    <div className="rounded-lg border border-fd-border">
      <div className="flex items-start gap-2 p-3">
        <KeyRound className="mt-0.5 size-4 shrink-0 text-fd-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{mcpKey.name}</p>
          <p className="text-xs text-fd-muted-foreground [overflow-wrap:anywhere]">{summary}</p>
        </div>
        <button type="button" onClick={onToggle} aria-expanded={open} className={cn(small, open && 'bg-fd-accent')}>
          {t.connectKey}
        </button>
        <button type="button" onClick={onEdit} className={small}>
          {t.edit}
        </button>
        <button
          type="button"
          title={t.delete}
          aria-label={t.delete}
          onClick={onDelete}
          className="shrink-0 rounded-md p-1.5 text-fd-muted-foreground hover:text-fd-error"
        >
          <Trash className="size-3.5" />
        </button>
      </div>

      {open ? (
        <div className="space-y-3 border-t border-fd-border p-3">
          <div className="space-y-1">
            <span className="text-sm font-medium">{t.token}</span>
            <span className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-md border border-fd-border bg-fd-muted px-2 py-1 font-mono text-xs">
                {shown ? mcpKey.token : '•'.repeat(24)}
              </code>
              <button type="button" onClick={() => setShown((value) => !value)} className={small}>
                {shown ? t.hide : t.show}
              </button>
              <button type="button" onClick={() => void copy('token', mcpKey.token)} className={small}>
                {copied === 'token' ? t.copied : t.copy}
              </button>
              <button type="button" onClick={onRegenerate} className={small}>
                {t.regenerate}
              </button>
            </span>
            <span className="block text-xs text-fd-muted-foreground">{t.tokenHint}</span>
          </div>

          <div className="space-y-2">
            <div>
              <span className="text-sm font-medium">{t.connect}</span>
              <span className="block text-xs text-fd-muted-foreground">{t.connectHint}</span>
            </div>
            {snippets.map((snippet) => (
              <div key={snippet.key} className="space-y-1">
                <span className="flex items-center justify-between text-xs font-medium">
                  {snippet.label}
                  <button
                    type="button"
                    // copied with the real token even while it is covered on screen
                    onClick={() => void copy(snippet.key, snippet.text.replaceAll('<token>', mcpKey.token))}
                    className="rounded-md border border-fd-border px-2 py-0.5 text-xs font-normal hover:bg-fd-accent"
                  >
                    {copied === snippet.key ? t.copied : t.copy}
                  </button>
                </span>
                <pre className="overflow-x-auto rounded-lg border border-fd-border bg-fd-muted p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {snippet.text}
                </pre>
              </div>
            ))}
          </div>

          <div>
            <span className="text-sm font-medium">{t.offered}</span>
            <span className="block text-xs text-fd-muted-foreground">{t.offeredHint}</span>
            <p className="mt-1 font-mono text-xs leading-relaxed text-fd-muted-foreground">
              {offeredTools(tools, mcpKey.permissions).join(', ')}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * A key's name, permissions and folders, for a new key or in place of one
 * being changed. The presets only tick boxes: what is saved is always the
 * boxes, so a preset is a starting point and never a hidden rule.
 */
function KeyForm({
  initial,
  defaultName,
  tools,
  busy,
  onSave,
  onCancel,
}: {
  initial: McpKey | null;
  defaultName: string;
  tools: McpTools;
  busy: boolean;
  onSave: (input: McpKeyInput) => void;
  onCancel: () => void;
}) {
  const t = useStrings().settings.ai;
  const [name, setName] = useState(initial?.name ?? defaultName);
  const [permissions, setPermissions] = useState<McpPermission[]>(initial?.permissions ?? [...MCP_PRESETS.read]);
  const [scoped, setScoped] = useState((initial?.folders.length ?? 0) > 0);
  const [folders, setFolders] = useState<string[]>(initial?.folders ?? []);
  const [problem, setProblem] = useState<string | null>(null);

  const preset = presetOf(permissions);
  const toggle = (permission: McpPermission, on: boolean) => {
    setProblem(null);
    setPermissions(normalisePermissions(on ? [...permissions, permission] : permissions.filter((p) => p !== permission)));
  };

  const submit = () => {
    if (permissions.length === 0) return setProblem(t.choosePermission);
    const chosen = scoped ? normaliseFolders(folders) : [];
    if (scoped && chosen.length === 0) return setProblem(t.chooseFolder);
    onSave({ name: name.trim() || defaultName, permissions, folders: chosen });
  };

  return (
    <div className="space-y-4 rounded-lg border border-fd-primary/40 p-3">
      <Field label={t.name}>
        <Input value={name} onChange={setName} placeholder={t.namePlaceholder} onEnter={submit} />
      </Field>

      <div className="space-y-2">
        <span className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-medium">{t.access}</span>
          {preset ? null : <span className="text-xs text-fd-muted-foreground">{t.custom}</span>}
        </span>
        <div className="grid gap-2 sm:grid-cols-3">
          {(Object.keys(MCP_PRESETS) as McpPreset[]).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={preset === id}
              onClick={() => {
                setProblem(null);
                setPermissions([...MCP_PRESETS[id]]);
              }}
              className={cn(
                // a button centres its content; these read from the top, like the others
                'flex flex-col justify-start rounded-lg border px-2.5 py-2 text-left transition-colors',
                preset === id ? 'border-fd-primary bg-fd-primary/10' : 'border-fd-border hover:bg-fd-accent',
              )}
            >
              <span className="block text-sm font-medium">{t.presets[id]}</span>
              <span className="block text-xs text-fd-muted-foreground">{t.presetHints[id]}</span>
            </button>
          ))}
        </div>

        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-3">
          {(Object.entries(MCP_PERMISSION_GROUPS) as [keyof typeof MCP_PERMISSION_GROUPS, readonly McpPermission[]][]).map(
            ([group, members]) => (
              <div key={group} className="space-y-2">
                <span className="block text-xs font-medium tracking-wide text-fd-muted-foreground uppercase">
                  {t.groups[group]}
                </span>
                {members.map((permission) => (
                  <label key={permission} className="flex items-start gap-2">
                    <Checkbox
                      checked={permissions.includes(permission)}
                      onChange={(on) => toggle(permission, on)}
                      className="mt-px"
                    />
                    <span className="min-w-0 text-sm">
                      {t.permissions[permission].label}
                      <span className="block text-xs text-fd-muted-foreground">{t.permissions[permission].hint}</span>
                      {/* `pages:private` widens the other tools rather than adding one */}
                      {offeredTools(tools, [permission]).length > 0 ? (
                        <span className="block font-mono text-[10px] leading-snug text-fd-muted-foreground/80 [overflow-wrap:anywhere]">
                          {offeredTools(tools, [permission]).join(', ')}
                        </span>
                      ) : null}
                    </span>
                  </label>
                ))}
              </div>
            ),
          )}
        </div>
      </div>

      <div className="space-y-2">
        <span className="block text-sm font-medium">{t.folders}</span>
        <div className="flex flex-wrap gap-2">
          {[
            { value: false, label: t.allFolders },
            { value: true, label: t.someFolders },
          ].map((option) => (
            <button
              key={option.label}
              type="button"
              aria-pressed={scoped === option.value}
              onClick={() => {
                setProblem(null);
                setScoped(option.value);
              }}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-sm transition-colors',
                scoped === option.value ? 'border-fd-primary bg-fd-primary/10' : 'border-fd-border hover:bg-fd-accent',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        {scoped ? (
          <FolderPicker
            value={folders}
            onChange={(next) => {
              setProblem(null);
              setFolders(next);
            }}
          />
        ) : null}
        <span className="block text-xs text-fd-muted-foreground">{t.foldersHint}</span>
      </div>

      {problem ? <p className="text-xs text-fd-error">{problem}</p> : null}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg border border-fd-border px-3 py-1.5 text-sm hover:bg-fd-accent">
          {t.cancel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={submit}
          className="flex items-center gap-1.5 rounded-lg bg-fd-primary px-3 py-1.5 text-sm font-medium text-fd-primary-foreground disabled:opacity-60"
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
          {initial ? t.save : t.create}
        </button>
      </div>
    </div>
  );
}

/**
 * The folders of the site as a tree of checkboxes. A ticked folder covers
 * everything inside it, so its subfolders show ticked and cannot be unticked
 * on their own; a folder the key still names but the site no longer has is
 * listed too, so it can be let go of.
 */
function FolderPicker({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const t = useStrings().settings.ai;
  const tree = useEditorStore((state) => state.tree);

  const rows = useMemo(() => {
    const out: { path: string; title: string; depth: number; missing?: boolean }[] = [];
    const walk = (entries: TreeEntry[], depth: number) => {
      for (const entry of entries) {
        if (entry.kind !== 'folder') continue;
        out.push({ path: entry.path, title: entry.title, depth });
        walk(entry.children ?? [], depth + 1);
      }
    };
    walk(tree, 0);

    const known = new Set(out.map((row) => row.path));
    for (const path of value) {
      if (!known.has(path)) out.push({ path, title: path, depth: 0, missing: true });
    }
    return out;
  }, [tree, value]);

  if (rows.length === 0) return <p className="text-xs text-fd-muted-foreground">{t.noFolders}</p>;

  const coveredBy = (path: string) => value.find((folder) => path.startsWith(`${folder}/`));

  return (
    <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-fd-border p-2">
      {rows.map((row) => {
        const covered = coveredBy(row.path) !== undefined;
        return (
          <label
            key={row.path}
            className={cn('flex items-center gap-2 text-sm', covered && 'opacity-60')}
            style={{ paddingLeft: `${row.depth * 1.25}rem` }}
          >
            <Checkbox
              checked={covered || value.includes(row.path)}
              disabled={covered}
              onChange={(on) =>
                onChange(
                  on
                    ? normaliseFolders([...value, row.path])
                    : value.filter((folder) => folder !== row.path),
                )
              }
            />
            <span className="min-w-0 truncate">{row.title}</span>
            <span className="min-w-0 truncate font-mono text-[11px] text-fd-muted-foreground">
              {row.missing ? t.missingFolder : row.path}
            </span>
          </label>
        );
      })}
    </div>
  );
}

function PublishingTab({ draft, patch }: TabProps) {
  const t = useStrings().settings.publishing;

  return (
    <>
      <Section title={t.drafts}>
        <Toggle
          label={t.publishDrafts}
          hint={t.publishDraftsHint}
          checked={draft.publishing.includeDrafts}
          onChange={(includeDrafts) =>
            patch({ publishing: { ...draft.publishing, includeDrafts } })
          }
        />
      </Section>

      <Section title={t.mode} hint={t.modeHint}>
        <div className="flex flex-col gap-2">
          {(['local', 'github'] as const).map((mode) => (
            <label key={mode} className="flex items-start gap-2">
              <input
                type="radio"
                name="publishing-mode"
                checked={draft.publishing.mode === mode}
                onChange={() => patch({ publishing: { ...draft.publishing, mode } })}
                className="mt-0.5 size-4 shrink-0 accent-fd-primary"
              />
              <span className="text-sm">
                {t.modes[mode]}
                <span className="block text-xs text-fd-muted-foreground">{t.modeHints[mode]}</span>
              </span>
            </label>
          ))}
        </div>
        {draft.publishing.mode === 'github' ? (
          <p className="mt-2 rounded-lg border border-fd-border bg-fd-muted px-3 py-2 text-xs text-fd-muted-foreground">
            {t.tokenNote}
          </p>
        ) : null}
      </Section>

      <Section title={t.repository} hint={t.repositoryHint}>
        <div className="flex items-center gap-2">
          <Input
            value={draft.publishing.repository.owner}
            onChange={(owner) =>
              patch({
                publishing: {
                  ...draft.publishing,
                  repository: { ...draft.publishing.repository, owner },
                },
              })
            }
            placeholder="owner"
            mono
          />
          <span className="text-fd-muted-foreground">/</span>
          <Input
            value={draft.publishing.repository.name}
            onChange={(name) =>
              patch({
                publishing: {
                  ...draft.publishing,
                  repository: { ...draft.publishing.repository, name },
                },
              })
            }
            placeholder="repo"
            mono
          />
          <span className="text-fd-muted-foreground">@</span>
          <Input
            value={draft.publishing.repository.branch}
            onChange={(branch) =>
              patch({
                publishing: {
                  ...draft.publishing,
                  repository: { ...draft.publishing.repository, branch },
                },
              })
            }
            placeholder="main"
            mono
          />
        </div>
      </Section>
    </>
  );
}

/**
 * Which dark palette the site draws.
 *
 * The swatches are not a list of hex codes copied out of the stylesheet --
 * each one is a `<span>` carrying `dark` and `data-dark-theme` together, the
 * same pair the `<html>` element gets, with boxes inside it painted from
 * `var(--color-fd-background)` and friends. So the preview is drawn by the
 * very rules the site will use, and a palette corrected in `global.css`
 * corrects itself here with no second copy to keep in step.
 */
function DarkModeField({
  value,
  onChange,
}: {
  value: DarkPreset;
  onChange: (value: DarkPreset) => void;
}) {
  const t = useStrings().settings.site;

  return (
    <Field label={t.darkMode} hint={t.darkModeHint}>
      <div className="flex flex-col gap-2 pt-1">
        {DARK_PRESETS.map((preset) => (
          <label key={preset} className="flex items-start gap-2">
            <input
              type="radio"
              name="dark-preset"
              checked={value === preset}
              onChange={() => onChange(preset)}
              className="mt-0.5 size-4 shrink-0 accent-fd-primary"
            />
            <span className="min-w-0 flex-1 text-sm">
              {t.darkPresets[preset].label}
              <span className="block text-xs text-fd-muted-foreground">
                {t.darkPresets[preset].hint}
              </span>
            </span>
            <Swatches preset={preset} />
          </label>
        ))}
      </div>
    </Field>
  );
}

const SWATCH_TOKENS = [
  '--color-fd-background',
  '--color-fd-card',
  '--color-fd-border',
  '--color-fd-muted-foreground',
  '--color-fd-foreground',
];

function Swatches({ preset }: { preset: DarkPreset }) {
  return (
    <span
      aria-hidden
      // `dark` and the attribute on one element, because that is how the
      // stylesheet selects: `.dark[data-dark-theme='...']`.
      className="dark flex shrink-0 gap-1 rounded-md border border-fd-border p-1"
      data-dark-theme={preset}
      style={{ background: 'var(--color-fd-background)' }}
    >
      {SWATCH_TOKENS.map((token) => (
        <span
          key={token}
          className="size-3.5 rounded-[3px] ring-1 ring-black/20"
          style={{ background: `var(${token})` }}
        />
      ))}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*  Magic Import                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Import another documentation site.
 *
 * Two steps, and the first one changes nothing: reading the wiki's `llms.txt`
 * produces the list below, every row saying where that page *would* land and
 * whether something is already there. Only then is there a button that
 * writes. Forty files over an existing tree is not an action to take on one
 * click without showing the list first.
 *
 * It is the one panel here that does not edit `docs.config.json`, so it has
 * no `patch` and the dialog's Save button has nothing to do with it -- the
 * Import button is its own, and says how many pages it is about to write.
 */
/**
 * The line under a folder's name on its home page card.
 *
 * Not part of the settings draft: it lives in the folder's own `meta.json`,
 * beside its title and icon, so it is written when the field is left rather
 * than by the Save button -- and says so, because everything else on this
 * tab waits for that button.
 */
function FolderDescriptionField({ path, saved }: { path: string; saved: string }) {
  const t = useStrings().settings.home;
  const setFolderDescription = useEditorStore((state) => state.setFolderDescription);
  const [value, setValue] = useState(saved);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');

  const commit = async () => {
    if (value.trim() === saved) return;
    setState('saving');
    await setFolderDescription(path, value);
    setState('saved');
  };

  return (
    <div className="ms-6 flex items-center gap-2">
      <input
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setState('idle');
        }}
        onBlur={() => void commit()}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
        placeholder={t.folderDescriptionPlaceholder}
        aria-label={t.folderDescriptionPlaceholder}
        className="min-w-0 flex-1 rounded-md border border-fd-border bg-fd-background px-2.5 py-1 text-sm outline-none placeholder:text-fd-muted-foreground focus:border-fd-primary"
      />
      {state === 'saving' ? <Loader2 className="size-3.5 shrink-0 animate-spin" /> : null}
      {state === 'saved' ? <Check className="size-3.5 shrink-0 text-fd-primary" /> : null}
    </div>
  );
}

/**
 * The whole site out as one zip, and a zip read back in.
 *
 * Importing settings replaces the file this panel is a draft of, so it is
 * refused while the draft has unsaved changes -- saving afterwards would
 * write the old settings straight back over the imported ones -- and the
 * editor reloads once it is done, for the same reason.
 */
function BackupTab({ dirty }: { dirty: boolean }) {
  const t = useStrings().settings.backup;
  const loadTree = useEditorStore((state) => state.loadTree);

  const [file, setFile] = useState<File | null>(null);
  const [overwrite, setOverwrite] = useState(false);
  const [settings, setSettings] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<BackupImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const blocked = settings && dirty;

  const run = async () => {
    if (!file || blocked) return;
    setRunning(true);
    setError(null);
    setResult(null);

    try {
      const { result: next } = await api.importBackup(file, { overwrite, settings });
      setResult(next);
      await loadTree();

      if (next.settings) {
        // long enough to read the line that says why
        window.setTimeout(() => window.location.reload(), 1500);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRunning(false);
    }
  };

  return (
    <>
      <Section title={t.exportTitle} hint={t.exportHint}>
        <a
          href={api.exportUrl}
          download
          className="inline-flex items-center gap-1.5 rounded-lg border border-fd-border px-3 py-1.5 text-sm hover:bg-fd-accent"
        >
          <Download className="size-3.5" />
          {t.exportButton}
        </a>
      </Section>

      <Section title={t.importTitle} hint={t.importHint}>
        <label className="block space-y-1">
          <span className="text-sm font-medium">{t.choose}</span>
          <input
            type="file"
            accept=".zip,application/zip"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setResult(null);
              setError(null);
            }}
            className="block w-full text-sm text-fd-muted-foreground file:me-3 file:rounded-lg file:border file:border-fd-border file:bg-transparent file:px-3 file:py-1.5 file:text-sm file:text-fd-foreground hover:file:bg-fd-accent"
          />
        </label>

        <Toggle
          label={t.overwrite}
          hint={t.overwriteHint}
          checked={overwrite}
          onChange={setOverwrite}
        />
        <Toggle label={t.settings} hint={t.settingsHint} checked={settings} onChange={setSettings} />

        {blocked ? <p className="text-xs text-fd-warning">{t.unsaved}</p> : null}

        <button
          type="button"
          onClick={() => void run()}
          disabled={!file || running || blocked}
          className="flex items-center gap-1.5 rounded-lg bg-fd-primary px-3 py-1.5 text-sm font-medium text-fd-primary-foreground disabled:opacity-50"
        >
          {running ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
          {running ? t.importing : t.importButton}
        </button>

        {error ? (
          <p role="alert" className="flex items-start gap-1.5 text-sm text-fd-error">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            {error}
          </p>
        ) : null}

        {result ? (
          <div role="status" className="space-y-1 rounded-lg border border-fd-border p-3 text-sm">
            <p className="flex items-center gap-1.5 font-medium">
              <Check className="size-3.5 text-fd-primary" />
              {t.done(result.pages, result.assets)}
            </p>
            {result.skipped > 0 ? (
              <p className="text-fd-muted-foreground">{t.skipped(result.skipped)}</p>
            ) : null}
            {result.ignored > 0 ? (
              <p className="text-fd-muted-foreground">{t.ignored(result.ignored)}</p>
            ) : null}
            {result.settings ? <p className="text-fd-muted-foreground">{t.settingsDone}</p> : null}
          </div>
        ) : null}
      </Section>
    </>
  );
}

function ImportTab({ draft }: { draft: SiteConfig }) {
  const t = useStrings().settings.import;
  const loadTree = useEditorStore((state) => state.loadTree);

  const [url, setUrl] = useState('');
  const [dir, setDir] = useState('');
  const [sourceLocale, setSourceLocale] = useState<string>(draft.i18n.defaultLocale);
  const [overwrite, setOverwrite] = useState(false);

  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [planning, setPlanning] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [folders, setFolders] = useState<string[]>([]);

  useEffect(() => {
    api
      .importDestinations()
      .then(({ destinations }) => setFolders(destinations))
      .catch(() => setFolders([]));
  }, []);

  /**
   * Read the wiki's index.
   *
   * `keepResult` is for the refresh that follows an import: re-reading is
   * what updates "already there" on every row that just landed, but it must
   * not clear the summary of the import that caused it -- which it did, so
   * the report of what had just been written appeared and then vanished a
   * moment later.
   */
  const preview = async (address = url, keepResult = false) => {
    if (!address.trim()) return;
    setPlanning(true);
    setError(null);
    if (!keepResult) setResult(null);

    try {
      const { plan: next } = await api.importPlan({
        url: address,
        sourceLocale,
        dir,
        overwrite,
      });
      setPlan(next);
      // everything, which is what importing a wiki usually means; the list
      // is there to take pages *out* of
      setSelected(new Set(next.pages.map((page) => page.source)));
    } catch (cause) {
      setPlan(null);
      setSelected(new Set());
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setPlanning(false);
    }
  };

  // Where each page lands depends on these two, so a plan on screen is out of
  // date the moment either changes. Re-read rather than leave the preview
  // quietly misreporting the paths it is about to write.
  useEffect(() => {
    if (!plan) return;
    const timer = window.setTimeout(() => void preview(), 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dir, sourceLocale]);

  const run = async () => {
    if (!plan || selected.size === 0) return;
    setRunning(true);
    setError(null);

    try {
      const { result: next } = await api.importRun({
        url,
        sourceLocale,
        dir,
        overwrite,
        pages: [...selected],
      });
      setResult(next);
      // the sidebar is the point of all this
      await loadTree();
      // `exists` has changed for everything that just landed
      await preview(url, true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setRunning(false);
    }
  };

  /** The pages, in the groups the wiki's own index put them in. */
  const groups = useMemo(() => {
    const bySection = new Map<string, ImportPlan['pages']>();

    for (const page of plan?.pages ?? []) {
      const section = page.section || t.noSection;
      const bucket = bySection.get(section) ?? [];
      bucket.push(page);
      bySection.set(section, bucket);
    }

    return [...bySection];
  }, [plan, t.noSection]);

  const toggle = (source: string, on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(source);
      else next.delete(source);
      return next;
    });

  return (
    <>
      <Section title={t.title} hint={t.hint}>
        <Field label={t.address} hint={t.addressHint}>
          <div className="flex items-center gap-2">
            <Input
              value={url}
              onChange={setUrl}
              placeholder="https://wiki.example.com"
              mono
              onEnter={() => void preview()}
            />
            <button
              type="button"
              onClick={() => void preview()}
              disabled={planning || !url.trim()}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-fd-border px-3 py-1.5 text-sm hover:bg-fd-accent disabled:opacity-50"
            >
              {planning ? <Loader2 className="size-3.5 animate-spin" /> : null}
              {planning ? t.previewing : t.preview}
            </button>
          </div>
        </Field>

        {WIKI_PRESETS.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-fd-muted-foreground">{t.presets}</span>
          {WIKI_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setUrl(preset.url);
                void preview(preset.url);
              }}
              className="rounded-md border border-fd-border px-2 py-0.5 font-mono text-xs text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground"
            >
              {hostOf(preset.url)}
            </button>
          ))}
        </div>
        ) : null}

        <p className="text-xs text-fd-muted-foreground">{t.requirement}</p>
      </Section>

      <Section title={t.where}>
        <Field label={t.destination} hint={t.destinationHint}>
          <Input value={dir} onChange={setDir} placeholder={t.destinationRoot} mono />
        </Field>

        {folders.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {['', ...folders].map((folder) => (
              <button
                key={folder || '__root__'}
                type="button"
                onClick={() => setDir(folder)}
                className={cn(
                  'rounded-md border px-2 py-0.5 font-mono text-xs',
                  folder === dir
                    ? 'border-fd-primary/50 bg-fd-primary/10 text-fd-primary'
                    : 'border-fd-border text-fd-muted-foreground hover:bg-fd-accent',
                )}
              >
                {folder || t.destinationRoot}
              </button>
            ))}
          </div>
        ) : null}

        <Field label={t.sourceLocale} hint={t.sourceLocaleHint}>
          <Select
            value={sourceLocale}
            onChange={setSourceLocale}
            label={t.sourceLocale}
            options={draft.i18n.locales.map((code) => ({
              value: code,
              label: localeLabel(code, draft.i18n.labels),
            }))}
          />
        </Field>

        <Toggle
          label={t.overwrite}
          hint={t.overwriteHint}
          checked={overwrite}
          onChange={setOverwrite}
        />
      </Section>

      {error ? (
        <p className="flex items-start gap-2 rounded-lg border border-fd-error/30 bg-fd-error/10 px-3 py-2 text-xs text-fd-error">
          <AlertTriangle className="mt-px size-3.5 shrink-0" />
          {error}
        </p>
      ) : null}

      {result ? <ImportSummary result={result} /> : null}

      {plan && plan.pages.length === 0 ? (
        <p className="text-sm text-fd-muted-foreground">{t.noPages}</p>
      ) : null}

      {plan && plan.pages.length > 0 ? (
        <Section title={plan.title || plan.origin} hint={plan.summary || undefined}>
          <div className="flex flex-wrap items-center gap-2 text-xs text-fd-muted-foreground">
            <span>{t.found(plan.pages.length)}</span>
            <span aria-hidden>·</span>
            <span>{t.selected(selected.size)}</span>
            <button
              type="button"
              onClick={() => setSelected(new Set(plan.pages.map((page) => page.source)))}
              className="rounded-md px-1.5 py-0.5 hover:bg-fd-accent hover:text-fd-accent-foreground"
            >
              {t.selectAll}
            </button>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="rounded-md px-1.5 py-0.5 hover:bg-fd-accent hover:text-fd-accent-foreground"
            >
              {t.selectNone}
            </button>
          </div>

          {plan.truncated > 0 ? (
            <p className="text-xs text-fd-warning">{t.truncated(plan.truncated)}</p>
          ) : null}

          <div className="divide-y divide-fd-border rounded-lg border border-fd-border">
            {groups.map(([section, pages]) => (
              <div key={section}>
                <p className="bg-fd-muted/30 px-3 py-1.5 text-xs font-medium text-fd-muted-foreground">
                  {section}
                </p>
                {pages.map((page) => (
                  <label
                    key={page.source}
                    className="flex items-start gap-2 px-3 py-1.5 hover:bg-fd-accent/40"
                  >
                    <Checkbox
                      checked={selected.has(page.source)}
                      onChange={(on) => toggle(page.source, on)}
                      className="mt-0.5"
                      aria-label={page.title}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{page.title}</span>
                      <span className="block truncate font-mono text-xs text-fd-muted-foreground">
                        {page.target}
                      </span>
                    </span>
                    {page.exists ? (
                      <span className="mt-0.5 shrink-0 rounded-md bg-fd-warning/15 px-1.5 py-0.5 text-[0.65rem] font-medium text-fd-warning">
                        {t.existsBadge}
                      </span>
                    ) : null}
                  </label>
                ))}
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void run()}
              disabled={running || selected.size === 0}
              className="flex items-center gap-1.5 rounded-lg bg-fd-primary px-3 py-1.5 text-sm font-medium text-fd-primary-foreground disabled:opacity-50"
            >
              {running ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Sparkles className="size-3.5" />
              )}
              {running ? t.running : t.run(selected.size)}
            </button>
            {selected.size === 0 ? (
              <span className="text-xs text-fd-muted-foreground">{t.runNone}</span>
            ) : null}
          </div>

          <p className="text-xs text-fd-muted-foreground">{t.afterNote}</p>
        </Section>
      ) : null}
    </>
  );
}

/** The host, for a preset button's label. Never throws on a bad constant. */
function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function ImportSummary({ result }: { result: ImportResult }) {
  const t = useStrings().settings.import;

  return (
    <section className="space-y-1.5 rounded-lg border border-fd-primary/30 bg-fd-primary/5 px-3 py-2">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold">
        <Check className="size-3.5 text-fd-primary" />
        {t.done}
      </h3>

      <ul className="space-y-0.5 text-xs text-fd-muted-foreground">
        <li>{t.imported(result.imported.length)}</li>
        {result.skipped.length > 0 ? <li>{t.skipped(result.skipped.length)}</li> : null}
        {result.folders.length > 0 ? <li>{t.foldersWritten(result.folders.length)}</li> : null}
        {result.failed.length > 0 ? (
          <li className="text-fd-error">{t.failed(result.failed.length)}</li>
        ) : null}
      </ul>

      {result.failed.length > 0 ? (
        <ul className="space-y-0.5 font-mono text-[0.65rem] text-fd-error">
          {result.failed.slice(0, 8).map((failure) => (
            <li key={failure.source} className="truncate">
              {failure.source} — {failure.error}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  Pieces                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * An image setting: the browser icon, and the logo.
 *
 * A path with an upload beside it, rather than a URL field alone: the image is
 * usually a file on the author's machine, and the upload route already puts
 * images under `public/`. The preview is a plain `<img>` -- the same way the
 * browser will load it -- so a file that does not decode shows as broken here
 * instead of as a blank tab after saving.
 */
function ImageField({
  label,
  hint,
  failed: failedText,
  accept,
  value,
  onChange,
  placeholder,
  empty,
}: {
  label: string;
  hint: string;
  /** What to say when the upload is refused. */
  failed: string;
  /** The MIME types the file picker offers. */
  accept: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** The preview while nothing is set: whatever the site falls back to. */
  empty: ReactNode;
}) {
  const t = useStrings().settings.site;
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [failed, setFailed] = useState(false);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setFailed(false);
    try {
      const { src } = await api.upload(file);
      onChange(src);
    } catch {
      setFailed(true);
    } finally {
      setUploading(false);
      // the same file picked twice in a row should still fire `change`
      if (input.current) input.current.value = '';
    }
  };

  return (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-md border border-fd-border bg-fd-background">
          {value ? <img src={value} alt="" className="size-5 object-contain" /> : empty}
        </span>

        <Input value={value} onChange={onChange} placeholder={placeholder} mono />

        <input
          ref={input}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(event) => void pick(event.target.files?.[0])}
        />

        <button
          type="button"
          title={uploading ? t.faviconUploading : t.faviconUpload}
          disabled={uploading}
          onClick={() => input.current?.click()}
          className="shrink-0 rounded-md p-1.5 text-fd-muted-foreground hover:bg-fd-accent disabled:opacity-50"
        >
          {uploading ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Upload className="size-3.5" />
          )}
        </button>

        {/* nothing to reset to while it is already the bundled mark */}
        {value ? (
          <button
            type="button"
            title={t.faviconRemove}
            onClick={() => onChange('')}
            className="shrink-0 rounded-md p-1.5 text-fd-muted-foreground hover:text-fd-error"
          >
            <Trash className="size-3.5" />
          </button>
        ) : null}
      </div>

      {failed ? <span className="block text-xs text-fd-error">{failedText}</span> : null}
    </Field>
  );
}

/** Rows of label/URL pairs, shared by the navbar and footer link lists. */
function LinkRows({
  links,
  onChange,
}: {
  links: { text: string; url: string }[];
  onChange: (links: { text: string; url: string }[]) => void;
}) {
  const t = useStrings().settings.links;

  const update = (index: number, next: Partial<{ text: string; url: string }>) =>
    onChange(links.map((item, i) => (i === index ? { ...item, ...next } : item)));

  return (
    <div className="space-y-2">
      {links.map((link, index) => (
        <div key={index} className="flex items-center gap-2">
          <Input
            value={link.text}
            onChange={(text) => update(index, { text })}
            placeholder={t.label}
          />
          <Input
            value={link.url}
            onChange={(url) => update(index, { url })}
            placeholder="/guides"
            mono
          />
          <button
            type="button"
            title={t.remove}
            onClick={() => onChange(links.filter((_, i) => i !== index))}
            className="shrink-0 rounded-md p-1.5 text-fd-muted-foreground hover:text-fd-error"
          >
            <Trash className="size-3.5" />
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={() => onChange([...links, { text: '', url: '' }])}
        className="flex items-center gap-1 rounded-md px-2 py-1 text-sm text-fd-muted-foreground hover:bg-fd-accent"
      >
        <Plus className="size-3.5" />
        {t.add}
      </button>
      <p className="text-xs text-fd-muted-foreground">{t.note}</p>
    </div>
  );
}

type NavLink = SiteConfig['navigation']['links'][number];

/**
 * The navbar's links: a label and an address like the footer's, plus how each
 * one is drawn. Two lines per link rather than five fields squeezed into one
 * -- at this width the address would be left with room for a dozen characters,
 * and an external URL is the longest thing here.
 */
function NavLinkRows({
  links,
  onChange,
}: {
  links: NavLink[];
  onChange: (links: NavLink[]) => void;
}) {
  const t = useStrings().settings.links;

  const update = (index: number, next: Partial<NavLink>) =>
    onChange(links.map((item, i) => (i === index ? { ...item, ...next } : item)));

  return (
    <div className="space-y-2">
      {links.map((link, index) => (
        <div key={index} className="space-y-2 rounded-lg border border-fd-border p-2">
          <div className="flex items-center gap-2">
            <Input
              value={link.text}
              onChange={(text) => update(index, { text })}
              placeholder={t.label}
            />
            <Input
              value={link.url}
              onChange={(url) => update(index, { url })}
              placeholder="https://discord.gg/…"
              mono
            />
            <button
              type="button"
              title={t.remove}
              onClick={() => onChange(links.filter((_, i) => i !== index))}
              className="shrink-0 rounded-md p-1.5 text-fd-muted-foreground hover:text-fd-error"
            >
              <Trash className="size-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <Select<NavLinkStyle>
              value={link.style}
              onChange={(style) => update(index, { style })}
              label={t.style}
              options={NAV_LINK_STYLES.map((style) => ({ value: style, label: t.styles[style] }))}
              className="w-44 shrink-0"
            />

            {/* a plain link is drawn in the navbar's own colours */}
            {link.style === 'link' ? null : (
              <>
                <span className="shrink-0 text-xs text-fd-muted-foreground">{t.color}</span>
                <Input
                  value={link.color}
                  onChange={(color) => update(index, { color })}
                  placeholder={t.colorPlaceholder}
                  mono
                />
                <span
                  aria-hidden
                  className="size-7 shrink-0 rounded-md border border-fd-border"
                  style={{ background: link.color || 'var(--color-fd-primary)' }}
                />
              </>
            )}
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={() => onChange([...links, { text: '', url: '', style: 'link', color: '' }])}
        className="flex items-center gap-1 rounded-md px-2 py-1 text-sm text-fd-muted-foreground hover:bg-fd-accent"
      >
        <Plus className="size-3.5" />
        {t.add}
      </button>
      <p className="text-xs text-fd-muted-foreground">{t.note}</p>
    </div>
  );
}

/** A stylesheet-sized field: monospace, no spellcheck, tall enough for a rule or three. */
function CodeArea({
  label,
  value,
  onChange,
  placeholder,
}: {
  /** `aria-label`: the section heading above already names it on screen. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <textarea
      aria-label={label}
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      rows={7}
      spellCheck={false}
      autoCapitalize="off"
      autoCorrect="off"
      className="block w-full resize-y rounded-lg border border-fd-border bg-fd-background px-2.5 py-2 font-mono text-xs leading-5 outline-none focus:border-fd-primary/50"
    />
  );
}

/** Where a tab's reader-facing texts were: a way to them, in the Languages tab. */
function TextsLink({ group }: { group: TextGroup }) {
  const t = useStrings().settings.languages;
  const open = use(OpenTexts);

  return (
    <button
      type="button"
      onClick={() => open(group)}
      className="group flex w-full items-center gap-3 rounded-lg border border-dashed border-fd-border px-3 py-2 text-start transition-colors hover:border-fd-primary/40 hover:bg-fd-primary/5"
    >
      <Languages className="size-4 shrink-0 text-fd-muted-foreground transition-colors group-hover:text-fd-primary" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm">{t.textsLink[group]}</span>
        <span className="block text-xs text-fd-muted-foreground">{t.textsLinkHint}</span>
      </span>
      <ArrowRight className="size-3.5 shrink-0 text-fd-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-fd-primary" />
    </button>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-2">
      <Checkbox checked={checked} onChange={onChange} className="mt-px" />
      <span className="text-sm">
        {label}
        {hint ? <span className="block text-xs text-fd-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint ? <p className="text-xs text-fd-muted-foreground">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-fd-muted-foreground">{hint}</span> : null}
    </label>
  );
}

function Input({
  value,
  onChange,
  placeholder,
  label,
  mono,
  onEnter,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** `aria-label`, for a field with no `<Field>` around it to name it. */
  label?: string;
  mono?: boolean;
  /** Enter in the field, where it means the same as the button beside it. */
  onEnter?: () => void;
}) {
  return (
    <input
      value={value}
      placeholder={placeholder}
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={
        onEnter
          ? (event) => {
              if (event.key !== 'Enter') return;
              // the dialog has no form, so nothing would happen otherwise
              event.preventDefault();
              onEnter();
            }
          : undefined
      }
      className={cn(
        'w-full min-w-0 rounded-lg border border-fd-border bg-fd-background px-2.5 py-1.5 text-sm outline-none',
        'focus:border-fd-primary/50',
        mono && 'font-mono text-xs',
      )}
    />
  );
}
