import { icons } from 'lucide-react';
import { handler } from '@/lib/editor/respond';

export const dynamic = 'force-dynamic';

/**
 * Search the Lucide set and return ready-to-draw SVG.
 *
 * The editor needs to *show* icons, and importing `lucide-react` on the
 * client to do it would pull two thousand components into the bundle. The
 * server already has them -- the published site renders page icons from the
 * same map -- so it searches and renders here, and the picker draws markup.
 *
 * The markup is built from each icon's own node data rather than by rendering
 * the component: `react-dom/server` is not importable from a route, and the
 * data is right there behind the component anyway.
 *
 * Names come from `Object.keys(icons)`, which is the canonical PascalCase set
 * that `lucideIconsPlugin` looks up. The kebab list that ships with the
 * dynamic-import map is 289 entries longer because it includes aliases, and
 * an alias written into frontmatter resolves to nothing.
 */

type IconNode = [tag: string, attributes: Record<string, unknown>][];

/** `BookOpen` -> `book open`, so "book open" and "bookopen" both match. */
function searchable(name: string): string {
  return name.replace(/([a-z\d])([A-Z])/g, '$1 $2').toLowerCase();
}

const NAMES = Object.keys(icons).sort();
const INDEX = new Map(NAMES.map((name) => [name, searchable(name)]));

const SVG_ATTRS = [
  'xmlns="http://www.w3.org/2000/svg"',
  'viewBox="0 0 24 24"',
  'fill="none"',
  'stroke="currentColor"',
  'stroke-width="2"',
  'stroke-linecap="round"',
  'stroke-linejoin="round"',
].join(' ');

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function render(name: string): string | null {
  const component = icons[name as keyof typeof icons] as unknown as {
    render?: (props: object, ref: null) => { props?: { icon?: { node?: IconNode } } };
  };

  const node = component?.render?.({}, null)?.props?.icon?.node;
  if (!node) return null;

  const children = node
    .map(([tag, attributes]) => {
      const pairs = Object.entries(attributes)
        // `key` is React bookkeeping, not an SVG attribute
        .filter(([attribute]) => attribute !== 'key')
        .map(([attribute, value]) => {
          const kebab = attribute.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase();
          return `${kebab}="${escapeAttribute(String(value))}"`;
        })
        .join(' ');

      return `<${tag}${pairs ? ` ${pairs}` : ''}/>`;
    })
    .join('');

  return `<svg ${SVG_ATTRS} width="20" height="20">${children}</svg>`;
}

export const GET = handler(async (request) => {
  const params = new URL(request.url).searchParams;
  const query = (params.get('q') ?? '').trim().toLowerCase();
  const limit = Math.min(Math.max(Number(params.get('limit')) || 60, 1), 200);
  const exact = params.get('name');

  // the picker asks for one icon by name to draw its own trigger
  if (exact) {
    // an unknown name is not an error: the field can hold whatever was
    // already in the frontmatter, and the picker simply shows no preview
    const svg = Object.hasOwn(icons, exact) ? render(exact) : null;
    return svg ? { icons: [{ name: exact, svg }], total: 1 } : { icons: [], total: 0 };
  }

  const words = query.split(/[\s-]+/).filter(Boolean);
  const matched = words.length
    ? NAMES.filter((name) => {
        const haystack = INDEX.get(name) ?? '';
        const squashed = haystack.replace(/\s+/g, '');
        return words.every((word) => haystack.includes(word) || squashed.includes(word));
      })
    : NAMES;

  const results = [];
  for (const name of matched) {
    if (results.length >= limit) break;
    const svg = render(name);
    if (svg) results.push({ name, svg });
  }

  return { total: matched.length, icons: results };
});
