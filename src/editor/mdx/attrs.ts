import type { MdxJsxAttribute, MdxJsxFlowElement, MdxJsxTextElement } from 'mdast-util-mdx';
import { parseLiteral, printLiteral } from './literal';
import type { AttrSpec, ComponentSpec } from './types';

export type JsxElement = MdxJsxFlowElement | MdxJsxTextElement;

/** A JSX attribute value in its three MDX shapes. */
type RawAttr = string | { expr: string } | true;

function readRawAttrs(element: JsxElement): Record<string, RawAttr> {
  const out: Record<string, RawAttr> = {};

  for (const attr of element.attributes) {
    // `{...props}` spreads carry no name; they are handled by the raw fallback.
    if (attr.type !== 'mdxJsxAttribute') continue;

    const { name, value } = attr;
    if (value === null || value === undefined) {
      out[name] = true; // boolean shorthand, e.g. `persist`
    } else if (typeof value === 'string') {
      out[name] = value;
    } else {
      out[name] = { expr: value.value ?? '' };
    }
  }

  return out;
}

/**
 * True when the element carries anything the registry cannot represent
 * (attribute spreads, or attributes outside the spec). Such elements fall back
 * to a verbatim raw MDX node so nothing is silently dropped on save.
 */
export function hasUnsupportedAttributes(element: JsxElement, spec: ComponentSpec): boolean {
  for (const attr of element.attributes) {
    if (attr.type !== 'mdxJsxAttribute') return true;
    if (!(attr.name in spec.attrs)) return true;
  }
  return false;
}

/** Convert MDX attributes into Tiptap node attributes, following the spec. */
export function toNodeAttrs(
  element: JsxElement,
  spec: ComponentSpec,
): Record<string, unknown> {
  const raw = readRawAttrs(element);
  const attrs: Record<string, unknown> = {};

  for (const [key, attrSpec] of Object.entries(spec.attrs)) {
    const value = raw[attrSpec.jsx ?? key];
    attrs[key] = decodeAttr(value, attrSpec);
  }

  return attrs;
}

function decodeAttr(value: RawAttr | undefined, spec: AttrSpec): unknown {
  if (value === undefined) return spec.default ?? null;

  switch (spec.kind) {
    case 'string':
      // `title={'x'}` is equivalent to `title="x"`
      if (typeof value === 'string') return value;
      if (value === true) return true;
      return typeof parseLiteral(value.expr) === 'string'
        ? (parseLiteral(value.expr) as string)
        : { expr: value.expr };

    case 'bool':
      if (value === true) return true;
      if (typeof value === 'string') return value !== 'false';
      return parseLiteral(value.expr) === true;

    case 'json': {
      if (value === true) return spec.default ?? null;
      if (typeof value === 'string') return value;
      const parsed = parseLiteral(value.expr);
      // keep the raw source when it is not a plain literal we can reprint
      return parsed === undefined ? { expr: value.expr } : parsed;
    }

    case 'expr':
      if (value === true) return true;
      if (typeof value === 'string') return value;
      return { expr: value.expr };
  }
}

function isExprBox(value: unknown): value is { expr: string } {
  return typeof value === 'object' && value !== null && 'expr' in value;
}

/** Convert Tiptap node attributes back into MDX attributes. */
export function toMdxAttributes(
  attrs: Record<string, unknown> | undefined,
  spec: ComponentSpec,
): MdxJsxAttribute[] {
  const out: MdxJsxAttribute[] = [];
  if (!attrs) return out;

  for (const [key, attrSpec] of Object.entries(spec.attrs)) {
    const name = attrSpec.jsx ?? key;
    const value = attrs[key];

    if (value === null || value === undefined || value === '') continue;
    // omit attributes that merely restate the component's own default
    if (attrSpec.default !== undefined && deepEqual(value, attrSpec.default)) continue;

    if (isExprBox(value)) {
      out.push(expressionAttribute(name, value.expr));
      continue;
    }

    switch (attrSpec.kind) {
      case 'string':
        out.push({ type: 'mdxJsxAttribute', name, value: String(value) });
        break;

      case 'bool':
        if (value === true) out.push({ type: 'mdxJsxAttribute', name, value: null });
        break;

      case 'json':
        out.push(expressionAttribute(name, printLiteral(value)));
        break;

      case 'expr':
        if (value === true) out.push({ type: 'mdxJsxAttribute', name, value: null });
        else out.push(expressionAttribute(name, String(value)));
        break;
    }
  }

  return out;
}

function expressionAttribute(name: string, expression: string): MdxJsxAttribute {
  return {
    type: 'mdxJsxAttribute',
    name,
    value: {
      type: 'mdxJsxAttributeValueExpression',
      value: expression,
      // `data.estree` is intentionally omitted: the serialiser then prints
      // `value` verbatim, which is exactly the source text we produced.
    },
  };
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== 'object') return false;

  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => deepEqual(item, b[index]));
  }

  const aEntries = Object.entries(a as Record<string, unknown>);
  const bRecord = b as Record<string, unknown>;
  if (aEntries.length !== Object.keys(bRecord).length) return false;
  return aEntries.every(([key, value]) => deepEqual(value, bRecord[key]));
}
