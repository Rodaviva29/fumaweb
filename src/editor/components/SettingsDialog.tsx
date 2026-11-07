'use client';

import {
  Check,
  FileText,
  Globe,
  Languages,
  Loader2,
  Minus,
  PanelBottom,
  Plus,
  Trash,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Checkbox } from './Checkbox';
import { DEFAULT_FAVICON, LOCALES } from '@/lib/shared';
import { api, type SiteConfig } from '../api';
import { useStrings } from '../strings';
import { useEditorStore } from '../store';

type TabId = 'site' | 'navbar' | 'footer' | 'pages' | 'languages' | 'maintenance' | 'publishing';

/** Icons only: the labels are translated, so they come from the dictionary. */
const TABS: { id: TabId; icon: typeof Globe }[] = [
  { id: 'site', icon: Globe },
  { id: 'navbar', icon: Minus },
  { id: 'footer', icon: PanelBottom },
  { id: 'pages', icon: FileText },
  { id: 'languages', icon: Languages },
  { id: 'maintenance', icon: Wrench },
  { id: 'publishing', icon: Upload },
];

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
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!stored) void loadConfig();
  }, [stored, loadConfig]);

  useEffect(() => {
    if (stored && !draft) setDraft(stored);
  }, [stored, draft]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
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
        className="flex h-[min(85vh,40rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-fd-border bg-fd-background shadow-xl"
      >
        <header className="flex items-center gap-2 border-b border-fd-border px-5 py-3">
          <h2 className="flex-1 font-semibold">{t.title}</h2>
          <button
            type="button"
            onClick={onClose}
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
              className="flex w-40 shrink-0 flex-col gap-0.5 border-e border-fd-border bg-fd-muted/30 p-2"
            >
              {TABS.map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-start text-sm transition-colors',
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

            <div role="tabpanel" className="flex-1 space-y-6 overflow-y-auto p-5">
              {tab === 'site' ? <SiteTab draft={draft} patch={patch} /> : null}
              {tab === 'navbar' ? <NavbarTab draft={draft} patch={patch} /> : null}
              {tab === 'footer' ? <FooterTab draft={draft} patch={patch} /> : null}
              {tab === 'pages' ? <PagesTab draft={draft} patch={patch} /> : null}
              {tab === 'languages' ? <LanguagesTab draft={draft} patch={patch} /> : null}
              {tab === 'maintenance' ? <MaintenanceTab draft={draft} patch={patch} /> : null}
              {tab === 'publishing' ? <PublishingTab draft={draft} patch={patch} /> : null}
            </div>
          </div>
        )}

        <footer className="flex items-center gap-2 border-t border-fd-border px-5 py-3">
          <span className="flex-1 font-mono text-xs text-fd-muted-foreground">
            docs.config.json
          </span>
          <button
            type="button"
            onClick={onClose}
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
        <FaviconField
          value={draft.site.favicon}
          onChange={(favicon) => patch({ site: { ...draft.site, favicon } })}
        />
      </Section>

      <Section title={t.theme}>
        <Field label={t.accent} hint={t.accentHint}>
          <div className="flex items-center gap-2">
            <Input
              value={draft.theme.accentColor}
              onChange={(accentColor) => patch({ theme: { accentColor } })}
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
      </Section>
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
        <LinkRows links={nav.links} onChange={(links) => set({ links })} />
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
    </>
  );
}

function PagesTab({ draft, patch }: TabProps) {
  const t = useStrings().settings.pages;
  const actions = draft.pageActions;
  const set = (next: Partial<SiteConfig['pageActions']>) =>
    patch({ pageActions: { ...actions, ...next } });

  return (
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
  );
}

