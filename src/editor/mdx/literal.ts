/**
 * A dependency-free, eval-free parser/printer for the JavaScript *literal*
 * expressions that show up in Fumadocs MDX attributes, e.g.
 *
 *   <Tabs items={['npm', 'pnpm']} />
 *   <TypeTable type={{ name: { type: 'string', required: true } }} />
 *
 * It deliberately understands only literals (strings, numbers, booleans,
 * null, arrays, objects). Anything else -- JSX, identifiers, function calls,
 * template interpolation -- makes `parseLiteral` return `undefined`, and the
 * caller keeps the original source text verbatim instead. That keeps unknown
 * expressions lossless rather than mangling them.
 */

class LiteralParser {
  private pos = 0;

  constructor(private readonly src: string) {}

  parse(): unknown {
    this.ws();
    const value = this.value();
    this.ws();
    if (this.pos !== this.src.length) throw new SyntaxError('trailing input');
    return value;
  }

  private ws(): void {
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos];
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
        this.pos++;
        continue;
      }
      // line + block comments are legal inside JSX expressions
      if (ch === '/' && this.src[this.pos + 1] === '/') {
        const end = this.src.indexOf('\n', this.pos);
        this.pos = end === -1 ? this.src.length : end + 1;
        continue;
      }
      if (ch === '/' && this.src[this.pos + 1] === '*') {
        const end = this.src.indexOf('*/', this.pos);
        if (end === -1) throw new SyntaxError('unterminated comment');
        this.pos = end + 2;
        continue;
      }
      break;
    }
  }

  private value(): unknown {
    const ch = this.src[this.pos];
    if (ch === undefined) throw new SyntaxError('unexpected end of input');
    if (ch === '[') return this.array();
    if (ch === '{') return this.object();
    if (ch === '"' || ch === "'" || ch === '`') return this.string(ch);
    if (this.word('true')) return true;
    if (this.word('false')) return false;
    if (this.word('null')) return null;
    if (this.word('undefined')) return undefined;
    return this.number();
  }

  private word(expected: string): boolean {
    if (!this.src.startsWith(expected, this.pos)) return false;
    // must not be the prefix of a longer identifier (`nullish`, `trueish`, ...)
    const after = this.src[this.pos + expected.length];
    if (after !== undefined && /[\w$]/.test(after)) return false;
    this.pos += expected.length;
    return true;
  }

  private array(): unknown[] {
    this.pos++; // consume [
    const out: unknown[] = [];
    this.ws();
    while (this.src[this.pos] !== ']') {
      if (this.pos >= this.src.length) throw new SyntaxError('unterminated array');
      out.push(this.value());
      this.ws();
      if (this.src[this.pos] === ',') {
        this.pos++;
        this.ws();
      } else break;
    }
    if (this.src[this.pos] !== ']') throw new SyntaxError('expected ]');
    this.pos++;
    return out;
  }

  private object(): Record<string, unknown> {
    this.pos++; // consume {
    const out: Record<string, unknown> = {};
    this.ws();
    while (this.src[this.pos] !== '}') {
      if (this.pos >= this.src.length) throw new SyntaxError('unterminated object');
      const key = this.key();
      this.ws();
      if (this.src[this.pos] !== ':') throw new SyntaxError('expected :');
      this.pos++;
      this.ws();
      out[key] = this.value();
      this.ws();
      if (this.src[this.pos] === ',') {
        this.pos++;
        this.ws();
      } else break;
    }
    if (this.src[this.pos] !== '}') throw new SyntaxError('expected }');
    this.pos++;
    return out;
  }

  private key(): string {
    const ch = this.src[this.pos];
    if (ch === '"' || ch === "'" || ch === '`') return this.string(ch);
    const match = /^[A-Za-z_$][\w$]*/.exec(this.src.slice(this.pos));
    if (!match) throw new SyntaxError('expected object key');
    this.pos += match[0].length;
    return match[0];
  }

  private string(quoteChar: string): string {
    this.pos++; // opening quote
    let out = '';
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos];
      if (ch === '\\') {
        const next = this.src[this.pos + 1];
        this.pos += 2;
        switch (next) {
          case 'n':
            out += '\n';
            break;
          case 't':
            out += '\t';
            break;
          case 'r':
            out += '\r';
            break;
          case 'b':
            out += '\b';
            break;
          case 'f':
            out += '\f';
            break;
          case 'u': {
            const hex = this.src.slice(this.pos, this.pos + 4);
            if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new SyntaxError('bad unicode escape');
            out += String.fromCharCode(parseInt(hex, 16));
            this.pos += 4;
            break;
          }
          default:
            if (next === undefined) throw new SyntaxError('unterminated escape');
            out += next;
        }
        continue;
      }
      if (ch === quoteChar) {
        this.pos++;
        return out;
      }
      // a template literal with interpolation is not a plain literal
      if (quoteChar === '`' && ch === '$' && this.src[this.pos + 1] === '{') {
        throw new SyntaxError('template interpolation');
      }
      out += ch;
      this.pos++;
    }
    throw new SyntaxError('unterminated string');
  }

  private number(): number {
    const match = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(this.src.slice(this.pos));
    if (!match) throw new SyntaxError(`unexpected token at ${this.pos}`);
    this.pos += match[0].length;
    return Number(match[0]);
  }
}

/**
 * Parse a JS literal expression. Returns `undefined` when `source` is not a
 * pure literal, so callers can fall back to keeping the raw text.
 */
export function parseLiteral(source: string): unknown {
  try {
    return new LiteralParser(source).parse();
  } catch {
    return undefined;
  }
}

/** True when `source` is a literal we can safely parse *and* reprint. */
export function isLiteral(source: string): boolean {
  try {
    new LiteralParser(source).parse();
    return true;
  } catch {
    return false;
  }
}

const IDENT = /^[A-Za-z_$][\w$]*$/;

function quote(value: string): string {
  // prefer single quotes, the prevailing style in MDX attributes
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r');

  if (!escaped.includes("'")) return `'${escaped}'`;
  return `"${escaped.replace(/"/g, '\\"')}"`;
}

/** Print a value back as a JS literal expression. */
export function printLiteral(value: unknown, indent = 0): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return quote(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);

  const pad = '  '.repeat(indent + 1);
  const closePad = '  '.repeat(indent);

  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const parts = value.map((item) => printLiteral(item, indent + 1));
    const inline = `[${parts.join(', ')}]`;
    if (inline.length <= 72 && !inline.includes('\n')) return inline;
    return `[\n${parts.map((p) => pad + p).join(',\n')},\n${closePad}]`;
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(
      ([, v]) => v !== undefined,
    );
    if (entries.length === 0) return '{}';
    const parts = entries.map(
      ([key, v]) => `${IDENT.test(key) ? key : quote(key)}: ${printLiteral(v, indent + 1)}`,
    );
    const inline = `{ ${parts.join(', ')} }`;
    if (inline.length <= 72 && !inline.includes('\n')) return inline;
    return `{\n${parts.map((p) => pad + p).join(',\n')},\n${closePad}}`;
  }

  return 'undefined';
}
