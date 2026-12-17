// A fresh workflow artifact must still match everything users can download from the tag.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHECKSUM_FILES } from '../checksums.mjs';

export function verifyAssets(release, tag, packs, dir, download) {
  assert.equal(release.tag_name, tag);
  assert.equal(release.draft, false);
  assert.equal(release.prerelease, false);
  const names = [...packs.map(p => p.filename), ...Object.values(CHECKSUM_FILES)];
  assert.deepEqual(release.assets.map(asset => asset.name).sort(), names.sort());
  for (const asset of release.assets) {
    const expected = readFileSync(join(dir, asset.name));
    assert.equal(asset.state, 'uploaded');
    assert.equal(asset.size, expected.length, asset.name);
    assert(expected.equals(download(asset.id)), 'Public asset differs from tested ' + asset.name);
  }
}
