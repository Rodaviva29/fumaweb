import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { MaintenanceGate } from '@/components/site/maintenance';
import { SiteFooter } from '@/components/site/site-footer';
import { baseOptions } from '@/lib/layout.shared';
import { resolveLocale } from '@/lib/locale';

export default async function Layout({ children, params }: LayoutProps<'/[lang]'>) {
  const locale = resolveLocale((await params).lang);

  return (
    <MaintenanceGate locale={locale}>
      <HomeLayout {...(await baseOptions(locale))} className="flex-1">
        {children}
      </HomeLayout>
      <SiteFooter locale={locale} />
    </MaintenanceGate>
  );
}
