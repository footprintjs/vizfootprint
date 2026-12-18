import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { useNpm, VERSION as checkoutVersion } from '../src/docs/packages.ts';
import { verifyPublicInstall } from '../scripts/verify-public-install.mjs';

// The proof for an actual stable install also runs on branches preparing a prerelease.
const VERSION = '10.1.0';
const dispatch = { GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main' };
test('only a verified dispatch from main uses npm instructions', () => {
  const verified = { ...dispatch, VIZ_VERIFIED_NPM_VERSION: VERSION };
  assert.equal(useNpm(verified, VERSION), true);
  assert.equal(useNpm(dispatch, VERSION), false);
  assert.equal(useNpm({ ...verified, VIZ_VERIFIED_NPM_VERSION: '0.0.0' }, VERSION), false);
  assert.equal(useNpm({ ...verified, GITHUB_REF: 'refs/heads/other' }, VERSION), false);
  for (const event of ['push', 'pull_request']) assert.equal(useNpm({ ...verified, GITHUB_EVENT_NAME: event }, VERSION), false);
});

test('a prerelease cannot enable npm instructions or reach the installer', async () => {
  const version = '11.0.0-beta.0';
  assert.equal(useNpm({ ...dispatch, VIZ_VERIFIED_NPM_VERSION: version }, version), false);
  assert.equal(useNpm({ ...dispatch, VIZ_VERIFIED_NPM_VERSION: checkoutVersion }), /^\d+\.\d+\.\d+$/.test(checkoutVersion));
  await assert.rejects(verifyPublicInstall({ npm: 'npm-cli.js', version, run: () => assert.fail('ran installer') }), /stable release/);
});

// These doubles write only package metadata. No npm invocation or external request.
function check(t, { installed, lock, body = 'archive', status = 200, installFails } = {}) {
  const file = `vizfootprint-${VERSION}.tgz`;
  const tag = `v${VERSION}`;
  return verifyPublicInstall({
    npm: 'npm-cli.js', version: VERSION,
    run(command, args, { cwd, env }) {
      t.after(() => assert.equal(existsSync(cwd), false, 'temporary project and cache were removed'));
      assert.deepEqual(readdirSync(cwd), ['package.json']);
      assert.equal(command, process.execPath);
      assert.deepEqual(args.slice(0, 3), ['npm-cli.js', 'install', 'vizfootprint']);
      assert.ok(args.includes('--ignore-scripts'));
      assert.ok(args.includes('--registry=https://registry.npmjs.org/'));
      assert.ok(args.includes('--cache=' + join(cwd, 'cache')));
      assert.equal(env.HOME, cwd);
      if (installFails) throw new Error('install failed');
      const dir = join(cwd, 'node_modules/vizfootprint');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'vizfootprint', version: VERSION, ...installed }));
      const entry = {
        version: VERSION, resolved: 'https://registry.npmjs.org/vizfootprint/-/' + file,
        integrity: 'sha512-' + createHash('sha512').update('archive').digest('base64'),
        ...lock,
      };
      writeFileSync(join(cwd, 'package-lock.json'), JSON.stringify({ packages: { 'node_modules/vizfootprint': entry } }));
    },
    request(url) {
      assert.equal(url, `https://github.com/footprintjs/vizfootprint/releases/download/${tag}/${file}`);
      return new Response(body, { status });
    },
  });
}

test('the matching default install enables just the checked version', async (t) => {
  assert.equal(await check(t), VERSION);
});

test('a failed or different public install refuses the switch', async (t) => {
  await assert.rejects(check(t, { installFails: true }), /install failed/);
  await assert.rejects(check(t, { installed: { name: 'other' } }), /Unexpected installed package/);
  await assert.rejects(check(t, { installed: { version: '0.0.0' } }), /another version/);
  await assert.rejects(check(t, { lock: { version: '0.0.0' } }), /locked version/);
  await assert.rejects(check(t, { lock: { resolved: 'file:..' } }), /tarball URL/);
});

test('both the GitHub release and matching SHA-512 integrity are required', async (t) => {
  await assert.rejects(check(t, { status: 404 }), /HTTP 404/);
  await assert.rejects(check(t, { body: 'different' }), /integrity differ/);
  await assert.rejects(check(t, { lock: { integrity: undefined } }), /integrity differ/);
});
