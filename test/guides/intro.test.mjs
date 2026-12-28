import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import root from '../../vitest.config.ts';
import studio from '../../studio/vitest.config.ts';
import { here, pages, read, readme, section } from './fixture.mjs';

const intro = readme.split('## Quick start')[0];

it('links to main checks and release assets and distinguishes the coverage gate from a result', () => {
  const workflow = read('./.github/workflows/checks.yml');
  expect(intro).toContain('/actions/workflows/checks.yml/badge.svg?branch=main&amp;event=push');
  expect(intro).toContain('/vizfootprint/releases/latest');
  expect(intro).toContain('github/v/release/footprintjs/vizfootprint');
  expect(intro).toContain('coverage_gate-100%25');
  expect(intro).toContain('href="docs/guide/install.md#quality-checks"');
  expect(section('Quality checks')).toContain('100% statement');
  const threshold = { statements: 100, branches: 100, functions: 100, lines: 100 };
  for (const config of [root, studio]) expect(config.test.coverage.thresholds).toMatchObject(threshold);
  for (const cmd of ['test:coverage', 'test:studio']) expect(workflow).toContain('run: npm run ' + cmd);
  expect(workflow).toContain('node: [22, 24]');
  expect(JSON.parse(read('./package.json')).license).toBe('MIT');
});

it('keeps local assets and links in the introduction usable from a checkout', () => {
  const anchors = new Set([...readme.matchAll(/^#{1,6} (.+)$/gm)].map(([, name]) => '#' + name.toLowerCase().replaceAll(' ', '-')));
  for (const [, path] of intro.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (path.startsWith('#')) expect(anchors.has(path), path).toBe(true);
    else if (!path.startsWith('https://')) expect(existsSync(here(path.split('#')[0])), path).toBe(true);
  }
});

it('installs from npm and from the release file, and names the versions of the checkout lock', () => {
  const install = section('Install');
  // The peer report temporarily replaces the working lock to exercise older
  // hosts. The archive fallback also records the authored checkout versions.
  const lock = JSON.parse(process.env.SOURCE_HEAD
    ? execFileSync('git', ['show', 'HEAD:package-lock.json'], { cwd: here('./'), encoding: 'utf8' })
    : read('./package-lock.json'));
  for (const name of ['footprintjs', 'foottrace', 'react', 'react-dom']) {
    expect(install).toContain(name + '@' + lock.packages['node_modules/' + name].version);
  }
  const named = 'npm install vizfootprint@' + parseInt(JSON.parse(read('./package.json')).version, 10);
  expect(install).toContain('\n' + named + '\n');
  expect(install).toContain('\n' + named + ' footprintjs@');
  expect(install).toContain('npm install ./vizfootprint-[0-9]*.tgz footprintjs@');
  expect(install).not.toMatch(/vizfootprint-(?:ui|studio|vega-lite)/);
  expect(install).toContain('node node_modules/vizfootprint/skills/vizfootprint/examples/history.mjs');
  // Until the registry's default is this major, a command without it installs an empty package.
  for (const [path, text] of pages) expect(text, path).not.toMatch(/npm install vizfootprint(?!@)\b/);
});

it('points installed readers to the source examples at their release tag', () => {
  const { version } = JSON.parse(read('./package.json'));
  const examples = read('./examples/README.md');
  for (const name of ['host-walkthrough', 'composition', 'frame-foundations', 'renderer-bridge']) {
    const path = 'examples/' + name + '/README.md';
    expect(existsSync(here(path)), path).toBe(true);
    const url = new URL(`v${version}/${path}`, 'https://github.com/footprintjs/vizfootprint/blob/');
    expect(examples).toContain(`](${url.href})`);
  }
});

it('keeps the starter chart in both READMEs in sync with the installed example', () => {
  const first = markdown => markdown.match(/^```tsx\n([\s\S]*?)^```/m)?.[1];
  const chart = first(section('Quick start'));
  expect(chart).toContain('export function FirstChart()');
  expect(first(read('./ui/README.md'))).toBe(chart);
});

it('shows real lazy chart and report paths, separate from the first render', () => {
  const start = section('More ways to start');
  const { exports } = JSON.parse(read('./package.json'));
  for (const name of ['ui/bar', 'studio/report']) {
    expect(exports['./' + name]?.types).toBeDefined();
    expect(start).toContain(`import('vizfootprint/${name}')`);
  }
  expect(start).toContain('lazy(() => import(');
  expect(start).toContain('<Suspense fallback=');
});

it('keeps the release archive, contribution guide and private reporting path discoverable', () => {
  const { version } = JSON.parse(read('./package.json'));
  const repo = 'https://github.com/footprintjs/vizfootprint';
  const archive = section('Install from GitHub');
  expect(archive).toContain('shasum -a 256 -c SHA256SUMS &&\n  npm install ./');
  expect(archive).toContain(' &&\n  node node_modules/vizfootprint/skills/vizfootprint/examples/history.mjs');
  const community = section('Contributing and license');
  for (const guide of ['CONTRIBUTING.md', 'CODE_OF_CONDUCT.md']) {
    expect(community).toContain(new URL(`v${version}/${guide}`, repo + '/blob/').href);
    expect(existsSync(here(guide))).toBe(true);
  }
  expect(community).toContain('[MIT license](LICENSE)');
  expect(community).toContain(repo + '/security/policy');
  expect(read('SECURITY.md')).toContain(repo + '/security/advisories/new');
  expect(read('CONTRIBUTING.md')).toContain('npm test -- src/selection/builtinSelection.test.ts');
  expect(existsSync(here('src/selection/builtinSelection.test.ts'))).toBe(true);
});
