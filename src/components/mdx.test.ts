import { describe, expect, it } from 'vitest';
import defaultMdxComponents from 'fumadocs-ui/mdx';
import { getMDXComponents } from './mdx';

/**
 * Images must not be handed to `next/image`.
 *
 * Fumadocs' default maps `img` onto it, and `next/image` needs a `width` and
 * a `height` for any string `src`. Markdown's `![alt](src)` has neither, so
 * the failure is not a missing picture: in development the component throws
 * and the whole page 500s, and in a production build it renders a
 * `/_next/image?url=...` the optimizer answers 400 for whenever the host is
 * not in `images.remotePatterns` -- which an imported wiki's host never is.
 *
 * Cheap to assert and worth asserting, because nothing else would notice:
 * this reappears by someone dropping the override, and the symptom is every
 * page with a picture on it.
 */
describe('MDX components', () => {
  it('does not render images through next/image', () => {
    const components = getMDXComponents();

    expect(components.img).toBeDefined();
    expect(components.img).not.toBe(defaultMdxComponents.img);
  });

  it('keeps the components a saved page can use', () => {
    // the editor's registry can insert these, so a page may contain them
    const components = getMDXComponents();

    for (const name of [
      'Callout',
      'Tabs',
      'Tab',
      'Steps',
      'Step',
      'Accordions',
      'Accordion',
      // what the toolbar's colour and alignment controls write
      'Color',
      'Underline',
      'Align',
    ]) {
      expect(components[name as keyof typeof components], name).toBeDefined();
    }
  });
});
