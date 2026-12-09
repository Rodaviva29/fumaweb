'use client';

import { RolePicker } from './AccessDialog';
import { Checkbox } from './Checkbox';
import { IconPicker } from './IconPicker';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { requiredRoles } from '@/lib/access-rules';
import { fileTitle } from '@/lib/shared';
import { findEntry, useEditorStore } from '../store';
import { useStrings } from '../strings';

/** Keys that get a dedicated field; everything else is listed as read-only. */
const KNOWN_KEYS = ['title', 'description', 'icon', 'full', 'draft', 'roles'];

export function FrontmatterBar() {
  const t = useStrings().editor.frontmatter;
  const frontmatter = useEditorStore((state) => state.frontmatter);
  const setFrontmatter = useEditorStore((state) => state.setFrontmatter);
  const [open, setOpen] = useState(false);

  // A translation is restricted as its main-language page is, so the field
  // is offered on that page only -- here it would be a setting that the site
  // does not read. The lock in the page tree works from either.
  const entry = useEditorStore((state) => findEntry(state.tree, state.activePath));
  const mainLocale = useEditorStore((state) => state.siteConfig?.i18n.defaultLocale);
  const isTranslation =
    entry?.locale !== undefined && mainLocale !== undefined && entry.locale !== mainLocale;

  const extras = Object.entries(frontmatter).filter(([key]) => !KNOWN_KEYS.includes(key));

  const title = typeof frontmatter.title === 'string' ? frontmatter.title : '';
  const description =
    typeof frontmatter.description === 'string' ? frontmatter.description : '';
  const icon = typeof frontmatter.icon === 'string' ? frontmatter.icon : '';

  return (
    <div className="border-b border-fd-border pt-6 pb-3">
      <input
        value={title}
        // A title is optional: without one the site names the page after its
        // file, and says so here rather than offering a blank to fill in.
        placeholder={entry?.kind === 'page' && entry.key ? t.untitled(fileTitle(entry.key)) : t.titlePlaceholder}
        onChange={(event) => setFrontmatter({ title: event.target.value })}
        className="w-full rounded-lg border border-transparent bg-transparent text-3xl font-bold tracking-tight outline-none hover:border-fd-border focus:border-fd-primary/40 placeholder:text-fd-muted-foreground/40"
      />

      <input
        value={description}
        placeholder={t.descriptionPlaceholder}
        onChange={(event) => setFrontmatter({ description: event.target.value })}
        className="mt-1 w-full rounded-lg border border-transparent bg-transparent text-fd-muted-foreground outline-none hover:border-fd-border focus:border-fd-primary/40 placeholder:text-fd-muted-foreground/40"
      />

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="mt-2 flex items-center gap-1 text-xs text-fd-muted-foreground hover:text-fd-foreground"
      >
        <ChevronDown className={cn('size-3.5', !open && '-rotate-90')} />
        Frontmatter
        {extras.length > 0 ? (
          <span className="rounded-full bg-fd-muted px-1.5 py-0.5 font-mono text-[10px]">
            +{extras.length}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="mt-2 grid gap-2 rounded-lg border border-fd-border bg-fd-card/60 p-3 text-sm">
          <Field label="icon" hint={t.iconHint}>
            <IconPicker value={icon} onChange={(next) => setFrontmatter({ icon: next })} />
          </Field>

          <Field label="full" hint={t.fullHint}>
            <Checkbox
              checked={frontmatter.full === true}
              onChange={(value) => setFrontmatter({ full: value || undefined })}
            />
          </Field>

          <Field label="draft" hint={t.draftHint}>
            <Checkbox
              checked={frontmatter.draft === true}
              onChange={(value) => setFrontmatter({ draft: value || undefined })}
            />
          </Field>

          {isTranslation ? null : (
            <Field label="roles" hint={t.rolesHint}>
              <RolePicker
                value={requiredRoles(frontmatter.roles) ?? []}
                onChange={(roles) => setFrontmatter({ roles: roles.length > 0 ? roles : undefined })}
              />
            </Field>
          )}

          {extras.length > 0 ? (
            <div className="border-t border-fd-border pt-2">
              <p className="mb-1 text-xs text-fd-muted-foreground">{t.otherKeys}</p>
              <ul className="font-mono text-xs">
                {extras.map(([key, value]) => (
                  <li key={key} className="truncate">
                    <span className="text-fd-muted-foreground">{key}:</span> {JSON.stringify(value)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid grid-cols-[6rem_1fr] items-center gap-2">
      <span className="font-mono text-xs text-fd-muted-foreground">{label}</span>
      <span className="flex items-center gap-2">
        {children}
        <span className="hidden text-xs text-fd-muted-foreground lg:inline">{hint}</span>
      </span>
    </label>
  );
}
