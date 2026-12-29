/**
 * WHAT CHANGED, for the state of a list: the same names that a session folds by, each with the id of the commit that stands
 * there now. The values themselves stay in the log, which is for the page and not for an assistant.
 */
import { changesOf, foldStateAt } from '../branches/fold.js';
import type { CommitRecord } from '../log/index.js';
import type { Changes } from './types.js';

/** The name of the place where the dashboard stands. */
export const placeName = (prefix: string): string => `${prefix}:commit`;

type Standing = readonly (readonly [key: string, commitId: string | undefined])[];

const asChanges = (at: string | null, keys: Standing, prefix: string): Changes => ({
  [placeName(prefix)]: at ?? undefined,
  ...Object.fromEntries(keys.map(([key, id]) => [`${prefix}:${key}`, id])),
});

/** What one commit changed. */
export function listChangesOf(commit: CommitRecord, prefix: string): Changes {
  return asChanges(commit.id, changesOf(commit).map(([key, entry]) => [key, entry && commit.id]), prefix);
}

/** Everything that the log ever changed, as it stands at one commit: for a list that was told nothing yet, or not lately. */
export function listChangesAt(commits: readonly CommitRecord[], at: string | null, prefix: string): Changes {
  const now = foldStateAt(commits, at);
  const keys = [...new Set(commits.flatMap((commit) => changesOf(commit).map(([key]) => key)))];
  return asChanges(at, keys.map((key) => [key, now.get(key)?.commitId]), prefix);
}

/** What stands otherwise at one commit than at another one. */
export function listChangesBetween(commits: readonly CommitRecord[], from: string | null, to: string | null, prefix: string): Changes {
  const [before, now] = [foldStateAt(commits, from), foldStateAt(commits, to)];
  const keys = [...new Set([...before.keys(), ...now.keys()])].map((key) => [key, now.get(key)?.commitId] as const);
  return asChanges(to, keys.filter(([key, id]) => before.get(key)?.commitId !== id), prefix);
}
