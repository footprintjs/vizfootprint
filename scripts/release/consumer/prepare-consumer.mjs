import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { assertUnified } from './isolated.mjs';
import { archivesFor } from './archives.mjs';
import { readerDependencies, verifyReaderGraph } from './reader-cohort.mjs';
import { installGuide } from '../../guides/release-links.mjs';

const optional = ['vizfootprint/mosaic', 'vizfootprint/mcp'];
const json = path => JSON.parse(readFileSync(path, 'utf8'));

function dependencies(lock, packs, context) {
  const version = key => lock['node_modules/' + key].version;
  const deps = Object.fromEntries(packs.map(({ name, filename }) => [name, 'file:./' + filename]));
  const locked = ['esbuild', '@types/node', '@types/react', '@types/react-dom', 'typescript', 'react', 'react-dom', 'vega', 'vega-lite'];
  // Desk, Make and Story all use this peer, even in a host without an agent.
  deps.storydeck = 'npm:footprint-storydeck@' + version('storydeck');
  if (context.full) {
    locked.push('@modelcontextprotocol/sdk', '@uwdata/mosaic-core', '@uwdata/mosaic-sql', 'contextfootprint');
  }
  for (const key of locked) deps[key] = version(key);
  return { ...deps, ...readerDependencies(context) };
}

function inspect({ name, bytes, version }, { root, scratch, report, full }, entries) {
  const installed = join(scratch, 'node_modules', name);
  const active = json(join(installed, 'package.json'));
  assert.equal(active.name, name);
  assert.equal(active.version, version);
  assert.deepEqual(active.exports, json(join(root, 'package.json')).exports, name + ' stale exports');
  const files = new Set(readdirSync(installed, { recursive: true })
    .filter(path => statSync(join(installed, path)).isFile()).map(path => path.split(sep).join('/')));
  assert(readFileSync(join(installed, 'LICENSE')).equals(readFileSync(join(root, 'LICENSE'))), name + ' stale LICENSE');
  for (const path of ['README.md', 'CHANGELOG.md', 'ui/README.md', 'studio/README.md', 'bridges/vega-lite/README.md']) {
    const expected = installGuide(path, readFileSync(join(root, path), 'utf8'), files, version);
    assert.equal(readFileSync(join(installed, path), 'utf8'), expected, name + ' stale ' + path);
  }
  const tests = [...files].filter(path => /(?:^|[./])(?:__tests__|tests?|fixtures?|coverage\.helpers)[./]|\.spec\./.test(path));
  report.packs.push({
    name, version, private: active.private === true, sha256: createHash('sha256').update(bytes).digest('hex'),
    fileCount: files.size, skillFiles: [...files].filter(path => path.startsWith('skills/')).length,
    bytes: bytes.length, testFiles: tests.length, residuals: tests.slice(0, 4), exports: Object.keys(active.exports).length,
  });
  for (const [subpath, definition] of Object.entries(active.exports)) {
    const spec = name + (subpath === '.' ? '' : subpath.slice(1));
    const targets = typeof definition === 'string' ? [definition] : Object.values(definition);
    for (const target of targets) assert(files.has(target.slice(2)), spec + ' → ' + target);
    if (/\.(?:css|json)$|\/umd$/.test(spec)) entries.assets.push(spec);
    else if (!full && optional.includes(spec)) entries.excluded.push(spec);
    else entries.modules.push(spec);
  }
}

export function install(context) {
  const { scratch, online, run, write, report } = context;
  const { packs, lock } = archivesFor(context);
  const deps = dependencies(lock, packs, context);
  write('package.json', { name: 'viz-consumer-check', version: '1.0.0', private: true, type: 'module', dependencies: deps });
  const options = ['--ignore-scripts', '--strict-peer-deps', '--no-audit', '--no-fund', '--fetch-retries=1',
    '--registry=https://registry.npmjs.org', online ? '--prefer-offline' : '--offline'];
  run('npm', ['install', '--package-lock-only', ...options]);
  const lockfile = json(join(scratch, 'package-lock.json'));
  verifyReaderGraph(lockfile, context);
  assertUnified(lockfile);
  run('npm', ['ci', ...options]);
  const installed = json(join(scratch, 'package-lock.json')).packages;
  const entries = { assets: [], modules: [], excluded: [] };
  for (const pack of packs) {
    assert.equal(installed['node_modules/' + pack.name].integrity, pack.integrity);
    inspect(pack, context, entries);
  }
  report.host = Object.fromEntries(Object.keys(deps).filter(key => !key.startsWith('vizfootprint'))
    .map(key => [key, installed['node_modules/' + key].version]));
  report.imports = entries.modules.length;
  report.resolutions = entries.assets.length;
  report.excluded = entries.excluded;
  return entries;
}
