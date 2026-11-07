import { readPage, writePage } from './content';
import { ContentError } from './errors';

/**
 * Publishing and unpublishing pages in bulk.
 *
 * `draft: true` is ordinary frontmatter, so this could be done by loading
 * each page into the editor and saving it back. It is not: a round-trip
 * through the Tiptap bridge would rewrite the whole file, and a hundred
 * pages rewritten to flip one flag is a hundred chances to reformat
 * somebody's prose. Instead one line of YAML is added or removed and the
 * rest of the file is passed through byte for byte.
 *
 * The result is the same as what the editor writes when the toggle is used
 * on a single page: the key is appended last when it was absent, and it is
 * dropped rather than set to `false` when the page is published.
 */

/** How many pages one request may touch. */
export const MAX_BULK_PAGES = 500;

const FRONTMATTER = /^---\n([\s\S]*?)\n---/;

/**
 * Only an unindented `draft:` counts, which is the same rule the page tree
 * reads the flag by -- a `draft` nested under another key belongs to that
 * key, not to the page.
 */
const DRAFT_LINE = /^draft:[^\n]*$/m;

export interface PublishResult {
  /** Pages whose file was rewritten. */
  updated: string[];
  /** Pages that already had the wanted state, so nothing was written. */
  unchanged: string[];
  failed: { path: string; error: string }[];
}

/**
 * Add or remove the `draft` flag, leaving everything else as it was.
 *
 * Returns `null` when the page already has the wanted state, so a bulk
 * publish does not rewrite -- and keep a version of -- files it has nothing
 * to change.
 */
export function withDraftFlag(source: string, draft: boolean): string | null {
  // the editor writes LF, and a stray CR would end up inside the value
  const text = source.replace(/\r\n?/g, '\n');
  const block = FRONTMATTER.exec(text);

  if (!block) {
    // a page with no frontmatter is published; there is nothing to remove
    if (!draft) return null;
    return `---\ndraft: true\n---\n\n${text.replace(/^\n+/, '')}`;
  }

  const yaml = block[1];
  const line = DRAFT_LINE.exec(yaml);
  const isDraft = line ? line[0].slice('draft:'.length).trim() === 'true' : false;
  if (isDraft === draft) return null;

  const rest = text.slice(block[0].length);

  if (draft) {
    const next = line
      ? yaml.replace(DRAFT_LINE, 'draft: true')
      : // appended last, where a save from the canvas would also put a key
        // the frontmatter did not already have
        `${yaml.replace(/\s+$/, '')}\ndraft: true`;

    return `---\n${next}\n---${rest}`;
  }

  const without = yaml.replace(/^draft:[^\n]*\n?/m, '').replace(/\s+$/, '');

  // a page whose only key was `draft` loses the block entirely, which is
  // what the editor writes once the last field is gone
  if (without === '') return rest.replace(/^\n+/, '');

  return `---\n${without}\n---${rest}`;
}

/**
 * Flip the `draft` flag on several pages.
 *
 * One page failing does not stop the others: a bulk action over a tree
 * somebody else is also editing can meet a page that has just been renamed
 * or deleted, and the useful outcome is "these forty went through, this one
 * did not" rather than an all-or-nothing error.
 */
export async function setPagesDraft(paths: string[], draft: boolean): Promise<PublishResult> {
  const unique = [...new Set(paths.filter((value) => value.trim() !== ''))];

  if (unique.length === 0) throw new ContentError('No pages were given.', 400);
  if (unique.length > MAX_BULK_PAGES) {
    throw new ContentError(`At most ${MAX_BULK_PAGES} pages can be changed at once.`, 400);
  }

  const result: PublishResult = { updated: [], unchanged: [], failed: [] };

  // sequential on purpose: each write snapshots a version first, and a few
  // hundred pages opened at once is the kind of thing that runs a process
  // out of file descriptors for no gain at this size
  for (const relative of unique) {
    try {
      const page = await readPage(relative);
      const next = withDraftFlag(page.mdx, draft);

      if (next === null) {
        result.unchanged.push(page.path);
        continue;
      }

      await writePage(page.path, next);
      result.updated.push(page.path);
    } catch (error) {
      result.failed.push({
        path: relative,
        error: error instanceof ContentError ? error.message : 'Could not change this page.',
      });
    }
  }

  return result;
}
