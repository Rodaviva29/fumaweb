'use client';

import { useSearchContext } from 'fumadocs-ui/contexts/search';
import { Search } from 'lucide-react';

/**
 * The hero search field.
 *
 * It is a button, not an input: typing happens in the site's real search
 * dialog, so there is only ever one search implementation and the hero cannot
 * drift away from the one in the navbar.
 */
export function HeroSearch({ placeholder }: { placeholder: string }) {
  const { setOpenSearch, enabled } = useSearchContext();

  if (!enabled) return null;

  return (
    // The hero's secondary action, shaped to sit beside the primary one. A
    // wide field here would be a second copy of the one already in the
    // navbar a few pixels above; this is the same dialog, in the space the
    // layout actually has for it.
    <button
      type="button"
      onClick={() => setOpenSearch(true)}
      className="inline-flex h-11 items-center gap-2 rounded-full border border-fd-border bg-fd-card ps-5 pe-2 text-sm font-medium shadow-xs transition-colors hover:bg-fd-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
    >
      <Search className="size-4 shrink-0 text-fd-muted-foreground" strokeWidth={1.5} />
      {placeholder}
      {/* Real keycaps: the heavier bottom edge is the moulding on a key,
          which is cheaper than a pill and says what the thing is. */}
      <kbd className="ms-1 hidden shrink-0 items-center gap-1 font-mono text-xs text-fd-muted-foreground sm:flex">
        <span className="rounded border border-b-2 border-fd-border bg-fd-muted px-1.5 py-0.5">
          Ctrl
        </span>
        <span className="rounded border border-b-2 border-fd-border bg-fd-muted px-1.5 py-0.5">
          K
        </span>
      </kbd>
    </button>
  );
}
