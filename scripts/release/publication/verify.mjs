import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CHECKSUM_FILES, checksumText } from '../checksums.mjs';
import { lockstepProblems, readRelease, releaseVersion } from '../lockstep.mjs';
import { verifyPackedFiles } from '../snapshot.mjs';

export const repo = 'footprintjs/vizfootprint';
export const registry = 'https://registry.npmjs.org/';
export const json = path => JSON.parse(readFileSync(path, 'utf8'));
const hash = (bytes, algorithm = 'sha256', format = 'hex') => createHash(algorithm).update(bytes).digest(format);

// A successful PR or a run from an earlier main commit cannot authorize a release.
export function checkRun(run, jobs, head, id) {
  assert.equal(run.repository.full_name, repo);
  assert.equal(run.path, '.github/workflows/checks.yml');
  assert.equal(run.event, 'push');
  assert.equal(run.head_branch, 'main');
  assert.equal(run.head_sha, head);
  assert.equal(String(run.id), id);
  assert.equal(run.conclusion, 'success');
  for (const name of ['Node 22', 'Node 24', 'installed-examples (22)', 'installed-examples (24)']) {
    const matches = jobs.filter(job => job.name === name);
    assert.equal(matches.length, 1, name);
    assert.equal(matches[0].conclusion, 'success', name);
  }
}

export function checkOrigin(source, { head, tree, run, attempt }) {
  assert.equal(source.head, head);
  assert.equal(source.tree, tree);
  assert.equal(source.run, run);
  assert.equal(source.attempt, attempt);
  assert.match(source.node, /^v24\./);
}

export function checkInventory(dir, reports, assets, packages, version) {
  const read = name => readFileSync(join(dir, name));
  const names = packages.map(({ manifest }) => manifest.name);
  assert.deepEqual(reports.map(r => r.name), names);
  const files = [...names.map(name => name + '-' + version + '.tgz'), ...Object.values(CHECKSUM_FILES)];
  assert.deepEqual(assets.map(a => a.filename), files);
  assert.deepEqual(readdirSync(dir).sort(), [...files, 'source.json', 'npm-pack.json', 'npm-pack-all.json'].sort());
  for (const [i, name] of files.entries()) {
    const bytes = read(name);
    assert.equal(bytes.length, assets[i].bytes, name);
    assert.equal(hash(bytes), assets[i].sha256, name);
  }
  const packs = reports.map((r, i) => {
    const filename = files[i];
    const bytes = read(filename);
    assert.equal(r.filename, filename);
    assert.equal(r.version, version);
    assert.equal(r.size, bytes.length);
    assert.equal(r.integrity, 'sha512-' + hash(bytes, 'sha512', 'base64'));
    verifyPackedFiles(packages[i].manifest, r);
    return { name: r.name, filename, version, bytes, integrity: r.integrity };
  });
  for (const [algorithm, filename] of Object.entries(CHECKSUM_FILES)) {
    assert.equal(read(filename).toString(), checksumText(packs, algorithm));
  }
  return packs;
}

export function verifiedPacks(dir, version, origin) {
  const release = readRelease(process.cwd());
  assert.deepEqual(lockstepProblems(release), []);
  assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.equal(releaseVersion(release), version);
  const source = json(join(dir, 'source.json'));
  checkOrigin(source, origin);
  const reports = json(join(dir, 'npm-pack-all.json'));
  assert.deepEqual(reports.map(r => r.name), ['vizfootprint']);
  assert.deepEqual(json(join(dir, 'npm-pack.json')), [reports[0]]);
  return checkInventory(dir, reports, source.assets, [release.packages[0]], version);
}

// For the jobs that follow the publication: the archive of this very commit and run.
export function packsOfRun({ VIZ_ARCHIVES: dir, RELEASE_VERSION: version, GITHUB_SHA: head, CHECK_RUN: run }) {
  const tree = execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { encoding: 'utf8' }).trim();
  return verifiedPacks(dir, version, { head, tree, run, attempt: json(join(dir, 'source.json')).attempt });
}
