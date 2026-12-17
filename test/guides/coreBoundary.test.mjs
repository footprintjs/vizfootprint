import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../src/', import.meta.url));

function violations(file, text) {
  const outside = spec => {
    if (!spec.startsWith('.')) {
      return /^(?:react(?:-dom)?|vizfootprint(?:[-/](?:ui|studio|vega-lite)))(?:\/|$)/.test(spec);
    }
    return relative(root, resolve(dirname(file), spec)).startsWith('..' + sep);
  };
  // Include type-only edges, re-exports, require and literal dynamic imports.
  return ts.preProcessFile(text, true, true).importedFiles.map(ref => ref.fileName).filter(outside);
}

it('keeps every core module independent of UI adapters, even through a helper', () => {
  const errors = [];
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.[cm]?[tj]sx?$/.test(entry.name) || /\.(?:test|fixture|coverage\.helpers)\.[cm]?[jt]sx?$/.test(entry.name) || entry.name === 'fixture.mjs') continue;
    const path = join(entry.parentPath, entry.name);
    for (const spec of violations(path, readFileSync(path, 'utf8'))) errors.push({ file: relative(root, path), spec });
  }
  expect(errors).toEqual([]);
});

it('detects both source and package shortcuts into adapters', () => {
  const file = join(root, 'lib', 'example.ts');
  expect(violations(file, `
    import type { Node } from 'react';
    export * from '../../ui/src/helpers.js';
    const lazy = import('vizfootprint/ui/line');
    const root = require('react-dom/client');
    import '../../studio/src/index.js';
    import 'react/jsx-runtime';
    export * from 'vizfootprint-ui';
    import '../interaction/index.js';
    import 'vizfootprint/def';
    // import 'react';
  `)).toEqual(['react', '../../ui/src/helpers.js', 'vizfootprint/ui/line', 'react-dom/client',
    '../../studio/src/index.js', 'react/jsx-runtime', 'vizfootprint-ui']);
});
