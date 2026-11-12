/**
 * Coloured text, coloured underlines and paragraph alignment.
 *
 * Markdown has none of the three, so a page stores them as components:
 *
 *     <Color value="#e11d48">red words</Color>
 *     <Underline color="#2563eb">underlined in blue</Underline>
 *     <Align to="center"> ... paragraphs ... </Align>
 *
 * Components rather than `<span style="...">`, because in MDX a `style`
 * attribute written as a string is handed to React as a string, and React
 * refuses it -- the page would not render. These names are the contract
 * between the two sides, so the values they accept live here, where the
 * editor that writes them and the site that draws them both look.
 */

export const TEXT_ALIGNS = ['left', 'center', 'right', 'justify'] as const;

export type TextAlign = (typeof TEXT_ALIGNS)[number];

export function isTextAlign(value: unknown): value is TextAlign {
  return typeof value === 'string' && (TEXT_ALIGNS as readonly string[]).includes(value);
}

/** The swatches the editor offers; any other colour can be typed. */
export const COLOR_PRESETS = [
  '#ef4444',
  '#f97316',
  '#f59e0b',
  '#22c55e',
  '#14b8a6',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#6b7280',
] as const;

/**
 * A colour as it may be written in a page, or `null`.
 *
 * A hex code, a named colour, or a colour function -- and nothing with a
 * semicolon, a brace or an angle bracket in it. The value ends up in a style
 * declaration on both sides, so this is what keeps a "colour" from being the
 * start of a second declaration.
 */
export function safeColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;

  const color = value.trim();
  const valid =
    /^#[0-9a-f]{3,8}$/i.test(color) ||
    /^[a-z]{3,30}$/i.test(color) ||
    /^(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch|color)\([^()<>{};]{1,80}\)$/i.test(color);

  return valid ? color : null;
}
