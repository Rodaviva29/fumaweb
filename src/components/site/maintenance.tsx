import { headers } from 'next/headers';
import Link from 'next/link';
import { Wrench } from 'lucide-react';
import type { ReactNode } from 'react';
import { getEditorAccess } from '@/lib/auth/access';
import { readSiteConfig, textFor } from '@/lib/site-config';
import { strings } from '@/lib/strings';
import { CustomCss } from './custom-css';
import { Logo, logoProps } from './logo';

/**
 * Maintenance mode.
 *
 * With it on, the site is replaced by a notice -- except for anyone who may
 * use the editor, who keeps seeing the real pages with a reminder bar. That
 * exception is the point: without it, turning maintenance on would hide the
 * very site you are maintaining, and you could not check your work.
 *
 * `/editor` has its own layout and is never gated, so the switch can always
 * be turned back off.
 */
export async function MaintenanceGate({
  children,
  locale,
}: {
  children: ReactNode;
  /** The language the page was asked in, for the notice and the bar; the main one without. */
  locale?: string | null;
}) {
  const config = readSiteConfig();
  const language = locale ?? config.i18n.defaultLocale;
  if (!config.maintenance.enabled) {
    return (
      <>
        <CustomCss />
        {children}
      </>
    );
  }

  const access = await getEditorAccess(await headers());

  // Only a *verified* editor passes through. With no Discord app configured
  // the editor is open to anyone on localhost, and treating that as "may
  // edit" would mean the notice could never be seen -- not even by the person
  // who just switched it on. `/editor` is reachable either way, so nobody is
  // locked out by being shown the notice.
  if (access.status === 'allowed' && !access.unprotected) {
    return (
      <>
        <MaintenanceBar locale={language} />
        <CustomCss />
        {children}
      </>
    );
  }

  return <MaintenanceScreen locale={language} />;
}

/**
 * Whether this visitor is being shown the notice instead of the site.
 *
 * A page calls this to return nothing at all. The gate above already keeps
 * the content off the screen, but the page is still rendered and ships inside
 * Next's RSC payload, so "hidden" content was readable in the page source.
 * Bailing out here means it is never produced.
 */
export async function maintenanceHidesContent(): Promise<boolean> {
  if (!readSiteConfig().maintenance.enabled) return false;

  const access = await getEditorAccess(await headers());
  return !(access.status === 'allowed' && !access.unprotected);
}

function MaintenanceBar({ locale }: { locale: string }) {
  const t = strings(locale);

  return (
    <div className="border-b border-fd-warning/30 bg-fd-warning/10 px-4 py-2 text-center text-sm text-fd-warning">
      {t.maintenance.barNotice}{' '}
      <Link href="/editor" className="underline underline-offset-2">
        {t.maintenance.barAction}
      </Link>
      .
    </div>
  );
}

function MaintenanceScreen({ locale }: { locale: string }) {
  const config = readSiteConfig();
  const t = strings(locale);
  // the language's own text, or the built-in wording in that language
  const title = textFor(config.maintenance.title, locale) || t.maintenance.title;
  const message = textFor(config.maintenance.message, locale) || t.maintenance.message;

  return (
    // the id is for the notice's custom CSS
    <main
      id="maintenance-screen"
      lang={locale}
      className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 py-20 text-center"
    >
      <CustomCss css={config.maintenance.css} />
      <Link href="/" className="inline-flex">
        <Logo {...logoProps(config.site)} />
      </Link>

      <span className="grid size-14 place-items-center rounded-2xl bg-fd-primary/10 text-fd-primary">
        <Wrench className="size-6" />
      </span>

      <div className="space-y-3">
        <h1 className="text-3xl font-bold tracking-[-0.03em] text-balance sm:text-4xl">{title}</h1>
        <p className="mx-auto max-w-md text-fd-muted-foreground text-balance">{message}</p>
      </div>
    </main>
  );
}
