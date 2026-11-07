'use client';

import { Check, Copy } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { documentToMdx, type TiptapNode } from '../mdx';
import { getEditor, useEditorStore } from '../store';
import { useStrings } from '../strings';

/**
 * The exact MDX that a save would write. Serialising is deferred so typing
 * stays responsive on long pages, and seeing the real output is what makes the
 * visual editor trustworthy on a file you have to review in a pull request.
 */
export function MdxPanel() {
  const t = useStrings().mdx;
  const revision = useEditorStore((state) => state.revision);
  const frontmatter = useEditorStore((state) => state.frontmatter);
  const deferredRevision = useDeferredValue(revision);
  const [copied, setCopied] = useState(false);

  const mdx = useMemo(() => {
    const editor = getEditor();
    if (!editor) return '';

    try {
      return documentToMdx(editor.getJSON() as TiptapNode, frontmatter);
    } catch (error) {
      return `# ${t.failed}\n\n${error instanceof Error ? error.message : String(error)}`;
    }
    // `deferredRevision` is the trigger: the document itself is not reactive.
  }, [deferredRevision, frontmatter, t.failed]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(mdx);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard permissions can be denied; the text is selectable anyway */
    }
  };

  const lines = mdx === '' ? 0 : mdx.trimEnd().split('\n').length;

  return (
    <aside className="flex w-[26rem] shrink-0 flex-col border-s border-fd-border bg-fd-card/40">
      <header className="flex items-center gap-2 border-b border-fd-border px-3 py-2">
        <h2 className="flex-1 text-xs font-medium tracking-wide text-fd-muted-foreground uppercase">
          {t.title}
        </h2>
        <span className="font-mono text-[10px] text-fd-muted-foreground">{t.lines(lines)}</span>
        <button
          type="button"
          title={t.copy}
          onClick={copy}
          className="rounded-md p-1 text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-accent-foreground"
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        </button>
      </header>

      <pre className="flex-1 overflow-auto p-3 font-mono text-xs leading-relaxed whitespace-pre">
        {mdx}
      </pre>
    </aside>
  );
}
