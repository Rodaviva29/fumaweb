import { describe, expect, it } from 'vitest';
import { collapse, diffLines, summarise } from './diff';

describe('line diff', () => {
  it('reports no change for identical text', () => {
    const lines = diffLines('a\nb\nc', 'a\nb\nc');

    expect(lines.every((line) => line.kind === 'same')).toBe(true);
    expect(summarise(lines)).toEqual({ added: 0, removed: 0 });
  });

  it('finds an inserted line without rewriting the rest', () => {
    const lines = diffLines('a\nc', 'a\nb\nc');

    expect(summarise(lines)).toEqual({ added: 1, removed: 0 });
    expect(lines.find((line) => line.kind === 'added')?.text).toBe('b');
  });

  it('finds a removed line', () => {
    const lines = diffLines('a\nb\nc', 'a\nc');

    expect(summarise(lines)).toEqual({ added: 0, removed: 1 });
    expect(lines.find((line) => line.kind === 'removed')?.text).toBe('b');
  });

  it('reports a replacement as one removal and one addition', () => {
    const lines = diffLines('title: old', 'title: new');

    expect(summarise(lines)).toEqual({ added: 1, removed: 1 });
  });

  it('numbers lines against the side they belong to', () => {
    const lines = diffLines('a\nb', 'a\nx\nb');
    const added = lines.find((line) => line.kind === 'added');

    expect(added).toMatchObject({ text: 'x', before: null, after: 2 });
  });

  it('keeps the whole of a short file rather than collapsing it away', () => {
    const lines = diffLines('a\nb', 'a\nc');

    expect(collapse(lines, 2).some((entry) => entry.kind === 'gap')).toBe(false);
  });

  it('collapses untouched stretches, keeping context around a change', () => {
    const before = Array.from({ length: 40 }, (_, i) => `line ${i}`).join('\n');
    const after = before.replace('line 20', 'line twenty');
    const collapsed = collapse(diffLines(before, after), 2);

    const gaps = collapsed.filter((entry) => entry.kind === 'gap');
    expect(gaps.length).toBeGreaterThan(0);
    // 2 changed lines + 4 context + the two gaps that stand for the rest
    expect(collapsed.length).toBeLessThan(12);
  });

  it('treats a trailing newline as the empty last line it is', () => {
    expect(summarise(diffLines('a\n', 'a'))).toEqual({ added: 0, removed: 1 });
  });
});
