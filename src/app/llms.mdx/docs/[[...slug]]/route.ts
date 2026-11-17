import { getViewerLlms, getViewerSource } from '@/lib/auth/viewer';
import { notFound } from 'next/navigation';

// The content is read at request time, so a prerender would freeze the
// build's pages into this file.
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: RouteContext<'/llms.mdx/docs/[[...slug]]'>) {
  const { slug } = await params;
  // as the reader asking: a restricted page has no Markdown for anyone else
  const source = await getViewerSource();
  const page = source.getPage(slug?.slice(0, -1));
  if (!page) notFound();

  return new Response(await (await getViewerLlms()).page(page), {
    headers: {
      'Content-Type': 'text/markdown',
    },
  });
}
