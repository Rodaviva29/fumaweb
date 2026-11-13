import { parseMarkStyle } from './text-style';

interface Node {
  type: string;
  name?: string | null;
  attributes?: { type: string; name?: string; value?: unknown }[];
  children?: Node[];
}

/**
 * GitBook's coloured `<mark style="color: red">`, made something React can
 * draw.
 *
 * A `style` written as a string reaches React as a string, and React throws:
 * the whole page fails. MDX does not send an element written as JSX through
 * the components map either -- only Markdown syntax -- so a `mark` component
 * would never see it. This rewrites the element at compile time into the
 * `Mark` component, with the two colours the style held and nothing else.
 * The file itself is untouched.
 */
export function remarkMarkStyle() {
  return (tree: Node) => {
    const visit = (node: Node) => {
      if (
        (node.type === 'mdxJsxTextElement' || node.type === 'mdxJsxFlowElement') &&
        node.name === 'mark'
      ) {
        const style = node.attributes?.find(
          (attribute) => attribute.type === 'mdxJsxAttribute' && attribute.name === 'style',
        );

        if (style && typeof style.value === 'string') {
          const { color, background } = parseMarkStyle(style.value);
          node.name = 'Mark';
          node.attributes = [
            ...(node.attributes ?? []).filter((attribute) => attribute !== style),
            ...(color ? [{ type: 'mdxJsxAttribute', name: 'color', value: color }] : []),
            ...(background ? [{ type: 'mdxJsxAttribute', name: 'background', value: background }] : []),
          ];
        }
      }

      for (const child of node.children ?? []) visit(child);
    };

    visit(tree);
  };
}
