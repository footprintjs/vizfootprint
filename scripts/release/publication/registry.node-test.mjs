import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existing, reconcile } from './registry.mjs';

const pack = { name: 'vizfootprint', filename: 'vizfootprint-1.0.0.tgz', version: '1.0.0',
  bytes: Buffer.from('archive'), integrity: 'expected' };
const dist = { integrity: pack.integrity, tarball: 'https://registry.npmjs.org/vizfootprint/-/' + pack.filename,
  attestations: { provenance: { predicateType: 'https://slsa.dev/provenance/v1' } } };
const metadata = { name: pack.name, version: pack.version, dist };
const host = (changes, body = pack.bytes) => async url => url === dist.tarball ?
  new Response(body) : Response.json({ ...metadata, dist: { ...dist, ...changes } });

test('only a missing version is eligible for publishing', async () => {
  assert.equal(await existing(pack, async () => new Response('', { status: 404 })), false);
  await assert.rejects(existing(pack, async () => new Response('', { status: 503 })));
  assert.equal(await existing(pack, host({})), true);
  for (const change of [{ integrity: 'different' }, { tarball: 'elsewhere' }, { attestations: {} }]) {
    await assert.rejects(existing(pack, host(change)));
  }
  await assert.rejects(existing(pack, host({}, 'different')));
});

test('inspect all packages before a write and resume only absent packages in order', async () => {
  const calls = [];
  const done = new Set(['core', 'ui']);
  const dryRun = name => calls.push('preview ' + name);
  const publish = name => { calls.push(name); done.add(name); };
  const candidates = ['core', 'ui', 'studio', 'bridge'];
  await assert.rejects(reconcile(candidates, { dryRun, publish, present: async name => {
    if (name === 'bridge') throw Error('conflict');
    return done.has(name);
  } }), /conflict/);
  assert.deepEqual(calls, []);
  const present = async name => done.has(name);
  await reconcile(candidates, { dryRun, present });
  assert.deepEqual(calls, ['preview studio', 'preview bridge']);
  calls.length = 0;
  await reconcile(candidates, { dryRun, publish, present });
  await reconcile(candidates, { dryRun, publish, present });
  assert.deepEqual(calls, ['preview studio', 'preview bridge', 'studio', 'bridge']);
});

test('a look that fails after the publication says that the version is out', async () => {
  const out = { name: 'vizfootprint', version: '1.0.0' };
  let published = 0;
  const present = async () => { if (published === 0) return false; throw Error('HTTP 503'); };
  await assert.rejects(reconcile([out], { dryRun: () => {}, publish: () => published++, present }),
    /^Error: vizfootprint@1\.0\.0 was published\. The look at npm after it failed: HTTP 503$/);
  assert.equal(published, 1);
});

test('wait for post-publish visibility only, without weakening conflict checks', async () => {
  const lag = async url => url === dist.tarball ? new Response('', { status: 404 }) : Response.json(metadata);
  for (const request of [host({ attestations: {} }), lag]) {
    assert.equal(await existing(pack, request, true), false);
    await assert.rejects(existing(pack, request));
  }
  // A second run that starts too early says what it waits for.
  await assert.rejects(existing(pack, lag), /does not serve its archive yet\. Wait until https:\S+\/vizfootprint-1\.0\.0\.tgz answers/);
  const down = async url => url === dist.tarball ? new Response('', { status: 503 }) : Response.json(metadata);
  for (const propagating of [false, true]) await assert.rejects(existing(pack, down, propagating), /HTTP 503 for the archive/);
  await assert.rejects(existing(pack, host({ attestations: {}, integrity: 'conflict' }), true));
  await assert.rejects(existing(pack, host({ attestations: { provenance: { predicateType: 'invalid' } } }), true));
  await assert.rejects(existing(pack, host({}, 'different'), true));
});
