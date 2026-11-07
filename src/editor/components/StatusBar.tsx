'use client';

import { useDeferredValue, useMemo } from 'react';
import { cn } from '@/lib/cn';
import { countWords, readingMinutes } from '@/lib/reading-time';
import { useStrings } from '../strings';
import { getEditor, useEditorStore } from '../store';

export function StatusBar({ path }: { path: string }) {
  const t = useStrings();
  const revision = useEditorStore((state) => state.revision);
  const autosave = useEditorStore((state) => state.autosave);
  const setAutosave = useEditorStore((state) => state.setAutosave);
  const dirty = useEditorStore((state) => state.dirty);
  const saving = useEditorStore((state) => state.saving);

  // counting is deferred so it never competes with typing
  const deferredRevision = useDeferredValue(revision);

  const { words, minutes } = useMemo(() => {
    const count = countWords(getEditor()?.getText() ?? '');
    return { words: count, minutes: readingMinutes(count) };
    // `deferredRevision` is the trigger; the document itself is not reactive
  }, [deferredRevision]);

  return (
    <footer
      data-status-bar=""
      className="flex h-9 items-center gap-3 border-t border-fd-border bg-fd-card/40 px-4 text-xs text-fd-muted-foreground"
    >
      <span className="truncate font-mono">{path}</span>

      <span className="ms-auto shrink-0">{t.editor.words(words)}</span>
      <span className="shrink-0">{t.editor.minRead(minutes)}</span>

      <button
        type="button"
        onClick={() => setAutosave(!autosave)}
        title={autosave ? t.editor.autosaveOnHint : t.editor.autosaveOffHint}
        className={cn(
          'shrink-0 rounded-md px-1.5 py-0.5 hover:bg-fd-accent',
          autosave && 'text-fd-primary',
        )}
      >
        {autosave ? t.editor.autosaveOn : t.editor.autosaveOff}
      </button>

      <span className="w-20 shrink-0 text-end">
        {saving ? t.editor.saving : dirty ? t.editor.unsaved : t.editor.saved}
      </span>
    </footer>
  );
}
