import { describe, expect, it } from 'vitest';
import { parseMdast } from '@/editor/mdx/processor';
import { remarkMarkStyle } from './mdx-plugins';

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
