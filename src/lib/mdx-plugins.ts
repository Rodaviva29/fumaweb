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
/**
 * Marks a Markdown picture that sits inside a link, `[![alt](src)](href)`.
 *
 * Such a picture is a button for the link around it -- a badge, a banner --
 * and has to stay one: the image viewer would otherwise open over the click,
 * and the link would be the second thing to happen. A component rendering a
 * picture cannot see what is around it, so the mark is put on at compile
 * time, as `data-linked` on the image.
 */
export function remarkLinkedImages() {
  return (tree: Node) => {
    const visit = (node: Node, linked: boolean) => {
      const inLink = linked || node.type === 'link' || node.type === 'linkReference';

      if (inLink && (node.type === 'image' || node.type === 'imageReference')) {
        const data = (node as Node & { data?: { hProperties?: Record<string, unknown> } }).data ?? {};
        (node as Node & { data?: unknown }).data = {
          ...data,
          hProperties: { ...data.hProperties, dataLinked: true },
        };
      }

      for (const child of node.children ?? []) visit(child, inLink);
    };

    visit(tree, false);
  };
}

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
