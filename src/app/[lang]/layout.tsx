import { I18nProvider } from 'fumadocs-ui/contexts/i18n';
import { SiteIntegrations } from '@/components/site/integrations';
import { resolveLocale } from '@/lib/locale';
import { siteFumadocsText } from '@/lib/interface-text';
import { readSiteConfig } from '@/lib/site-config';

/**
 * Fumadocs' interface text for the language in the URL.
 *
 * The root layout already supplies the main language's, but it sits above
 * `[lang]` and so cannot see which language is actually being read. Stacked
 * providers merge, with the inner one winning, so this corrects the navbar,
 * sidebar, table of contents and page actions on a non-default locale --
 * `/en/docs` stays English even when the site's main language is pt-BR.
 *
 * The Ctrl+K dialog is outside this subtree -- Fumadocs renders it next to
 * the page rather than inside it -- so it reads the URL itself; see
 * `components/site/search-dialog.tsx`.
 *
 * The analytics and chat services of Settings > Integrations load here too:
 * this layout holds every published page and not the editor, so editing is
 * never counted. While maintenance is on there is no site to count.
 */
export default async function Layout({ children, params }: LayoutProps<'/[lang]'>) {
  const locale = resolveLocale((await params).lang);
  const { integrations, maintenance } = readSiteConfig();
  const anything = Boolean(
    integrations.umami.websiteId ||
      integrations.googleAnalytics.measurementId ||
      integrations.intercom.appId ||
      integrations.crisp.websiteId ||
      integrations.customHead ||
      integrations.customBody,
  );

  return (
    <I18nProvider translations={siteFumadocsText(locale)}>
      {children}
      {anything && !maintenance.enabled ? <SiteIntegrations config={integrations} /> : null}
    </I18nProvider>
  );
}
