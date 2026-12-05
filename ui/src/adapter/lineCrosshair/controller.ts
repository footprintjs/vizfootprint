import {
  lineScaleGroup,
  type LineScaleGroup,
  type LineScaleCut,
  type LineScaleMember,
  type LineScaleGroupResult,
} from '../lineScaleGroup.js';
import { readEvidence, type LineEvidence, type Reading } from './evidence.js';

type Shared = Extract<LineScaleGroupResult, { ok: true }>;
type Source = 'pointer' | 'keyboard';
export type CursorKey = 'Home' | 'End' | 'ArrowLeft' | 'ArrowRight';
interface Pair {
  readonly source: string;
  readonly target: string;
}

export interface CursorMember {
  readonly id: string;
  readonly member: LineScaleMember;
  readonly evidence: LineEvidence;
  readonly frame: NonNullable<Shared['frames'][string]>;
}
interface Cursor {
  readonly owner: CursorMember;
  readonly input: Source;
  readonly x: number;
  readonly rows: ReadonlyMap<string, readonly Reading[]>;
}
interface Snapshot {
  readonly members: ReadonlyMap<string, CursorMember>;
  readonly active: Cursor | null;
}
const empty = (): Snapshot => ({ members: new Map(), active: null });

function nearest(values: readonly number[], x: number) {
  let lo = 0,
    hi = values.length - 1;
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (values[mid]! < x) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && x - values[lo - 1]! <= values[lo]! - x ? lo - 1 : lo;
}

/** Host-owned interaction for separate stock line views in a single admitted scale group. */
export function createLineCrosshair(group: LineScaleGroup, links: readonly Pair[]) {
  const attached = new Map<string, Set<string>>();
  for (const { source, target } of links) {
    if (source === target || !group.views.includes(source) || !group.views.includes(target))
      throw new Error('A crosshair link needs two different views in its scale group.');
    if (!attached.has(source)) attached.set(source, new Set([source]));
    attached.get(source)!.add(target);
  }
  const listeners = new Set<() => void>();
  let state = empty();
  let prepared: { owner: CursorMember; participants: CursorMember[]; xs: number[] } | undefined;
  function publish(next: Snapshot) {
    state = next;
    for (const listener of listeners) listener();
  }
  function invalidate() {
    prepared = undefined;
    publish(empty());
  }
  function update(
    current: LineScaleCut,
    members: ReadonlyMap<string, LineScaleMember>,
  ):
    | LineScaleGroupResult
    | {
        ok: false;
        groupId: string;
        reason: 'incomplete-evidence';
        viewId: string;
        frames: Readonly<Record<string, never>>;
      } {
    const shared = lineScaleGroup(group, current, members);
    if (!shared.ok) {
      invalidate();
      return shared;
    }
    const admitted = new Map<string, CursorMember>();
    for (const id of group.views) {
      const member = members.get(id)!;
      const evidence = readEvidence(member);
      if (!evidence) {
        invalidate();
        return { ok: false, groupId: group.id, reason: 'incomplete-evidence', viewId: id, frames: {} };
      }
      admitted.set(id, { id, member, evidence, frame: shared.frames[id]! });
    }
    prepared = undefined;
    publish({ members: admitted, active: null });
    return shared;
  }
  function route(owner: CursorMember) {
    if (state.members.get(owner.id) !== owner) return;
    const edges = attached.get(owner.id);
    if (!edges) return;
    if (prepared?.owner !== owner) {
      const participants = [...state.members.values()].filter((m) => edges.has(m.id));
      const xs = new Set<number>();
      for (const m of participants) for (const x of m.evidence.positions) xs.add(x);
      prepared = { owner, participants, xs: [...xs].sort((a, b) => a - b) };
    }
    return prepared;
  }
  function move(owner: CursorMember, input: Source, intent: number | CursorKey | 'focus') {
    if (input === 'pointer' && state.active?.input === 'keyboard') return;
    const target = route(owner);
    if (!target?.xs.length) return;
    const { xs, participants } = target;
    const previous = state.active?.x;
    let index = previous === undefined ? 0 : nearest(xs, previous);
    if (typeof intent === 'number') {
      if (!Number.isFinite(intent)) return;
      index = nearest(xs, intent);
    } else if (intent === 'Home') index = 0;
    else if (intent === 'End') index = xs.length - 1;
    else if (intent === 'ArrowRight') index = Math.min(index + 1, xs.length - 1);
    else if (intent === 'ArrowLeft') index = Math.max(0, index - 1);
    const x = xs[index]!;
    if (state.active?.owner === owner && state.active.input === input && state.active.x === x) return;
    const rows = new Map(participants.map((m) => [m.id, m.evidence.at(x)] as const));
    publish({ ...state, active: { owner, input, x, rows } });
  }
  return {
    update,
    invalidate,
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    canDrive: (id: string) => attached.has(id),
    pointer: (owner: CursorMember, x: number) => move(owner, 'pointer', x),
    keyboard: (owner: CursorMember, key: CursorKey | 'focus') => move(owner, 'keyboard', key),
    clear(owner: CursorMember, input: Source) {
      if (state.active?.owner === owner && state.active.input === input) publish({ ...state, active: null });
    },
  };
}
export type LineCrosshair = ReturnType<typeof createLineCrosshair>;
