import { describe, expect, it } from 'vitest';
import { parseMdast } from '@/editor/mdx/processor';
import { remarkLinkedImages, remarkMarkStyle } from './mdx-plugins';

describe('remarkMarkStyle', () => {
  it('turns a styled <mark> into <Mark> with only its colours, and leaves a plain one', () => {
    const tree = parseMdast('A <mark style="color: red; font-size: 40px">x</mark> <mark>y</mark>\n');
    remarkMarkStyle()(tree as never);

    const [, styled, , plain] = (tree.children[0] as unknown as { children: { name?: string; attributes?: unknown[] }[] }).children;
    expect(styled.name).toBe('Mark');
    expect(styled.attributes).toEqual([{ type: 'mdxJsxAttribute', name: 'color', value: 'red' }]);
    expect(plain.name).toBe('mark');
  });
});

describe('remarkLinkedImages', () => {
  it('marks a picture inside a link, so the image viewer leaves it a link', () => {
    const tree = parseMdast('![alone](/a.png) [![badge](/b.png)](/docs) [**![bold](/c.png)**](/x)\n');
    remarkLinkedImages()(tree as never);

    const linked: Record<string, boolean> = {};
    const walk = (node: { type: string; alt?: string; data?: { hProperties?: { dataLinked?: boolean } }; children?: unknown[] }) => {
      if (node.type === 'image') linked[node.alt ?? ''] = node.data?.hProperties?.dataLinked === true;
      for (const child of node.children ?? []) walk(child as never);
    };
    walk(tree as never);

    expect(linked).toEqual({ alone: false, badge: true, bold: true });
  });
});
