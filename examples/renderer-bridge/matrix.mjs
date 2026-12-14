import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const profiles = {
  matched: { engine: '14.0.0', reader: '2.2.0', visx: '3.12.0', highcharts: '12.6.2' },
  current: { engine: '15.0.0', reader: '3.3.1', visx: '4.0.0', highcharts: '13.1.1' },
};

export function pins(matrix) {
  if (!Object.hasOwn(profiles, matrix)) throw Error('Use --matrix=matched or --matrix=current.');
  const { engine, reader, visx, highcharts } = profiles[matrix];
  return {
    footprintjs: engine, foottrace: reader,
    react: '18.3.1', 'react-dom': '18.3.1', '@types/react': '18.3.32', '@types/react-dom': '18.3.7',
    highcharts, '@visx/shape': visx, '@visx/scale': visx,
    typescript: '5.9.3', esbuild: '0.28.1', 'playwright-core': '1.61.1',
  };
}

/** Keep local paths out of the shareable measurements. */
export function inputs(cwd, matrix, archives) {
  const expected = pins(matrix);
  const versions = {};
  for (const name of [...Object.keys(archives), ...Object.keys(expected)]) {
    const pkg = JSON.parse(readFileSync(join(cwd, 'node_modules', name, 'package.json'), 'utf8'));
    assert.equal(pkg.name, name);
    if (name in expected) assert.equal(pkg.version, expected[name], name);
    versions[name] = pkg.version;
  }
  const { packages } = JSON.parse(readFileSync(join(cwd, 'package-lock.json'), 'utf8'));
  const sha256 = {};
  for (const [name, path] of Object.entries(archives)) {
    const bytes = readFileSync(path);
    const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64');
    assert.equal(packages['node_modules/' + name].integrity, integrity, name + ' archive changed');
    sha256[name] = createHash('sha256').update(bytes).digest('hex');
  }
  return { matrix, versions, sha256 };
}
