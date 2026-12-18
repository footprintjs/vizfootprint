import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CHECKSUM_FILES, checksumText } from './checksums.mjs';
import { readRelease } from './lockstep.mjs';
import { verifyPackedFiles, writeSnapshot } from './snapshot.mjs';

const { packages } = readRelease(fileURLToPath(new URL('../..', import.meta.url)));

it('refuses archive growth, development sources and maps in any build workspace', () => {
  const manifest = { name: 'vizfootprint', exports: { '.': './dist/index.js' } };
  const verify = (size, extra = []) => verifyPackedFiles(manifest, {
    filename: 'vizfootprint.tgz', size,
    files: ['README.md', 'LICENSE', 'dist/index.js', 'dist/index.d.ts', 'ui/src/entries/README.md', ...extra].map(path => ({ path })),
  });
  expect(() => verify(2_999_999)).not.toThrow();
  for (const size of [undefined, 0, 3_000_000, 3_000_001]) expect(() => verify(size)).toThrow('3 MB');
  for (const path of ['src/a.ts', 'ui/src/a.tsx', 'studio/src/a.js', 'bridges/vega-lite/src/a.ts', 'dist/a.js.map', 'ui/types/a.d.ts.map']) {
    expect(() => verify(1, [path])).toThrow(path);
  }
});

describe('release package contents', () => {
  const { manifest } = packages.find(pkg => pkg.dir === 'bridges/vega-lite');
  const required = ['dist/index.js', 'dist/index.d.ts', 'package.json', 'LICENSE', 'README.md'];
  const check = files => verifyPackedFiles(manifest, { filename: 'bridge.tgz', files: files.map(path => ({ path })) });

  it('exports JavaScript and declarations even for consumers without a TypeScript loader', () => {
    expect(manifest.exports['.']).toEqual({
      types: './dist/index.d.ts', import: './dist/index.js', default: './dist/index.js',
    });
    expect(() => check(required)).not.toThrow();
  });
  it.each(required)('rejects a pack missing %s', missing => {
    expect(() => check(required.filter(file => file !== missing))).toThrow(missing);
  });
});

it('preserves the core receipt and binds the unified archive and both checksum lists', () => {
  const dir = mkdtempSync(join(tmpdir(), 'viz-pack-proof-'));
  try {
    const archives = packages.slice(0, 1).map(({ manifest: { name, version } }) => {
      const filename = `${name}-${version}.tgz`;
      return { filename, bytes: Buffer.from(name), report: { filename, version, name } };
    });
    for (const [algorithm, file] of Object.entries(CHECKSUM_FILES)) {
      writeFileSync(join(dir, file), checksumText(archives, algorithm));
    }
    const source = { head: 'tested', tree: 'reviewed', node: process.version, run: '123', attempt: '2' };
    const target = join(dir, 'snapshot');
    writeSnapshot(target, dir, archives, source);
    const read = file => readFileSync(join(target, file));
    const files = [...archives.map(a => a.filename), ...Object.values(CHECKSUM_FILES)];
    expect(readdirSync(target).sort()).toEqual([...files, 'source.json', 'npm-pack.json', 'npm-pack-all.json'].sort());
    expect(JSON.parse(read('npm-pack.json'))).toEqual([archives[0].report]);
    expect(JSON.parse(read('npm-pack-all.json'))).toEqual(archives.map(a => a.report));
    const assets = files.map(filename => ({
      filename, bytes: read(filename).length, sha256: createHash('sha256').update(read(filename)).digest('hex'),
    }));
    expect(JSON.parse(read('source.json'))).toEqual({ ...source, ...assets[0], assets });
    for (const { filename, bytes } of archives) expect(read(filename)).toEqual(bytes);
    writeFileSync(join(dir, 'SHA512SUMS'), 'wrong');
    expect(() => writeSnapshot(join(dir, 'bad'), dir, archives, source)).toThrow('SHA512SUMS');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
