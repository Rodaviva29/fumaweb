'use client';

import { createContext, use } from 'react';
import { FALLBACK_LOCALE } from '@/lib/shared';
import { strings, type Strings } from '@/lib/strings';

/**
 * Interface text for the editor.
 *
 * `/editor` has no `[lang]` segment -- it is a tool, not a published page --
 * so its language is the main language from the settings, handed down by the
 * server when the shell renders. A context rather than a prop on every
 * component: the value never changes within a page load, and threading it
 * through a dozen layers would be noise.
 */
const StringsContext = createContext<Strings>(strings('en'));

/**
 * The language tag itself, for the places a dictionary cannot help.
 *
 * Dates and "7 minutes ago" are formatted by `Intl`, which already knows
 * every language's plurals and word order -- writing those out by hand is
 * how a translation ends up saying "há 1 minutos".
 */
const LocaleContext = createContext<string>(FALLBACK_LOCALE);

/**
 * The same dictionary, reachable from outside React.
 *
 * The store and the `/` menu's ProseMirror plugin are not components and
 * cannot call `useStrings`, but they put words on screen all the same. The
 * provider publishes the active dictionary here as it renders, which is safe
 * because it is derived from a prop that cannot change within a page load.
 *
 * Browser only: on the server one module-level value would be shared by every
 * request, and these callers only ever run on the client.
 */
let active: Strings = strings(FALLBACK_LOCALE);

export function editorStrings(): Strings {
  return active;
}

export function StringsProvider({
  locale,
  children,
}: {
  locale: string;
  children: React.ReactNode;
}) {
  const dictionary = strings(locale);
  if (typeof window !== 'undefined') active = dictionary;

  return (
    <LocaleContext value={locale}>
      <StringsContext value={dictionary}>{children}</StringsContext>
    </LocaleContext>
  );
}

export function useStrings(): Strings {
  return use(StringsContext);
}

export function useLocale(): string {
  return use(LocaleContext);
}
