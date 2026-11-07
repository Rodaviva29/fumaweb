import { getDocsLlms, getSource } from '@/lib/source';
import { notFound } from 'next/navigation';

// The content is read at request time, so a prerender would freeze the
// build's pages into this file.
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: RouteContext<'/llms.mdx/docs/[[...slug]]'>) {
  const { slug } = await params;
  const source = await getSource();
  const page = source.getPage(slug?.slice(0, -1));
  if (!page) notFound();

  return new Response(await (await getDocsLlms()).page(page), {
    headers: {
      'Content-Type': 'text/markdown',
    },
  });
}
