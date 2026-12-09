import { Node } from '@tiptap/core';

/**
 * A line break inside a paragraph that Markdown reads as a space: the source
 * of a paragraph wrapped over two lines.
 *
 * It used to stay a `\n` inside the text, drawn as a line break by the
 * canvas's `white-space`. Typing right next to it then let the browser turn
 * it into a `<br>`, which ProseMirror reads as a hard break, and the file was
 * saved with a trailing backslash it never had. As a node of its own it is a
 * `<br>` from the start, marked so it reads back as itself, and saves as the
 * newline it was.
 *
 * It keeps the marks of the text around it, so a bold sentence wrapped over
 * two lines stays one `**...**`.
 */
export const SoftBreakNode = Node.create({
  name: 'softBreak',
  inline: true,
  group: 'inline',
  selectable: false,

  parseHTML() {
    // ahead of the hard break's plain `br`
    return [{ tag: 'br[data-soft-break]', priority: 60 }];
  },

  renderHTML() {
    return ['br', { 'data-soft-break': '' }];
  },

  renderText() {
    return '\n';
  },
});
