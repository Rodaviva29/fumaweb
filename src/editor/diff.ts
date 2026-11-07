/**
 * A line diff, so a version in the history can be judged before it is
 * restored rather than only read.
 *
 * Plain Myers-style LCS over whole lines. Deliberately dependency-free and
 * deliberately not word-level: for MDX, a changed line is the unit people
 * think in, and a word diff inside a paragraph of prose is noisier than it
 * is useful.
 */

export type DiffKind = 'same' | 'added' | 'removed';

export interface DiffLine {
  kind: DiffKind;
  text: string;
  /** 1-based line number in the old text, when it has one. */
  before: number | null;
  /** 1-based line number in the new text, when it has one. */
  after: number | null;
}

export interface DiffSummary {
  added: number;
  removed: number;
}

/** Length of the longest common subsequence, as a table of prefixes. */
function lcsTable(a: string[], b: string[]): Uint32Array[] {
  const table: Uint32Array[] = Array.from(
    { length: a.length + 1 },
    () => new Uint32Array(b.length + 1),
  );

  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i]![j] =
        a[i] === b[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }

  return table;
}

export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split('\n');
  const b = after.split('\n');
  const table = lcsTable(a, b);

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;

  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      lines.push({ kind: 'same', text: a[i]!, before: i + 1, after: j + 1 });
      i++;
      j++;
    } else if (table[i + 1]![j]! >= table[i]![j + 1]!) {
      lines.push({ kind: 'removed', text: a[i]!, before: i + 1, after: null });
      i++;
    } else {
      lines.push({ kind: 'added', text: b[j]!, before: null, after: j + 1 });
      j++;
    }
  }

  while (i < a.length) {
    lines.push({ kind: 'removed', text: a[i]!, before: i + 1, after: null });
    i++;
  }

  while (j < b.length) {
    lines.push({ kind: 'added', text: b[j]!, before: null, after: j + 1 });
    j++;
  }

  return lines;
}

export function summarise(lines: DiffLine[]): DiffSummary {
  let added = 0;
  let removed = 0;

  for (const line of lines) {
    if (line.kind === 'added') added++;
    else if (line.kind === 'removed') removed++;
  }

  return { added, removed };
}

/**
 * Drop runs of unchanged lines, keeping `context` of them around each change.
 *
 * A version of a long page usually differs in one paragraph; showing the
 * whole file to point at three lines buries the answer.
 */
export function collapse(lines: DiffLine[], context = 2): (DiffLine | { kind: 'gap'; count: number })[] {
  const keep = new Set<number>();

  lines.forEach((line, index) => {
    if (line.kind === 'same') return;
    for (let i = index - context; i <= index + context; i++) {
      if (i >= 0 && i < lines.length) keep.add(i);
    }
  });

  const out: (DiffLine | { kind: 'gap'; count: number })[] = [];
  let skipped = 0;

  lines.forEach((line, index) => {
    if (keep.has(index)) {
      if (skipped > 0) {
        out.push({ kind: 'gap', count: skipped });
        skipped = 0;
      }
      out.push(line);
    } else {
      skipped++;
    }
  });

  if (skipped > 0) out.push({ kind: 'gap', count: skipped });
  return out;
}
