'use client';

import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { useEffect, useState } from 'react';
import type { IntercomRegion } from '@/lib/shared';

/** The part of the settings this needs; `SiteConfig['integrations']`. */
export interface IntegrationsConfig {
  umami: { scriptUrl: string; websiteId: string };
  googleAnalytics: { measurementId: string };
  intercom: { appId: string; region: IntercomRegion };
  crisp: { websiteId: string };
  trackPrivatePages: boolean;
  customHead: string;
  customBody: string;
}

type Queue = ((...args: unknown[]) => void) & { q?: unknown[][]; c?: (args: unknown[]) => void };

declare global {
  interface Window {
    umami?: { track: (...args: unknown[]) => void };
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    Intercom?: Queue;
    $crisp?: unknown[];
    CRISP_WEBSITE_ID?: string;
  }
}

const INTERCOM_API: Record<IntercomRegion, string> = {
  us: 'https://api-iam.intercom.io',
  eu: 'https://api-iam.eu.intercom.io',
  au: 'https://api-iam.au.intercom.io',
};

/**
 * Whether the page on screen is one whose address should stay on this site:
 * a restricted page, or a draft being previewed. The docs page marks itself
 * with `data-private-page`; read from the page rather than passed down,
 * because this sits in the layout and lives on across navigations.
 */
function isPrivatePage(): boolean {
  return document.querySelector('[data-private-page]') !== null;
}

/**
 * Runs a call into a third-party service without letting it take the page
 * down: an error in an effect unmounts the whole tree, and a tracker that
 * failed to load or changed its API is no reason for a page to vanish.
 */
function safely(call: () => void) {
  try {
    call();
  } catch (error) {
    console.warn('[integrations]', error);
  }
}

/** Calls `name` on `target` if it is a function by then; before a script loads it is not. */
function callIfReady(target: unknown, name: string, ...args: unknown[]) {
  const fn = (target as Record<string, unknown> | undefined)?.[name];
  if (typeof fn === 'function') safely(() => fn.apply(target, args));
}

/** What has been added to the page already: a layout that remounts does not add it twice. */
const injected = new Set<string>();

/**
 * HTML written in Settings, added to `<head>` or the end of `<body>`.
 *
 * A `<script>` put in place through `innerHTML` never runs, so each one is
 * replaced by a fresh element with the same attributes and text, which does.
 * Once per page load: the layout is kept across client navigations, and an
 * analytics snippet that ran on every one would count each visit many times.
 */
function addCustomCode(html: string, where: 'head' | 'body') {
  const key = `${where}\n${html}`;
  if (!html || injected.has(key)) return;
  injected.add(key);

  const template = document.createElement('template');
  template.innerHTML = html;
  const parent = where === 'head' ? document.head : document.body;
  const nodes = [...template.content.childNodes];
  for (const node of nodes) parent.appendChild(node);

  for (const node of nodes) {
    if (!(node instanceof Element)) continue;
    const scripts = node instanceof HTMLScriptElement ? [node] : [...node.querySelectorAll('script')];
    for (const old of scripts) {
      const fresh = document.createElement('script');
      for (const attribute of old.attributes) fresh.setAttribute(attribute.name, attribute.value);
      fresh.text = old.text;
      old.replaceWith(fresh);
    }
  }
}

/**
 * The analytics and chat services set up in Settings > Integrations, on the
 * published site. The editor is not under this layout, so editing is never
 * counted as a visit.
 *
 * Page views are sent by hand, once per address: a restricted page can then
 * be left out, which a tracker following the history on its own would not
 * allow, and a client navigation is counted like a page load.
 */
export function SiteIntegrations({ config }: { config: IntegrationsConfig }) {
  const pathname = usePathname();
  const { umami, googleAnalytics, intercom, crisp } = config;
  // the globals each loader expects are set first, then the scripts load
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (googleAnalytics.measurementId && !window.gtag) {
      window.dataLayer = window.dataLayer ?? [];
      window.gtag = function gtag() {
        // gtag.js reads `arguments` objects off the queue, not arrays
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer!.push(arguments);
      };
      window.gtag('js', new Date());
      window.gtag('config', googleAnalytics.measurementId, { send_page_view: false });
    }

    if (intercom.appId && !window.Intercom) {
      const queue: Queue = (...args: unknown[]) => queue.c!(args);
      queue.q = [];
      queue.c = (args) => queue.q!.push(args);
      window.Intercom = queue;
      queue('boot', { api_base: INTERCOM_API[intercom.region], app_id: intercom.appId });
    }

    if (crisp.websiteId && !window.$crisp) {
      window.$crisp = [];
      window.CRISP_WEBSITE_ID = crisp.websiteId;
    }

    safely(() => addCustomCode(config.customHead, 'head'));
    safely(() => addCustomCode(config.customBody, 'body'));
    setReady(true);
  }, [googleAnalytics.measurementId, intercom.appId, intercom.region, crisp.websiteId, config.customHead, config.customBody]);

  // one page view per address, on arrival and after every navigation
  useEffect(() => {
    if (!ready) return;
    if (!config.trackPrivatePages && isPrivatePage()) return;

    // Umami's own call reads the address and title itself; before its script
    // has loaded there is nothing to call, and `onLoad` below counts the page
    callIfReady(window.umami, 'track');
    if (typeof window.gtag === 'function') {
      safely(() =>
        window.gtag!('event', 'page_view', {
          page_location: window.location.href,
          page_path: pathname,
          page_title: document.title,
        }),
      );
    }
    // tells the messenger which page the visitor is on
    if (typeof window.Intercom === 'function') safely(() => window.Intercom!('update'));
  }, [pathname, ready, config.trackPrivatePages]);

  if (!ready) return null;

  // The ids are prefixed on purpose. The browser makes an element with
  // id="umami" into `window.umami`, so until the tracker had loaded, the
  // script tag itself stood where the tracker was looked for.

  return (
    <>
      {umami.websiteId ? (
        <Script
          id="site-umami"
          src={umami.scriptUrl}
          data-website-id={umami.websiteId}
          // counted by hand above, so a private page can be left out
          data-auto-track="false"
          strategy="afterInteractive"
          onLoad={() => {
            if (config.trackPrivatePages || !isPrivatePage()) callIfReady(window.umami, 'track');
          }}
        />
      ) : null}
      {googleAnalytics.measurementId ? (
        <Script
          id="site-google-analytics"
          src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(googleAnalytics.measurementId)}`}
          strategy="afterInteractive"
        />
      ) : null}
      {intercom.appId ? (
        <Script
          id="site-intercom"
          src={`https://widget.intercom.io/widget/${encodeURIComponent(intercom.appId)}`}
          strategy="lazyOnload"
        />
      ) : null}
      {crisp.websiteId ? (
        <Script id="site-crisp" src="https://client.crisp.chat/l.js" strategy="lazyOnload" />
      ) : null}
    </>
  );
}

/** A docs page that is restricted or a draft says so, for `SiteIntegrations` to read. */
export function PrivatePageMark() {
  return <span hidden data-private-page="" />;
}
