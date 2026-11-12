import { customCssFor, readSiteConfig } from '@/lib/site-config';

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
export function CustomCss() {
  const css = customCssFor(readSiteConfig());
  if (!css) return null;

  return <style data-site-css="" dangerouslySetInnerHTML={{ __html: css }} />;
}
