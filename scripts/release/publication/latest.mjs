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
  if (latest === version) return false;
  if (latest === undefined) return true;
  assert.match(latest, /^\d+\.\d+\.\d+(-[\w.-]+)?$/);
  assert(isOlder(latest, version), `latest names ${latest}. It does not go back to ${version}.`);
  return true;
}

export async function labels(name, request = fetch) {
  const response = await request(registry + '-/package/' + name + '/dist-tags', { signal: AbortSignal.timeout(20000) });
  assert.equal(response.status, 200, name + ' label lookup failed');
  return response.json();
}

// The version is public by now. So every failure says that, and what a maintainer can do.
export async function moveLatest({ name, version }, { move, read = labels, pause = () => wait(5000) }) {
  if (!mustMove((await read(name)).latest, version)) return false;
  const spec = `${name}@${version}`;
  try {
    move(spec);
  } catch (cause) {
    throw new Error(`${spec} is published, but npm did not move latest to it. Does its trusted publisher have "Allow npm dist-tag"? `
      + `A maintainer can also run: npm dist-tag add ${spec} latest`, { cause });
  }
  for (let n = 0; (await read(name)).latest !== version; n++) {
    assert(n < 24, `npm took the label for ${spec} and does not show it yet. Look again later.`);
    await pause();
  }
  return true;
}
