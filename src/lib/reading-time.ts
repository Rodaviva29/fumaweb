/**
 * Reading time, shared by the editor's status bar and the published page so
 * the two can never quote different numbers for the same text.
 *
 * Deliberately plain (no `server-only`, no filesystem): the status bar is a
 * client component and calls it on every keystroke.
 */

/** Roughly what a docs reader gets through in a minute. */
export const WORDS_PER_MINUTE = 220;

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** Always at least a minute: "0 min read" reads as an error, not a short page. */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}
