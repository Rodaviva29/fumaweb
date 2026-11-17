import { getViewerLlms } from '@/lib/auth/viewer';

// The content is read at request time, so a prerender would freeze the
// build's pages into this file.
export const dynamic = 'force-dynamic';

export async function GET() {
  return new Response(await (await getViewerLlms()).index());
}
