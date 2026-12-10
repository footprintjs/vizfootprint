/**
 * Reads where npm placed the release's packages in a lock, and whether each one, from where it
 * sits, resolves the first-party packages it names as peers to the same release.
 *
 * The walk is Node's own: from a package's folder up to the root, `<dir>/node_modules/<name>` in
 * every folder not itself named `node_modules`. A lock entry that is a link (a workspace) is
 * followed to the folder it names.
 */
import { PACKAGES } from './lockstep.mjs';

const FIRST_PARTY = new Set(PACKAGES.map((p) => p.name));

/**
 * The lock entry a `require(name)` from `from` reaches, with its location; null when none does.
 * @param {{ packages: Record<string, any> }} lock
 * @param {string} from a lock key ('' is the root)
 */
export function resolveFrom(lock, from, name) {
  const parts = from === '' ? [] : from.split('/');
  for (let i = parts.length; i >= 0; i--) {
    if (i > 0 && parts[i - 1] === 'node_modules') continue;
    const location = [...parts.slice(0, i), 'node_modules', name].join('/');
    const entry = lock.packages[location];
    if (!entry) continue;
    if (entry.link) return { location: entry.resolved, version: lock.packages[entry.resolved]?.version };
    return { location, version: entry.version };
  }
  return null;
}

/**
 * Every way the lock fails to give `from` (the host's workspace) the release `version`: one of the
 * four packages missing or at another version, or a first-party peer that resolves, from where its
 * package sits, to another version. Each is a sentence; empty when the release is whole.
 */
export function placementProblems(lock, from, version) {
  const problems = [];
  for (const { name } of PACKAGES) {
    const found = resolveFrom(lock, from, name);
    if (!found) {
      problems.push(`${name} does not resolve from ${from || 'the root'}`);
      continue;
    }
    if (found.version !== version) {
      problems.push(`${name} resolves from ${from || 'the root'} to ${found.version} at ${found.location}; the release is ${version}`);
      continue;
    }
    for (const peer of Object.keys(lock.packages[found.location].peerDependencies ?? {})) {
      if (!FIRST_PARTY.has(peer)) continue;
      const got = resolveFrom(lock, found.location, peer);
      if (got?.version !== version) {
        const where = got ? `${got.version} at ${got.location}` : 'nothing';
        problems.push(`${name} at ${found.location} loads ${peer} ${where}; the release is ${version}`);
      }
    }
  }
  return problems;
}
