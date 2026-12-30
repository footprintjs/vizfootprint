// `npm install vizfootprint` gives the version that npm calls `latest`. The label only moves forward.
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { registry } from './verify.mjs';

const stable = /^\d+\.\d+\.\d+$/;
const numbers = version => version.split('-')[0].split('.').map(Number);

function isOlder(one, other) {
  const [a, b] = [numbers(one), numbers(other)];
  const at = a.findIndex((number, i) => number !== b[i]);
  // With the same three numbers, a version such as 1.0.0-beta.1 comes before 1.0.0.
  return at < 0 ? !stable.test(one) : a[at] < b[at];
}

export function mustMove(latest, version) {
  assert.match(version, stable);
  // Every package on npm has this label. Without it nobody knows whether the move goes forward.
  assert(typeof latest === 'string' && /^\d+\.\d+\.\d+(-[\w.-]+)?$/.test(latest), 'npm did not say which version latest names.');
  if (latest === version) return false;
  assert(isOlder(latest, version), `latest names ${latest}. It does not go back to ${version}.`);
  return true;
}

export async function labels(name, request = fetch) {
  const response = await request(registry + '-/package/' + name + '/dist-tags', { signal: AbortSignal.timeout(20000) });
  assert.equal(response.status, 200, `npm did not say what the labels of ${name} are (HTTP ${response.status}). Run this job again.`);
  const named = await response.json().catch(() => null); // a page in the place of an answer
  assert(typeof named === 'object' && named !== null, `npm answered with no labels of ${name}. Run this job again.`);
  return named;
}

/** Moves the label unless it is there, and waits until npm shows it. */
export async function moveLatest({ name, version }, { move, read = labels, pause = () => wait(5000) }) {
  if (!mustMove((await read(name)).latest, version)) return false;
  // A look that fails says nothing about the label, so it only means: not seen yet.
  const isShown = () => read(name).then(({ latest }) => latest === version, () => false);
  const spec = `${name}@${version}`;
  try {
    move(spec);
  } catch (cause) {
    // It can have moved all the same.
    if (await isShown()) return true;
    throw new Error('npm answered the move of latest with an error. Does the trusted publisher have "Allow npm dist-tag"? '
      + `A maintainer can also run: npm dist-tag add ${spec} latest`, { cause });
  }
  for (let n = 0; !(await isShown()); n++) {
    assert(n < 24, 'npm took the move of latest and does not show it yet. Run this job again later.');
    await pause();
  }
  return true;
}
