import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHECKSUM_FILES, checksumText } from './checksums.mjs';

/** Catch missing output even when npm packs an unbuilt workspace successfully. */
export function verifyPackedFiles(manifest, report) {
  const files = new Set(report.files.map(file => file.path));
  function requireFile(target) {
    if (typeof target !== 'string') {
      for (const value of Object.values(target)) requireFile(value);
    } else if (!files.has(target.replace(/^\.\//, ''))) {
      throw new Error(`${report.filename} is missing ${target}`);
    }
  }
  for (const target of ['LICENSE', 'README.md', manifest.exports]) requireFile(target);
}

/** Keep the original single-core metadata for existing snapshot consumers.
 * Every byte in the expanded inventory comes from the same pack operation. */
export function writeSnapshot(destination, releaseDir, archives, source) {
  const assets = archives.slice();
  for (const [algorithm, filename] of Object.entries(CHECKSUM_FILES)) {
    const bytes = readFileSync(join(releaseDir, filename));
    if (bytes.toString() !== checksumText(archives, algorithm)) throw new Error(`Unexpected ${filename}`);
    assets.push({ filename, bytes });
  }
  mkdirSync(destination);
  const inventory = assets.map(({ filename, bytes }) => {
    writeFileSync(join(destination, filename), bytes);
    return { filename, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  });
  writeFileSync(join(destination, 'npm-pack.json'), JSON.stringify([archives[0].report], null, 2) + '\n');
  writeFileSync(join(destination, 'npm-pack-all.json'), JSON.stringify(archives.map(a => a.report), null, 2) + '\n');
  writeFileSync(join(destination, 'source.json'), JSON.stringify({
    ...source, ...inventory[0], assets: inventory,
  }, null, 2) + '\n');
}
