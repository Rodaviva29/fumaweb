import { readTree } from '@/lib/editor/content';
import { handler } from '@/lib/editor/respond';
import { docsBaseFor, readSiteConfig } from '@/lib/site-config';

export const dynamic = 'force-dynamic';

export const GET = handler(async () => ({ tree: await readTree(docsBaseFor(readSiteConfig())) }));
