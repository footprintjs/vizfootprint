import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { registry } from './verify.mjs';

export function checkVersion(pack, metadata) {
  assert.equal(metadata.name, pack.name);
  assert.equal(metadata.version, pack.version);
  assert.equal(metadata.dist.integrity, pack.integrity, 'Published bytes differ for ' + pack.name);
  assert.equal(metadata.dist.tarball, registry + pack.name + '/-/' + pack.filename);
  assert.equal(metadata.dist.attestations?.provenance?.predicateType, 'https://slsa.dev/provenance/v1',
    'Missing npm provenance for ' + pack.name);
}

export async function existing(pack, request = fetch) {
  const response = await request(registry + pack.name + '/' + pack.version, { signal: AbortSignal.timeout(20000) });
  if (response.status === 404) return false;
  assert.equal(response.status, 200, pack.name + ' registry lookup failed');
  const metadata = await response.json();
  checkVersion(pack, metadata);
  const archive = await request(metadata.dist.tarball, { signal: AbortSignal.timeout(60000) });
  assert.equal(archive.status, 200);
  assert(pack.bytes.equals(Buffer.from(await archive.arrayBuffer())), pack.name + ' archive mismatch');
  return true;
}

// Inspect the whole set before writing any missing version. Never replace or unpublish a package.
export async function reconcile(packs, { dryRun, publish, present = existing }) {
  const complete = await Promise.all(packs.map(pack => present(pack)));
  const pending = packs.filter((_, i) => !complete[i]);
  // npm rejects an existing version even with --dry-run. Check every missing
  // package before publishing the first one, including on a partial retry.
  for (const pack of pending) dryRun(pack);
  if (!publish) return;
  for (const pack of pending) {
    publish(pack);
    for (let n = 0; !(await present(pack)); n++) {
      assert(n < 24, 'Registry visibility delayed for ' + pack.name + '. Resume the same release later.');
      await wait(5000);
    }
  }
}
