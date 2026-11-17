import { getViewerSource } from '@/lib/auth/viewer';
import { createFromSource } from 'fumadocs-core/search/server';

/**
 * The function form, not a ready-made loader: `createFromSource` re-indexes
 * whenever it is handed a different loader instance, which is exactly what
 * happens after the editor invalidates the content. A search that kept the
 * build's index would answer with pages that no longer exist and miss the
 * ones just written.
 *
 * It is also what keeps a restricted page out of somebody's results: the
 * loader handed over is the one for the reader asking, and an index is built
 * per loader, from the pages that one holds.
 */
export const { GET } = createFromSource(getViewerSource);
