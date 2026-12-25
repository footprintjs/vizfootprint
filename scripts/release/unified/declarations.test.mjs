import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { unreachedDeclarations } from './declarations.mjs';

const folder = mkdtempSync(join(tmpdir(), 'viz-declarations-'));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** Write a made-up package and ask which of its declarations stay out. */
function unreached(files, entries = { exports: './index.js' }) {
  const manifest = { name: 'made-up', type: 'module', ...entries };
  const all = { 'package.json': JSON.stringify(manifest), ...files };
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
  return unreachedDeclarations(folder, manifest, Object.keys(all));
}

const lonely = { 'lonely.d.ts': "export * from './pair.js';", 'pair.d.ts': 'export {};' };

describe('a declaration stays when an entry names it', () => {
  it.each([
    ['a value import', "import { a } from './in/a.js'; export declare const x: typeof a;"],
    ['a type import', "import type { A } from './in/a.js'; export declare const x: A;"],
    ['a re-export', "export * from './in/a.js';"],
    ['an import() type', "export declare const x: import('./in/a.js').A;"],
    ['a typeof import()', "export declare const x: typeof import('./in/a.js');"],
    ['a plain import', "import './in/a.js'; export {};"],
    ['a reference comment', '/// <reference path="./in/a.d.ts" />\nexport {};'],
  ])('through %s', (_, index) => {
    const a = "import type { B } from '../b.js'; export interface A { b: B } export declare const a: A;";
    expect(unreached({ 'index.d.ts': index, 'in/a.d.ts': a, 'b.d.ts': 'export interface B {}', ...lonely }))
      .toEqual(['lonely.d.ts', 'pair.d.ts']);
  });

  it('through a plain import that only adds to another module', () => {
    const files = {
      'index.d.ts': "import './adds.js'; export * from './a.js';",
      'adds.d.ts': "import './a.js'; declare module './a.js' { interface A { more: true } }",
      'a.d.ts': 'export interface A { a: true }',
    };
    expect(unreached({ ...files, ...lonely })).toEqual(['lonely.d.ts', 'pair.d.ts']);
  });

  it("through the package's own name and a # name", () => {
    const files = { 'index.d.ts': "export * from 'made-up/a'; export * from '#b';", 'a.d.ts': 'export {};', 'b.d.ts': 'export {};' };
    expect(unreached({ ...files, ...lonely }, { exports: { '.': './index.js', './a': './a.js' }, imports: { '#b': './b.js' } }))
      .toEqual(['lonely.d.ts', 'pair.d.ts']);
  });

  it('through a require in a CommonJS declaration', () => {
    const files = {
      'index.d.cts': "import a = require('./a.cjs'); import c = require('made-up/c'); export = a;",
      'a.d.cts': 'declare const a: 1; export = a;', 'b.d.cts': 'export {};', 'c.d.cts': 'export {};',
    };
    expect(unreached(files, { exports: { '.': { require: './index.cjs' }, './c': { require: './c.cjs' } } })).toEqual(['b.d.cts']);
  });
});

it('starts at every file the manifest names, under any condition', () => {
  const manifest = {
    types: './old.d.ts',
    main: './main.cjs',
    exports: {
      './both': { import: { types: './esm.d.mts', default: './esm.mjs' }, require: { types: './cjs.d.cts', default: './cjs.cjs' } },
      './beside': './beside.js',
      './closed/*': null,
    },
    imports: { '#own': { types: './own.d.ts', default: 'elsewhere' } },
  };
  const names = ['old.d.ts', 'main.d.cts', 'esm.d.mts', 'cjs.d.cts', 'beside.d.ts', 'own.d.ts', 'lonely.d.ts', 'lonely.d.mts', 'lonely.d.cts'];
  expect(unreached(Object.fromEntries(names.map(name => [name, 'export {};'])), manifest))
    .toEqual(['lonely.d.ts', 'lonely.d.mts', 'lonely.d.cts']);
});

it('starts at every file an entry with a star can stand for', () => {
  const names = ['charts/bar.d.ts', 'charts/map/world.d.ts', 'charts/notes.d.cts', 'charts-old.d.ts', 'inner.d.ts'];
  const files = Object.fromEntries(names.map(name => [name, 'export {};']));
  expect(unreached(files, { exports: { './charts/*': './charts/*.js' } })).toEqual(['charts/notes.d.cts', 'charts-old.d.ts', 'inner.d.ts']);
  expect(unreached({ 'charts/bar/in/bar.d.ts': 'export {};', 'inner.d.ts': 'export {};' }, { exports: { './*': './charts/*/in/*.js' } }))
    .toEqual(['inner.d.ts']);
});

describe('it stops where a name leads to no declaration', () => {
  const index = "export * from './in/a.js';";
  it.each([
    ['an entry', 'gone.d.ts', { 'index.d.ts': 'export {};' }, { exports: { '.': './index.js', './gone': { types: './gone.d.ts' } } }],
    ['an entry with a star', 'charts/*.d.ts', { 'index.d.ts': 'export {};' }, { exports: { '.': './index.js', './*': './charts/*.d.ts' } }],
    ['a file that is not there', 'in/a.d.ts: ../gone.js', { 'index.d.ts': index, 'in/a.d.ts': "export * from '../gone.js';" }],
    ['a file with JavaScript only', 'index.d.ts: ./in/a.js', { 'index.d.ts': index, 'in/a.js': '' }],
    ["the package's own name", 'index.d.ts: made-up/gone', { 'index.d.ts': "export * from 'made-up/gone';" }],
    ['a # name', 'index.d.ts: #gone', { 'index.d.ts': "export * from '#gone';" }],
  ])('%s', (_, name, files, manifest) => {
    expect(() => unreached(files, manifest)).toThrow(`names declarations it does not hold: ${name}`);
  });
});

it('speaks of declarations only', () => {
  const index = "import data from './data.json' with { type: 'json' }; import 'not-installed'; export declare const x: typeof data;";
  expect(unreached({ 'index.d.ts': index, 'data.json': '{}', 'index.js': '', 'lonely.js': '', 'lonely.css': '', 'lonely.md': '', 'lonely.d.css.ts': '' }))
    .toEqual([]);
});
