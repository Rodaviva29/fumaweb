'use client';

import { X } from 'lucide-react';
import { useState } from 'react';
import type { TreeEntry } from '../api';
import { useEditorStore } from '../store';
import { useStrings } from '../strings';
import { Checkbox } from './Checkbox';

/**
 * The roles to tick: the ones named in Settings, then any the entry already
 * holds that are not among them -- a role removed from Settings still
 * restricts the page, so it has to be there to be unticked.
 */
export function RolePicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (roles: string[]) => void;
}) {
  const t = useStrings().editor.access;
  const known = useEditorStore((state) => state.siteConfig?.access.roles) ?? [];

  const options = [
    ...known,
    ...value
      .filter((id) => !known.some((role) => role.id === id))
      .map((id) => ({ id, name: t.unknownRole(id) })),
  ];

  if (options.length === 0) {
    return <p className="text-xs text-fd-muted-foreground">{t.noRoles}</p>;
  }

  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1.5">
      {options.map((role) => (
        <label key={role.id} title={role.id} className="flex items-center gap-1.5 text-sm">
          <Checkbox
            checked={value.includes(role.id)}
            onChange={(checked) =>
              onChange(checked ? [...value, role.id] : value.filter((id) => id !== role.id))
            }
          />
          {role.name}
        </label>
      ))}
    </span>
  );
}

/** The names a list of role ids goes by, for a badge's tooltip. */
export function useRoleNames(): (roles: string[]) => string {
  const known = useEditorStore((state) => state.siteConfig?.access.roles) ?? [];
  return (roles) => roles.map((id) => known.find((role) => role.id === id)?.name ?? id).join(', ');
}

/** Who can see a page or a folder: opened from the lock on its row in the page tree. */
export function AccessDialog({ entry, onClose }: { entry: TreeEntry; onClose: () => void }) {
  const t = useStrings().editor;
  const setAccess = useEditorStore((state) => state.setAccess);
  const [roles, setRoles] = useState(entry.roles ?? []);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    const ok = await setAccess(entry.path, roles);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-6 pt-[18vh] backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div
        role="dialog"
        aria-label={t.access.title(entry.title)}
        aria-modal="true"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-fd-border bg-fd-background shadow-xl"
      >
        <div className="space-y-3 p-5">
          <div className="flex items-start gap-2">
            <h2 className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">
              {t.access.title(entry.title)}
            </h2>
            <button
              type="button"
              title={t.close}
              onClick={onClose}
              className="rounded-md p-1 text-fd-muted-foreground hover:bg-fd-accent"
            >
              <X className="size-4" />
            </button>
          </div>

          <p className="text-sm text-fd-muted-foreground">
            {entry.kind === 'folder' ? t.access.folderHint : t.access.pageHint}
          </p>

          <RolePicker value={roles} onChange={setRoles} />

          <p className="text-xs text-fd-muted-foreground">
            {t.access.editorsNote}
            {entry.kind === 'page' ? ` ${t.access.translationNote}` : ''}
          </p>
        </div>

        <div className="flex justify-end gap-2 border-t border-fd-border bg-fd-muted/40 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-fd-border bg-fd-card px-3 py-1.5 text-sm hover:bg-fd-accent"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={saving}
            className="rounded-lg bg-fd-primary px-3 py-1.5 text-sm font-medium text-fd-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {t.save}
          </button>
        </div>
      </div>
    </div>
  );
}
