import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { registry } from './verify.mjs';

export function checkVersion(pack, metadata, propagating = false) {
  assert.equal(metadata.name, pack.name);
  assert.equal(metadata.version, pack.version);
  assert.equal(metadata.dist.integrity, pack.integrity, 'Published bytes differ for ' + pack.name);
  assert.equal(metadata.dist.tarball, registry + pack.name + '/-/' + pack.filename);
  if (propagating && metadata.dist.attestations?.provenance == null) return false;
  assert.equal(metadata.dist.attestations?.provenance?.predicateType, 'https://slsa.dev/provenance/v1',
    'Missing npm provenance for ' + pack.name);
  return true;
}

export async function existing(pack, request = fetch, propagating = false) {
  const response = await request(registry + pack.name + '/' + pack.version, { signal: AbortSignal.timeout(20000) });
  if (response.status === 404) return false;
  assert.equal(response.status, 200, pack.name + ' registry lookup failed');
  const metadata = await response.json();
  // Only delay after our own publish. A pre-existing version can never be treated as absent.
  if (!checkVersion(pack, metadata, propagating)) return false;
  const archive = await request(metadata.dist.tarball, { signal: AbortSignal.timeout(60000) });
  if (propagating && archive.status === 404) return false;
  assert.notEqual(archive.status, 404, `npm names ${pack.name}@${pack.version} and does not serve its archive yet. `
    + `Wait until ${metadata.dist.tarball} answers, and run this workflow again with the same inputs. Nothing is published twice.`);
  assert.equal(archive.status, 200, `npm answered HTTP ${archive.status} for the archive of ${pack.name}@${pack.version}`);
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
    const isThere = () => present(pack, undefined, true).catch(cause => {
      throw new Error(`${pack.name}@${pack.version} was published. The look at npm after it failed: ${cause.message}`, { cause });
    });
    for (let n = 0; !(await isThere()); n++) {
      assert(n < 24, 'Registry visibility delayed for ' + pack.name + '. Resume the same release later.');
      await wait(5000);
    }
  }
}
