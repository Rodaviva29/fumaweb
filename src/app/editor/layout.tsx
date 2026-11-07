import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Editor',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: LayoutProps<'/editor'>) {
  // The editor owns the whole viewport: no navbar, no sidebar, no footer.
  return <div className="flex min-h-0 flex-1 flex-col">{children}</div>;
}
