/** Check the four build inputs before packing the sole public package. */
import { isDeepStrictEqual } from 'node:util';
import { publicManifest } from './unified/manifest.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The four build inputs, the core first. `dir` is relative to the repository root. */
export const PACKAGES = Object.freeze([
  Object.freeze({ dir: '.', name: 'vizfootprint' }),
  Object.freeze({ dir: 'ui', name: 'vizfootprint-ui' }),
  Object.freeze({ dir: 'studio', name: 'vizfootprint-studio' }),
  Object.freeze({ dir: 'bridges/vega-lite', name: 'vizfootprint-vega-lite' }),
]);

const FIRST_PARTY = new Set(PACKAGES.map((p) => p.name));
const LOCK_KEY = (dir) => (dir === '.' ? '' : dir);

/** The fields npm copies from each package.json into the lock's entry for that package. */
const LOCKED_FIELDS = Object.freeze(['dependencies', 'devDependencies', 'peerDependencies', 'peerDependenciesMeta']);

/** The names whose range differs between a manifest's field and the lock's copy of it, sorted. */
function staleNames(declared = {}, locked = {}) {
  const names = new Set([...Object.keys(declared), ...Object.keys(locked)]);
  return [...names].filter((name) => !isDeepStrictEqual(declared[name], locked[name])).sort();
}

/**
 * Reads what the rule needs from a checkout: each package's manifest and LICENSE text (null when
 * the folder has none), and the lock.
 */
export function readRelease(root) {
  const text = (path) => {
    try {
      return readFileSync(join(root, path), 'utf8');
    } catch {
      return null;
    }
  };
  return {
    packages: PACKAGES.map(({ dir }) => ({
      dir,
      manifest: JSON.parse(text(join(dir, 'package.json'))),
      license: text(join(dir, 'LICENSE')),
    })),
    lock: JSON.parse(text('package-lock.json')),
  };
}

/** The release's version, or null when the four packages do not share one. */
export function releaseVersion({ packages }) {
  const versions = new Set(packages.map((p) => p.manifest.version));
  return versions.size === 1 ? [...versions][0] : null;
}

/**
 * Every way the checkout breaks the lockstep, each as a sentence; empty when it holds.
 * @param {{ packages: { dir: string, manifest: any, license: string | null }[], lock: any }} release
 */
export function lockstepProblems(release) {
  const { packages, lock } = release;
  const problems = [];
  const actual = packages.map(p => [p.dir, p.manifest.name]);
  const allowed = PACKAGES.map(p => [p.dir, p.name]);
  if (!isDeepStrictEqual(actual, allowed)) return ['release packages must match the four approved names and directories'];
  if (!isDeepStrictEqual(publicManifest(release).exports, packages[0].manifest.exports)) {
    problems.push('public exports differ from the workspace entries; run npm run exports:sync');
  }
  problems.push(...publicationProblems(release));
  const version = releaseVersion(release);
  if (version === null) {
    const list = packages.map((p) => `${p.manifest.name} ${p.manifest.version}`).join(', ');
    problems.push(`the four packages must share one version; they have ${list}`);
  }
  const core = packages.find((p) => p.dir === '.');
  for (const { dir, manifest, license } of packages) {
    const own = manifest.version;
    for (const [name, range] of Object.entries(manifest.peerDependencies ?? {})) {
      if (FIRST_PARTY.has(name) && range !== `^${own}`) {
        problems.push(`${manifest.name} names ${name} "${range}" as a peer; it ships in ${own}, so the range is "^${own}"`);
      }
    }
    for (const [name, spec] of Object.entries(manifest.devDependencies ?? {})) {
      if (FIRST_PARTY.has(name) && !spec.startsWith('file:') && spec !== own) {
        problems.push(`${manifest.name} develops against ${name} "${spec}"; the workspace sibling is "${own}"`);
      }
    }
    if (license === null) problems.push(`${manifest.name} has no LICENSE file in ${dir}, so its archive ships none`);
    else if (core && license !== core.license) problems.push(`${manifest.name}'s LICENSE differs from the repository's`);
    if (dir !== '.' && !(manifest.files ?? []).includes('LICENSE')) {
      problems.push(`${manifest.name} does not list LICENSE in "files"`);
    }
    const locked = lock?.packages?.[LOCK_KEY(dir)];
    if (!locked) problems.push(`package-lock.json has no entry for ${manifest.name} (${dir})`);
    else {
      if (locked.version !== own) {
        problems.push(`package-lock.json holds ${manifest.name} at ${locked.version}; its package.json says ${own}`);
      }
      for (const field of LOCKED_FIELDS) {
        const stale = staleNames(manifest[field], locked[field]);
        if (stale.length > 0) {
          problems.push(`package-lock.json's ${field} for ${manifest.name} differ from its package.json at ${stale.join(', ')}; run npm install --package-lock-only`);
        }
      }
    }
  }
  if (lock && core && lock.version !== core.manifest.version) {
    problems.push(`package-lock.json's own version is ${lock.version}; the core's is ${core.manifest.version}`);
  }
  return problems;
}

/** Use the same visibility rules when CI temporarily resolves different peer versions. */
export function publicationProblems({ packages }) {
  const problems = [];
  for (const { dir, manifest } of packages) {
    if (dir !== '.') {
      if (manifest.private !== true || manifest.publishConfig) problems.push(manifest.name + ' must be a private workspace');
    } else if (manifest.private || manifest.publishConfig?.access !== 'public' ||
        manifest.publishConfig?.registry !== 'https://registry.npmjs.org/') {
      problems.push(manifest.name + ' must be public on the npm registry');
    }
  }
  return problems;
}
