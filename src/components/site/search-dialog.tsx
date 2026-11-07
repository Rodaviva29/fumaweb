'use client';

import type { DefaultSearchDialogProps } from 'fumadocs-ui/components/dialog/search-default';
import { I18nProvider } from 'fumadocs-ui/contexts/i18n';
import { usePathname } from 'next/navigation';
import { Suspense, lazy } from 'react';
import { LOCALE_CODES } from '@/lib/shared';
import { fumadocsText } from '@/lib/strings';

/** Lazy, as Fumadocs loads it: the dialog carries its own search client. */
const DefaultSearchDialog = lazy(() => import('fumadocs-ui/components/dialog/search-default'));

/**
 * The Ctrl+K dialog, in the language of the page behind it.
 *
 * Fumadocs renders the dialog from the root provider, beside the page rather
 * than inside it, so it sits above `[lang]` and the translations supplied
 * there never reach it -- on `/en/docs` it would still show the site's main
 * language. This re-supplies them from the URL.
 *
 * Only a prefixed URL is handled: an unprefixed one is the main language,
 * which the root provider has already supplied. That is what keeps this from
 * needing the configuration, which a client component cannot read.
 */
export function LocalisedSearchDialog(props: DefaultSearchDialogProps) {
  const prefix = (usePathname() || '/').split('/')[1] ?? '';
  const locale = (LOCALE_CODES as readonly string[]).includes(prefix) ? prefix : null;

  const dialog = (
    <Suspense fallback={null}>
      <DefaultSearchDialog {...props} />
    </Suspense>
  );

  if (!locale) return dialog;

  return <I18nProvider translations={fumadocsText(locale)}>{dialog}</I18nProvider>;
}
