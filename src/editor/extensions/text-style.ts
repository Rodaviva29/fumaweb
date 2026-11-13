import { Extension, Mark } from '@tiptap/core';
import { highlightBackground, safeColor } from '@/lib/text-style';

/**
 * Highlighted text: `<mark>` in the file, or `<Highlight color="...">` when it
 * has a colour other than the browser's yellow.
 */
export const Highlight = Mark.create({
  name: 'highlight',

  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element: HTMLElement) => safeColor(element.getAttribute('data-color')),
        renderHTML: (attributes: { color?: string | null }) => {
          const color = safeColor(attributes.color);
          return color
            ? { 'data-color': color, style: `background-color: ${highlightBackground(color)}; color: inherit` }
            : {};
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: 'mark' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['mark', HTMLAttributes, 0];
  },
});

/**
 * Coloured text.
 *
 * A mark of its own rather than an attribute on something else: colour is
 * independent of bold, italic and the rest, and has to combine with all of
 * them. Saved as `<Color value="...">` -- see `src/lib/text-style.ts`.
 */
export const TextColor = Mark.create({
  name: 'textColor',

  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element: HTMLElement) => safeColor(element.getAttribute('data-color')),
        renderHTML: (attributes: { color?: string | null }) => {
          const color = safeColor(attributes.color);
          return color ? { 'data-color': color, style: `color: ${color}` } : {};
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-color]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', HTMLAttributes, 0];
  },
});

/**
 * A colour for the underline, and an alignment for paragraphs and headings.
 *
 * Both are attributes added to nodes and marks the starter kit already
 * defines, which is what global attributes are for: the underline mark and
 * the paragraph stay the kit's own, and only gain a field.
 */
export const TextStyleAttributes = Extension.create({
  name: 'textStyleAttributes',

  addGlobalAttributes() {
    return [
      {
        types: ['underline'],
        attributes: {
          color: {
            default: null,
            parseHTML: (element: HTMLElement) => safeColor(element.getAttribute('data-color')),
            renderHTML: (attributes: { color?: string | null }) => {
              const color = safeColor(attributes.color);
              return color
                ? {
                    'data-color': color,
                    // a hairline in a colour is hard to tell from the text's own
                    style: `text-decoration-color: ${color}; text-decoration-thickness: 2px`,
                  }
                : {};
            },
          },
        },
      },
      {
        types: ['paragraph', 'heading'],
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (element: HTMLElement) => element.style.textAlign || null,
            renderHTML: (attributes: { textAlign?: string | null }) =>
              attributes.textAlign ? { style: `text-align: ${attributes.textAlign}` } : {},
          },
        },
      },
    ];
  },
});
