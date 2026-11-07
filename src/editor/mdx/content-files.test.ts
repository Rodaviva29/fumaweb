import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { mdxToDocument } from './from-mdx';
import { documentToMdx } from './to-mdx';

const CONTENT_DIR = path.join(process.cwd(), 'content', 'docs');

function pageFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];

  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) return pageFiles(absolute);
    return /\.mdx?$/i.test(entry.name) ? [absolute] : [];
  });
}

const files = pageFiles(CONTENT_DIR);

/**
 * The guarantee the editor rests on: opening a real page and saving it without
 * touching anything must not change the file. Every page in `content/docs` is
 * checked, so adding a page that uses a new construct fails here first.
 */
describe('content/docs round-trips unchanged', () => {
  it('finds pages to check', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    const relative = path.relative(CONTENT_DIR, file).split(path.sep).join('/');

    it(relative, () => {
      const source = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
      const { frontmatter, doc } = mdxToDocument(source);

      expect(documentToMdx(doc, frontmatter)).toBe(source);
    });
  }
});
