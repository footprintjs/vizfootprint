import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { pins } from './matrix.mjs';

it('keeps the floor and current comparisons on the same React and measurement toolchain', () => {
  const matched = pins('matched');
  expect(matched).toMatchObject({
    footprintjs: '14.0.0', foottrace: '2.2.0',
    '@visx/shape': '3.12.0', '@visx/scale': '3.12.0', highcharts: '12.6.2',
  });
  expect(pins('current')).toEqual({
    ...matched, footprintjs: '15.0.0', foottrace: '3.3.1',
    '@visx/shape': '4.0.0', '@visx/scale': '4.0.0', highcharts: '13.1.1',
  });
  for (const version of Object.values(matched)) expect(version).toMatch(/^\d+\.\d+\.\d+$/);
});

it('refuses unknown matrix names before installing a fixture', () => {
  for (const name of ['latest', 'constructor', '']) expect(() => pins(name)).toThrow('--matrix');
});

it('documents the installed renderer and engine versions for both commands', () => {
  const readme = readFileSync(new URL('./README.md', import.meta.url), 'utf8');
  for (const name of ['matched', 'current']) {
    const row = readme.split('\n').find(line => line.startsWith('| `' + name + '`'));
    const versions = pins(name);
    expect(row?.split('|').slice(2, 6).map(cell => cell.trim())).toEqual([
      versions['@visx/shape'], versions.highcharts, versions.footprintjs, versions.foottrace,
    ]);
  }
});
