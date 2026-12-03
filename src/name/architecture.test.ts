/**
 * architecture.test.ts — two laws of this folder, asserted by READING THE
 * SOURCE, the way `../source/fold/purity.test.ts` and
 * `../selection/index.test.ts` assert theirs.
 *
 * 1. `src/name/` IS A LEAF. Its shipping files import only each other: no other
 *    folder of `src/`, no package, no Node builtin, no platform crypto. That is
 *    what lets every door, browser ones included, carry it.
 *
 * 2. A HASH LIVES ONLY HERE. Once the callers have moved, no shipping file of
 *    the library outside this folder holds a hash function, calls a platform
 *    digest or names the old check. Today some still do, and they are listed
 *    by name in {@link STILL_HOLDING}: each later pull request of 4.0.0 moves
 *    one caller and deletes its line. A file NOT on the list that gains a hash
 *    fails here, and so does a line left behind once its file no longer holds
 *    one.
 *
 * WHAT IT READS: every `.ts`, `.tsx`, `.mts`, `.js` and `.mjs` file under the
 * three shipping trees (`src/`, `ui/src/`, `bridges/vega-lite/src/`) that is
 * not a test, a fixture or a test helper. It finds a platform digest reached
 * by a dot, an optional chain or a quoted bracket (`subtle.digest`,
 * `subtle?.digest`, `subtle['digest']`). WHAT IT CANNOT SEE: a hash written
 * with constants {@link MARKERS} does not know (djb2's 5381 is too common a
 * number to search for), or one reached through a name built at run time
 * (`subtle['dig' + 'est']`, a variable holding `subtle`).
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const TREES = ['src', 'ui/src', 'bridges/vega-lite/src'] as const;
const SHIPPING = /\.(?:[cm]?ts|tsx|[cm]?js)$/;
const NOT_SHIPPING = /\.(?:test|fixture|helpers)\.[a-z]+$/;

/** Every shipping source file under a tree: its path from the repository root, and its text. */
const sources = (tree: string): ReadonlyArray<{ readonly file: string; readonly text: string }> =>
  readdirSync(path.join(root, tree), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && SHIPPING.test(entry.name) && !NOT_SHIPPING.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .filter((file) => !/[\\/](?:node_modules|dist)[\\/]/.test(file))
    .map((file) => ({ file: path.relative(root, file).split(path.sep).join('/'), text: readFileSync(file, 'utf8') }));

/** What a hash looks like in source, each with the words a failure prints. */
const MARKERS: ReadonlyArray<readonly [string, RegExp]> = [
  ['an FNV constant (the old check)', /0x811c9dc5|0x0?1000193\b|\b2166136261\b|\b16777619\b/i],
  ['the old check by name', /\bfnv1a(?:Bytes|Fold)?\b/],
  ['a SHA-2, SHA-1 or MD5 constant', /0x6a09e667|0x428a2f98|0x67452301|0xefcdab89/i],
  ['a Murmur or CRC constant', /0xcc9e2d51|0x1b873593|0xedb88320|0x04c11db7/i],
  // `subtle.digest`, `subtle?.digest`, `subtle['digest']`, `subtle?.["digest"]`
  ['a platform digest', /\bsubtle\s*(?:\??\.\s*digest\b|(?:\?\.)?\s*\[\s*(['"`])digest\1\s*\])|\bcreateHash\s*\(|\bcreateHmac\s*\(/],
  ['an import of Node’s crypto', /['"](?:node:)?crypto['"]/],
];

/** The markers a text holds, by their words. */
const markersIn = (text: string): string[] => MARKERS.filter(([, pattern]) => pattern.test(text)).map(([words]) => words);

/**
 * The files outside `src/name/` that still hold a hash today, and the pull
 * request of 4.0.0 that moves each (the order of the design note). Delete a
 * line when its file stops holding one; never add one.
 */
const STILL_HOLDING = new Map([
  ['src/agent/answerName.ts', 'the answer name, `a-<len>-<8 hex>` (pull request 2)'],
  ['src/def/revision.ts', 'the definition revision, `r-<8 hex>` (pull request 3)'],
  ['src/source/http.ts', 'the data version `hash:` and the counting fold (pull request 4)'],
  ['src/source/resource.ts', 'the resource version `hash:` (pull request 4)'],
  ['src/def/growing.ts', 'a growing row’s digest (pull request 5)'],
  ['src/source/inline.ts', 'the inline table and inline resource versions (pull request 6)'],
  ['src/session/offers.ts', 'the copy of the old check behind the `asOf` stamp, which will carry the cursor instead (pull request 7)'],
  ['src/source/index.ts', 'the old check, re-exported on `vizfootprint/source` (pull request 7)'],
  ['src/source/hash.ts', 'the old check itself, deleted last (pull request 7)'],
  ['src/session/orderedHistory/journal.ts', 'the checkpoint digest, SHA-256 through WebCrypto (pull request 8, optional)'],
]);

/** The code of a file without its comments, so a header may say what the file does not use. */
const code = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('src/name is a leaf', () => {
  const files = sources('src').filter(({ file }) => file.startsWith('src/name/'));

  it('there is something to check', () => {
    expect(files.map(({ file }) => file).sort()).toEqual(
      ['binary.ts', 'canonical.ts', 'contentName.ts', 'index.ts', 'kinds.ts', 'quote.ts', 'sha256.ts', 'utf8.ts'].map((name) => `src/name/${name}`),
    );
  });

  for (const { file, text } of files) {
    it(`${file} imports only files of its own folder`, () => {
      const specifiers = [...text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)].map((match) => match[1]!);
      for (const specifier of specifiers) {
        expect(specifier.startsWith('./') && !specifier.includes('..'), `${file} imports ${specifier}`).toBe(true);
      }
      expect(text.includes('require('), `${file} calls require`).toBe(false);
    });

    it(`${file} reaches no Node builtin and no platform crypto (in its code; its comments may name them)`, () => {
      for (const name of ['node:', 'crypto', 'subtle', 'globalThis', 'process.']) expect(code(text).includes(name), `${file} mentions ${name}`).toBe(false);
    });
  }
});

describe('a hash lives only in src/name', () => {
  const all = TREES.flatMap(sources);

  it('the home holds the one hash', () => {
    const home = all.find(({ file }) => file === 'src/name/sha256.ts')!;
    expect(markersIn(home.text)).toEqual(['a SHA-2, SHA-1 or MD5 constant']);
  });

  it('no file outside it holds one, except those still listed, by name', () => {
    const found = all
      .filter(({ file }) => !file.startsWith('src/name/'))
      .filter(({ file, text }) => markersIn(text).length > 0 && !STILL_HOLDING.has(file))
      .map(({ file, text }) => `${file}: ${markersIn(text).join(', ')}`);
    expect(found, `a hash belongs in src/name (contentName, sha256); these files hold one of their own:\n${found.join('\n')}`).toEqual([]);
  });

  it('every listed file still holds one: a file that no longer does has its line deleted', () => {
    const byFile = new Map(all.map(({ file, text }) => [file, text]));
    const stale = [...STILL_HOLDING.keys()].filter((file) => markersIn(byFile.get(file) ?? '').length === 0);
    expect(stale, `delete these lines from STILL_HOLDING: ${stale.join(', ')}`).toEqual([]);
  });

  it('a comment block or line is not code; a comment after code on its line is still read (strict on purpose)', () => {
    expect(code('/** node:crypto */\nconst a = 1; // crypto\n// subtle\nconst b = 2;')).toBe('\nconst a = 1; // crypto\n\nconst b = 2;');
  });

  it('the markers find what they are for', () => {
    expect(markersIn('let h = 0x811c9dc5;')).toEqual(['an FNV constant (the old check)']);
    expect(markersIn('Math.imul(h, 16777619)')).toEqual(['an FNV constant (the old check)']);
    expect(markersIn("import { fnv1aFold } from './hash.js';")).toEqual(['the old check by name']);
    expect(markersIn('const H = [0x6A09E667];')).toEqual(['a SHA-2, SHA-1 or MD5 constant']);
    expect(markersIn('crc ^= 0xEDB88320;')).toEqual(['a Murmur or CRC constant']);
    expect(markersIn("await crypto.subtle.digest('SHA-256', bytes)")).toEqual(['a platform digest']);
    for (const reach of ['crypto.subtle?.digest(alg, b)', "crypto.subtle['digest'](alg, b)", 'crypto.subtle?.["digest"](alg, b)', 'subtle[ `digest` ](alg, b)', 'subtle . digest(alg, b)']) {
      expect(markersIn(reach), reach).toEqual(['a platform digest']);
    }
    // what it cannot see, said here so nobody reads more into it: a name built at run time
    expect(markersIn("crypto.subtle['dig' + 'est'](alg, b)")).toEqual([]);
    expect(markersIn("import { randomUUID } from 'node:crypto';")).toEqual(['an import of Node’s crypto']);
    expect(markersIn('const id = crypto.randomUUID();')).toEqual([]);
  });
});
