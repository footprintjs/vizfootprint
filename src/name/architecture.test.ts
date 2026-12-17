/**
 * architecture.test.ts — two laws of this folder, asserted by READING THE
 * SOURCE, the way `../source/fold/purity.test.ts` and
 * `../selection/index.test.ts` assert theirs.
 *
 * 1. `src/name/` IS A LEAF. Its shipping files import only each other: no other
 *    folder of `src/`, no package, no Node builtin, no platform crypto. That is
 *    what lets every door, browser ones included, carry it.
 *
 * 2. Content hashes belong here. The existing ordered-history checkpoint
 *    uses the platform digest. PNG chunks carry their required wire-format CRC.
 *    Each exception covers only its own file and operations.
 *    No shipping file, including the naming folder, may use the old check.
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
  ['the old check by name', /\bfnv1a(?:Bytes|Fold)?\b/i],
  ['a SHA-2, SHA-1 or MD5 constant', /0x6a09e667|0x428a2f98|0x67452301|0xefcdab89/i],
  ['a Murmur or CRC constant', /0xcc9e2d51|0x1b873593|0xedb88320|0x04c11db7/i],
  // `subtle.digest`, `subtle?.digest`, `subtle['digest']`, `subtle?.["digest"]`
  ['a platform digest', /\bsubtle\s*(?:\??\.\s*digest\b|(?:\?\.)?\s*\[\s*(['"`])digest\1\s*\])|\bcreateHash\s*\(|\bcreateHmac\s*\(/],
  ['an import of Node’s crypto', /['"](?:node:)?crypto['"]/],
];

/** The markers a text holds, by their words. */
const markersIn = (text: string): string[] => MARKERS.filter(([, pattern]) => pattern.test(text)).map(([words]) => words);

/** The code of a file without its comments, so a header may say what the file does not use. */
const code = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

// Remove only the PNG format's private CRC declaration, polynomial step and two
// wire-format uses. A second occurrence or a new use as a name stays visible.
const pngChunks = 'ui/src/export/png/chunks.ts';
function outsidePngChecksum(file: string, source: string): string {
  if (file !== pngChunks) return source;
  source = source.replace(/\r\n/g, '\n');
  for (const line of [
    'function crc32(bytes: Uint8Array) {',
    '  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;',
    '  words.setUint32(chunk.length - 4, crc32(chunk.subarray(4, -4)));',
    '    const crc = crc32(bytes.subarray(start + 4, end - 4));',
  ]) {
    const exact = '\n' + line + '\n';
    expect(source, file).toContain(exact);
    source = source.replace(exact, '\n');
  }
  expect(source, 'PNG CRC is private to frame writing and reading').not.toMatch(/\bcrc32\b/);
  return source;
}

describe('src/name is a leaf', () => {
  const files = sources('src').filter(({ file }) => file.startsWith('src/name/'));

  it('there is something to check', () => {
    expect(files.map(({ file }) => file).sort()).toEqual(
      ['binary.ts', 'canonical.ts', 'canonicalMessages.ts', 'canonicalWriter.ts', 'contentName.ts', 'index.ts', 'isolate.ts', 'kinds.ts', 'quote.ts', 'sha256.ts', 'utf8.ts', 'visible.ts'].map((name) => `src/name/${name}`),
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

  it('only the naming primitive and the existing checkpoint use a digest', () => {
    const found = all.flatMap(({ file, text }) => {
      const source = code(text);
      if (file === 'src/session/orderedHistory/journal.ts') {
        const checkpointDigest = "crypto.subtle.digest('SHA-256', new TextEncoder().encode(body))";
        expect(source).toContain(checkpointDigest);
        // Remove just the existing call. Another digest in this file still fails.
        expect(markersIn(source.replace(checkpointDigest, '')), file).toEqual([]);
        return [];
      }
      const markers = markersIn(outsidePngChecksum(file, source));
      return markers.length ? [[file, markers]] : [];
    });
    expect(found).toEqual([['src/name/sha256.ts', ['a SHA-2, SHA-1 or MD5 constant']]]);
  });

  it('keeps a new naming hash visible inside the PNG parser and everywhere else', () => {
    const source = code(all.find(entry => entry.file === pngChunks)!.text);
    expect(markersIn(outsidePngChecksum(pngChunks, source + '\nconst extra = 0xedb88320;')))
      .toEqual(['a Murmur or CRC constant']);
    expect(markersIn(outsidePngChecksum('src/other.ts', source))).toEqual(['a Murmur or CRC constant']);
    expect(markersIn(outsidePngChecksum(pngChunks, source + "\ncrypto.subtle.digest('SHA-256', bytes);")))
      .toEqual(['a platform digest']);
    expect(() => outsidePngChecksum(pngChunks, source + '\nconst name = crc32(bytes);')).toThrow();
  });

  it('a comment block or line is not code; a comment after code on its line is still read (strict on purpose)', () => {
    expect(code('/** node:crypto */\nconst a = 1; // crypto\n// subtle\nconst b = 2;')).toBe('\nconst a = 1; // crypto\n\nconst b = 2;');
  });

  it('the markers find what they are for', () => {
    expect(markersIn('let h = 0x811c9dc5;')).toEqual(['an FNV constant (the old check)']);
    expect(markersIn('Math.imul(h, 16777619)')).toEqual(['an FNV constant (the old check)']);
    expect(markersIn("import { fnv1aFold } from './hash.js';")).toEqual(['the old check by name']);
    expect(markersIn('export type Fnv1aFold = unknown')).toEqual(['the old check by name']);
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
