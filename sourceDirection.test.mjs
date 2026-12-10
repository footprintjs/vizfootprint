/**
 * NO HIDDEN DIRECTION CHARACTER IN SHIPPING SOURCE ("Trojan Source",
 * CVE-2021-42574). A direction override, embedding, isolate or mark written
 * LITERALLY in code makes an editor or a review page show the code in another
 * order than the compiler reads it, and a byte-order mark inside a file is just
 * as invisible. Shipping code spells such a character as an escape (a backslash, `u`, and its number)
 * or builds it from its number, and a comment names it in words.
 *
 * WHAT IT READS: every `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs` and
 * `.cjs` file under `src/`, `ui/src/` and `bridges/` that is not a test, a
 * fixture or a test helper, and not under `node_modules` or `dist`. Tests may
 * hold the characters: they are the cases.
 *
 * WHAT IT REFUSES: U+202A to U+202E (the embeddings and overrides), U+2066 to
 * U+2069 (the isolates), U+200E and U+200F (the left-to-right and right-to-left
 * marks), U+061C (the Arabic letter mark) and U+FEFF (the byte-order mark).
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const TREES = ['src', 'ui/src', 'bridges'];
const CODE = /\.(?:[cm]?ts|tsx|[cm]?js|jsx)$/;
const NOT_SHIPPING = /\.(?:test|fixture|helpers)\.[a-z]+$/;
const ranges = [[0x202a, 0x202e], [0x2066, 0x2069], [0x200e, 0x200f], [0x061c, 0x061c], [0xfeff, 0xfeff]];
const REFUSED = new RegExp(`[${ranges.map(([lo, hi]) => `\\u{${lo.toString(16)}}-\\u{${hi.toString(16)}}`).join('')}]`, 'u');

const codePoint = (c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;

/** Each literal refused character in `text`: its line and its code point. */
export function hiddenDirection(text) {
  const found = [];
  text.split('\n').forEach((line, at) => {
    for (const c of line) if (REFUSED.test(c)) found.push(`line ${String(at + 1)}: ${codePoint(c)}`);
  });
  return found;
}

const shipping = TREES.flatMap((tree) =>
  readdirSync(path.join(root, tree), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && CODE.test(entry.name) && !NOT_SHIPPING.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .filter((file) => !/[\\/](?:node_modules|dist)[\\/]/.test(file))
    .map((file) => path.relative(root, file).split(path.sep).join('/')),
);

describe('no hidden direction character in shipping source', () => {
  it('reads the three trees', () => {
    for (const file of ['src/name/isolate.ts', 'ui/src/primitives/scales.ts', 'bridges/vega-lite/src/titles.ts']) expect(shipping).toContain(file);
    expect(shipping.some((file) => NOT_SHIPPING.test(file))).toBe(false);
  });

  it.each(ranges.flatMap(([lo, hi]) => [lo, hi]).map((n) => [codePoint(String.fromCodePoint(n)), n]))('finds a literal %s', (_name, n) => {
    expect(hiddenDirection(`const a = 1;\nconst b = '${String.fromCodePoint(n)}';`)).toEqual([`line 2: ${codePoint(String.fromCodePoint(n))}`]);
  });

  it('passes an escape, a name in words and a right-to-left letter', () => {
    expect(hiddenDirection("const FSI = '\\u2068'; // FIRST STRONG ISOLATE, U+2068\nconst word = 'الوزن';")).toEqual([]);
  });

  it.each(shipping.map((file) => [file]))('%s holds none', (file) => {
    expect(hiddenDirection(readFileSync(path.join(root, file), 'utf8'))).toEqual([]);
  });
});
