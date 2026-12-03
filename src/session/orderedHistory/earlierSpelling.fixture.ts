/**
 * What a host of the release before the public-name change holds: reader keys
 * in the earlier spelling, a checkpoint whose body names no reader records, and
 * receivers opened under the earlier format names.
 *
 * Tests take every earlier spelling from this file, and the dashboard-join
 * tests from their host fixture. The package source spells none
 * (`publicNames.test.mjs` at the root holds that), so these two files are
 * exempt there by name.
 */
import { digest, type Checkpoint } from './journal.js';

/**
 * The table CHANGELOG.md prints under "Stored reader keys": the start of each
 * earlier key, and the start of the same key in this release. The rest of the
 * key is unchanged.
 */
export const STORED_KEY_STARTS: readonly (readonly [earlier: string, current: string])[] = [
  ['["viz.acts/1",', '["viz.acts",null,'],
  ...['native-match', 'native-undo', 'native-link', 'value-omission'].map(format =>
    [`["viz.acts/${format}-v1",`, `["viz.acts",{"format":"${format}","version":1},`] as const),
];

/** The name a receiver format had before: its version was the end of the name. */
export const earlierFormat = (format: string): string => `${format}-v1`;

function swap(key: string, from: 0 | 1, to: 0 | 1): string {
  // A key in another spelling is a mistake in the test that called this: it fails here, on `undefined`.
  const row = STORED_KEY_STARTS.find(starts => key.startsWith(starts[from]))!;
  return row[to] + key.slice(row[from].length);
}

/** A reader key of this release, as the release before spelled it. */
export const earlierKey = (key: string): string => swap(key, 1, 0);

/** The recipe a host follows: an earlier reader key, respelled for this release. */
export const respelledKey = (key: string): string => swap(key, 0, 1);

async function sealed(body: string): Promise<Checkpoint> {
  return { body, sha256: await digest(body) };
}

/**
 * A checkpoint of this release as the release before wrote it: the same body
 * without `readerRecords`, under its own digest. Takes a native checkpoint or a
 * column-history capsule, which wraps one.
 */
export async function earlierCheckpoint(checkpoint: Checkpoint): Promise<Checkpoint> {
  const data = JSON.parse(checkpoint.body);
  if (data.original) return sealed(JSON.stringify({ ...data, original: await earlierCheckpoint(data.original) }));
  const { readerRecords: _named, ...before } = data;
  return sealed(JSON.stringify(before));
}
