import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The translation keys the installed Fumadocs actually asks for.
 *
 * Fumadocs translates through `@fuma-translate/react`, whose key is the
 * English text plus the context note of the call site -- `Search(search
 * dialog)`, not `Search`. Nothing enforces that: an unmatched key falls back
 * to English, so a renamed note would quietly un-translate the interface. This
 * reads the keys back out of the package so a test can catch that.
 *
 * It parses the shipped JavaScript rather than importing it, because the
 * modules are client components full of JSX runtime calls. A key is attributed
 * to the nearest preceding `useTranslations(...)` declaration, since one file
 * declares several with different notes.
 */
export function requestedTranslationKeys(
  root = 'node_modules/fumadocs-ui/dist',
): Map<string, string[]> {
  const keys = new Map<string, string[]>();

  for (const file of jsFiles(root)) {
    const source = readFileSync(file, 'utf8');
    const where = file.split('\\').join('/').replace(`${root}/`, '');

    for (const { name, note, at, until } of translators(source)) {
      const span = source.slice(at, until);
      const call = new RegExp(
        `\\b${name.split('$').join(String.raw`\$`)}(?:\\.jsx)?\\(\\s*${STRING}${OPTIONS}\\)`,
        'g',
      );

      for (const match of span.matchAll(call)) {
        const text = JSON.parse(`"${match[1]}"`) as string;
        const callNote = /note:\s*"([^"]*)"/.exec(match[2] ?? '')?.[1];
        add(keys, text + notes(note, callNote), where);
      }
    }

    // <T text="..." note="..." /> compiles to an object literal, not a call.
    for (const match of source.matchAll(
      new RegExp(`text:\\s*${STRING}\\s*,\\s*note:\\s*"([^"]*)"`, 'g'),
    )) {
      add(keys, (JSON.parse(`"${match[1]}"`) as string) + notes(match[2]), where);
    }
  }

  return keys;
}

const STRING = String.raw`"((?:[^"\\]|\\.)*)"`;
const OPTIONS = String.raw`(?:,\s*\{([\s\S]{0,400}?)\}\s*)?`;
const DECLARATION =
  /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:useTranslations|fromTranslations)\(\s*(?:[^,()]*,\s*)?(?:\{\s*note:\s*"([^"]*)"\s*\})?\s*\)/g;

/** `encodeKey` in @fuma-translate/react: the hook's note first, then the call's. */
function notes(...values: (string | undefined)[]): string {
  return values
    .filter(Boolean)
    .map((note) => `(${note})`)
    .join('');
}

function translators(source: string) {
  const found = [...source.matchAll(DECLARATION)].map((match) => ({
    name: match[1],
    note: match[2] ?? '',
    at: match.index,
  }));

  return found.map((declaration, index) => ({
    ...declaration,
    until: found[index + 1]?.at ?? source.length,
  }));
}

function add(keys: Map<string, string[]>, key: string, where: string) {
  const files = keys.get(key);
  if (!files) keys.set(key, [where]);
  else if (!files.includes(where)) files.push(where);
}

function jsFiles(directory: string): string[] {
  const out: string[] = [];

  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);

    // the bundled dependencies carry their own `t(...)`-shaped calls
    if (statSync(path).isDirectory()) {
      if (entry !== 'node_modules') out.push(...jsFiles(path));
    } else if (path.endsWith('.js')) out.push(path);
  }

  return out;
}
