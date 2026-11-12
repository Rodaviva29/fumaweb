'use client';

import { PrefetchKind } from 'next/dist/client/components/router-reducer/router-reducer-types';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Addresses that are not pages of the site, and gain nothing from this. */
const SKIPPED = /^\/(?:editor|api|og|_next|docs-assets)(?:\/|$)|\.[a-z0-9]+$/i;

/**
 * Fetches a page when the pointer reaches its link, so the click finds it
 * already there.
 *
 * The pages are rendered per request -- they are read from disk, and the
 * editor can change them at any moment -- and for such a page Next's own
 * prefetch only brings the layout, not the content. So every change of page
 * waited on a full round trip to the server, started at the click. Between a
 * pointer arriving on a link and the button going down there are a couple of
 * hundred milliseconds, which on most connections is the whole request.
 *
 * On intent rather than for every link in view: the sidebar alone can hold
 * dozens, and each would be a page rendered for a visitor who was never
 * going to open it.
 */
export function IntentPrefetch() {
  const router = useRouter();

  useEffect(() => {
    const seen = new Map<string, number>();

    const warm = (event: Event) => {
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(target instanceof HTMLAnchorElement)) return;
      if (target.target && target.target !== '_self') return;
      if (target.hasAttribute('download')) return;

      const url = new URL(target.href, location.href);
      if (url.origin !== location.origin) return;
      if (SKIPPED.test(url.pathname)) return;
      if (url.pathname === location.pathname && url.search === location.search) return;

      // once per link while what was fetched is still usable
      const key = url.pathname + url.search;
      const last = seen.get(key);
      const now = Date.now();
      if (last !== undefined && now - last < 30_000) return;
      seen.set(key, now);

      router.prefetch(key, { kind: PrefetchKind.FULL });
    };

    // `pointerenter` does not bubble, so it is caught on the way down
    document.addEventListener('pointerenter', warm, { capture: true, passive: true });
    document.addEventListener('touchstart', warm, { capture: true, passive: true });
    document.addEventListener('focusin', warm, { passive: true });

    return () => {
      document.removeEventListener('pointerenter', warm, { capture: true });
      document.removeEventListener('touchstart', warm, { capture: true });
      document.removeEventListener('focusin', warm);
    };
  }, [router]);

  return null;
}
