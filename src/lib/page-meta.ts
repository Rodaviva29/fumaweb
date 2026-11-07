import 'server-only';

import fs from 'node:fs';
import path from 'node:path';

/**
 * When a page was last changed.
 *
 * The timestamp is the file's mtime rather than a frontmatter field: the
 * editor writes these files, so the filesystem already knows when a page was
 * last edited and there is nothing for an author to keep up to date.
 *
 * The trade-off is that a fresh `git clone` stamps every file with the
 * checkout time, because git does not record mtimes. On a cold checkout the
 * dates are all "today" until the first edit; a CI build that wants real
 * dates would set them from `git log` before building.
 */
export function fileUpdatedAt(page: { absolutePath?: string; path: string }): number | null {
  const file = page.absolutePath ?? path.join(process.cwd(), 'content', 'docs', page.path);

  try {
    // The path is dynamic, but always resolves inside `content/docs`; without
    // this Turbopack traces the whole project into the bundle.
    return fs.statSync(/*turbopackIgnore: true*/ file).mtimeMs;
  } catch {
    // a page whose file cannot be read still renders, just undated
    return null;
  }
}

/** One date format across the site, so the home page and a doc page agree. */
export const updatedAtFormat = new Intl.DateTimeFormat('en', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});
