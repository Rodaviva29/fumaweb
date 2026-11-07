import { readTree } from '@/lib/editor/content';
import { handler } from '@/lib/editor/respond';
import { docsRoute } from '@/lib/shared';

export const dynamic = 'force-dynamic';

export const GET = handler(async () => ({ tree: await readTree(docsRoute) }));
