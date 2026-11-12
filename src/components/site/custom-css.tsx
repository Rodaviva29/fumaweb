import { customCssFor, readSiteConfig, styleText } from '@/lib/site-config';

/**
 * The navbar and footer CSS typed into Settings.
 *
 * Rendered in the body, by the gate every site page passes through, rather
 * than in the root layout's `<head>`: down here it follows every stylesheet
 * the page loads, so at equal specificity it wins -- which is what "override"
 * has to mean. And the root layout is above `/editor` too, where a rule aimed
 * at the site's footer has no business applying.
 *
 * No `precedence` prop on purpose: with one, React would hoist the element
 * into the head and order it among the others, giving back the position this
 * was placed here to avoid.
 */
export function CustomCss({ css: own }: { css?: string }) {
  // With `css`, that one stylesheet -- the maintenance notice's, or the 404's
  // -- instead of the chrome's. Each is rendered by the screen it restyles, so
  // a rule written for one never loads anywhere else.
  const css = own === undefined ? customCssFor(readSiteConfig()) : styleText(own);
  if (!css) return null;

  return <style data-site-css="" dangerouslySetInnerHTML={{ __html: css }} />;
}
