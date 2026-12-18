/** This check uses public endpoints, a new npm cache and an empty consumer project. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import library from '../../package.json' with { type: 'json' };
import { releaseFiles, stableVersion, VERSION } from '../src/docs/packages.ts';

const registry = 'https://registry.npmjs.org/';

export async function verifyPublicInstall({ npm = process.env.npm_execpath, run = execFileSync, request = fetch, version = VERSION } = {}) {
  assert.ok(npm, 'Run via npm run verify:public');
  assert.equal(library.name, 'vizfootprint');
  assert.match(version, stableVersion, 'The website requires a stable release');
  const { download, archive } = releaseFiles(version);
  const cwd = mkdtempSync(join(tmpdir(), 'viz-site-install-'));
  const json = (file) => JSON.parse(readFileSync(join(cwd, file), 'utf8'));
  try {
    writeFileSync(join(cwd, 'package.json'), '{"name":"viz-site-check","private":true}');
    // Run npm's CLI through Node on every platform. Keep the name unqualified as shown on the site.
    run(process.execPath, [npm, 'install', library.name, '--ignore-scripts', '--no-fund', '--no-audit',
      '--registry=' + registry, '--cache=' + join(cwd, 'cache')], {
      cwd, timeout: 120_000, stdio: 'inherit',
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: cwd, USERPROFILE: cwd },
    });
    const installed = json('node_modules/vizfootprint/package.json');
    const locked = json('package-lock.json').packages['node_modules/vizfootprint'];
    assert.equal(installed.name, library.name, 'Unexpected installed package');
    assert.equal(installed.version, version, 'The default npm install is on another version');
    assert.equal(locked.version, version, 'Unexpected locked version');
    assert.equal(locked.resolved, registry + library.name + '/-/' + archive, 'Unexpected npm tarball URL');

    const response = await request(download + '/' + archive, { signal: AbortSignal.timeout(60_000) });
    assert.ok(response.ok, 'GitHub release archive returned HTTP ' + response.status);
    const hash = createHash('sha512');
    for await (const chunk of response.body) hash.update(chunk);
    assert.equal(locked.integrity, 'sha512-' + hash.digest('base64'), 'npm and GitHub archive integrity differ');
    return version;
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const version = await verifyPublicInstall();
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'version=' + version + '\n');
  console.log('Verified the public default install of vizfootprint ' + version + ' against GitHub.');
}