function LanguagesTab({ draft, patch }: TabProps) {
  const t = useStrings().settings.languages;
  const { i18n } = draft;

  const setMain = (code: (typeof LOCALES)[number]['code']) => {
    // the main language is always published, or the site would have no pages
    const locales = [...new Set([code, ...i18n.locales])];
    patch({ i18n: { ...i18n, defaultLocale: code, locales } });
  };

  const togglePublished = (code: (typeof LOCALES)[number]['code'], on: boolean) => {
    if (code === i18n.defaultLocale) return;

    const locales = on
      ? [...new Set([...i18n.locales, code])]
      : i18n.locales.filter((locale) => locale !== code);

    patch({ i18n: { ...i18n, locales } });
  };

  return (
    <>
      <Section title={t.title} hint={t.hint}>
        <Toggle
          label={t.publishMore}
          hint={t.publishMoreHint}
          checked={i18n.enabled}
          onChange={(enabled) => patch({ i18n: { ...i18n, enabled } })}
        />
      </Section>

      <Section title={t.main} hint={t.mainHint}>
        <div className="flex flex-col gap-2">
          {LOCALES.map((locale) => (
            <label key={locale.code} className="flex items-start gap-2">
              <input
                type="radio"
                name="main-language"
                checked={i18n.defaultLocale === locale.code}
                onChange={() => setMain(locale.code)}
                className="mt-0.5 size-4 shrink-0 accent-fd-primary"
              />
              <span className="text-sm">
                {locale.label}
                <span className="block font-mono text-xs text-fd-muted-foreground">
                  /docs/intro
                </span>
              </span>
            </label>
          ))}
        </div>
      </Section>

      <Section title={t.alsoPublished}>
        <div className="space-y-2">
          {LOCALES.map((locale) => {
            const main = locale.code === i18n.defaultLocale;

            return (
              <label key={locale.code} className="flex items-start gap-2">
                <Checkbox
                  checked={main || i18n.locales.includes(locale.code)}
                  onChange={(on) => togglePublished(locale.code, on)}
                  className={cn('mt-px', main && 'opacity-60')}
                  aria-label={locale.label}
                />
                <span className={cn('text-sm', main && 'opacity-60')}>
                  {locale.label}
                  {/* monospace is for the URL; the note beside it is prose */}
                  <span
                    className={cn(
                      'block text-xs text-fd-muted-foreground',
                      !main && 'font-mono',
                    )}
                  >
                    {main ? t.alwaysOn : `/${locale.code}/docs/intro`}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </Section>

      <Section title={t.howItWorks}>
        <ul className="space-y-1.5 text-xs leading-relaxed text-fd-muted-foreground">
          <li>{t.fallbackNote}</li>
          <li>{t.mainNote}</li>
          <li>{t.restartNote}</li>
        </ul>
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
    <Section title={t.title}>
      <Toggle
        label={t.replace}
        hint={t.replaceHint}
        checked={maintenance.enabled}
        onChange={(enabled) => set({ enabled })}
      />

      <Field label={t.heading}>
        <Input
          value={maintenance.title}
          onChange={(title) => set({ title })}
          placeholder={t.headingPlaceholder}
        />
      </Field>

      <Field label={t.message}>
        <Input
          value={maintenance.message}
          onChange={(message) => set({ message })}
          placeholder={t.messagePlaceholder}
        />
      </Field>

      {maintenance.enabled ? (
        <p className="rounded-lg border border-fd-warning/30 bg-fd-warning/10 px-3 py-2 text-xs text-fd-warning">
          {t.warning}
        </p>
      ) : null}
    </Section>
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

/* -------------------------------------------------------------------------- */
/*  Pieces                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * The browser icon.
 *
 * A path with an upload beside it, rather than a URL field alone: the icon is
 * usually a file on the author's machine, and the upload route already puts
 * images under `public/`. The preview is a plain `<img>` -- the same way the
 * browser will load it -- so a file that does not decode shows as broken here
 * instead of as a blank tab after saving.
 */
function FaviconField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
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
    <Field label={t.favicon} hint={t.faviconHint}>
      <div className="flex items-center gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-md border border-fd-border bg-fd-background">
          <img src={value || DEFAULT_FAVICON} alt="" className="size-5 object-contain" />
        </span>

        <Input value={value} onChange={onChange} placeholder={DEFAULT_FAVICON} mono />

        <input
          ref={input}
          type="file"
          accept="image/svg+xml,image/png,image/x-icon,image/vnd.microsoft.icon"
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

      {failed ? <span className="block text-xs text-fd-error">{t.faviconFailed}</span> : null}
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
  mono,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  mono?: boolean;
}) {
  return (
    <input
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        'w-full min-w-0 rounded-lg border border-fd-border bg-fd-background px-2.5 py-1.5 text-sm outline-none',
        'focus:border-fd-primary/50',
        mono && 'font-mono text-xs',
      )}
    />
  );
}
