import { getSource } from '@/lib/source';
import { createFromSource } from 'fumadocs-core/search/server';

/**
 * The function form, not a ready-made loader: `createFromSource` re-indexes
 * whenever it is handed a different loader instance, which is exactly what
 * happens after the editor invalidates the content. A search that kept the
 * build's index would answer with pages that no longer exist and miss the
 * ones just written.
 */
export const { GET } = createFromSource(getSource);
