import type { RecordGroup, RecordKey } from './types.js';

export interface Membership {
  readonly target: string;
  readonly keys: ReadonlySet<RecordKey>;
}

export interface Entry {
  readonly view: string;
  readonly element: Element;
  readonly membership?: Membership;
  readonly detach: () => void;
}

export function validKey(key: RecordKey | null | undefined): key is RecordKey {
  return typeof key === 'string' ? !!key.trim() : Number.isFinite(key);
}

/** Snapshot the host's approved mapping. Never infer a relation from labels or positions. */
export function membershipOf(view: string, { target, members, count }: RecordGroup): Membership | undefined {
  if (!target.trim() || target === view || !Array.isArray(members) || !count || count !== members.length) return;
  const keys = new Set<RecordKey>();
  for (const key of members) {
    if (!validKey(key) || keys.has(key)) return;
    keys.add(key);
  }
  return { target, keys };
}

type Registry = ReadonlyMap<RecordKey, ReadonlySet<Entry>>;

function live(registry: Registry, key: RecordKey) {
  return [...(registry.get(key) ?? [])].filter(entry => entry.element.isConnected);
}

/** Collect the whole preview before drawing. A bin key belongs to its own
 * view only. It cannot match a record in another view by coincidence. */
export function companions(registry: Registry, view: string, key: RecordKey): Entry[] | undefined {
  const same = live(registry, key);
  const sources = same.filter(entry => entry.view === view);
  if (sources.length !== 1) return;
  const source = sources[0]!;
  const members = source.membership;
  if (!members) {
    const peers = same.filter(entry => !entry.membership && entry !== source);
    if (new Set(peers.map(entry => entry.view)).size !== peers.length) return;
    return [source, ...peers];
  }
  const marks = [source];
  for (const id of members.keys) {
    const matches = live(registry, id).filter(entry => entry.view === members.target);
    if (matches.length !== 1 || matches[0]!.membership) return;
    marks.push(matches[0]!);
  }
  if (new Set(marks.map(entry => entry.element)).size !== marks.length) return;
  return marks;
}
