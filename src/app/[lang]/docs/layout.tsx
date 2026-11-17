import { DocsLayout } from 'fumadocs-ui/layouts/notebook';
import { MaintenanceGate } from '@/components/site/maintenance';
import { SiteFooter } from '@/components/site/site-footer';
import { baseOptions, DrawerLanguageSwitch } from '@/lib/layout.shared';
import { resolveLocale, sourceLocale } from '@/lib/locale';
import { readSiteConfig } from '@/lib/site-config';
import { getViewerSource } from '@/lib/auth/viewer';

/**
 * The notebook layout rather than the default docs one: it puts the navbar
 * across the top with the sidebar beneath, so a doc page carries the same
 * chrome as the wiki home page instead of folding the navigation into the
 * sidebar.
 */
export default async function Layout({ children, params }: LayoutProps<'/[lang]/docs'>) {
  const locale = resolveLocale((await params).lang);
  const lang = sourceLocale(locale);
  const [source, base] = await Promise.all([
    // the sidebar lists what this reader may open, and nothing else
    getViewerSource(),
    baseOptions(locale, { sidebarMenu: true }),
  ]);

  return (
    <MaintenanceGate locale={locale}>
      <DocsLayout
        tree={source.getPageTree(lang)}
        {...base}
        nav={{ ...base.nav, mode: 'top' }}
        // "every folder open" is any depth the tree can have; closed, only the
        // folders on the way to the page being read open, which is Fumadocs' own
        sidebar={{
          defaultOpenLevel: readSiteConfig().sidebar.openFolders ? 99 : 0,
          footer: <DrawerLanguageSwitch />,
        }}
      >
        {children}
      </DocsLayout>

      {/* Full width, below the layout -- the footer spans the page rather
          than the article column. The cost is that the two sticky columns
          are pushed up over its height when it comes into view: they are
          sticky within grid areas that end where the article ends, and
          nothing outside those areas can extend them. */}
      {readSiteConfig().footer.showOnDocs ? <SiteFooter locale={locale} /> : null}
    </MaintenanceGate>
  );
}
