import type { Actor } from '../../cause/index.js';
import type { GapCode, GapOp } from '../types.js';

const sideKinds = {
  move: ['seek', 'fork'],
  namedMove: ['switch-path', 'new-path'],
  rename: 'rename-path',
  lifecycle: ['archive', 'restore'],
  discard: 'discard',
  bookmark: 'bookmark',
  refused: 'refused',
} as const;

export const SIDE_ACT_KINDS = Object.freeze([
  ...sideKinds.move, ...sideKinds.namedMove, sideKinds.rename, ...sideKinds.lifecycle,
  sideKinds.discard, sideKinds.bookmark, sideKinds.refused,
] as const);

export type By = Actor | 'unknown';
export type SideAct =
  | { kind: (typeof sideKinds.move)[number]; to: string }
  | { kind: (typeof sideKinds.namedMove)[number]; name: string; to: string }
  | { kind: typeof sideKinds.rename; from: string; name: string }
  | { kind: (typeof sideKinds.lifecycle)[number]; name: string }
  | { kind: typeof sideKinds.discard; name: string; to: string; kept: string }
  | { kind: typeof sideKinds.bookmark; op: 'create' | 'rename' | 'describe' | 'forget'; bookmark: string; name: string }
  /**
   * Something not done. `declinedBy` and `reason` are there only when it was not done because someone declined it
   * (code `declined`): who declined, as the host stated it, and why in their words (inert text, at most 300
   * characters). `by` on the row is, as on every refusal, who asked. `what` is there only for a declined call that
   * was not one act: the tool and its steps, in the words of the gap's sentence (`clear_all, 2 steps`).
   */
  | { kind: typeof sideKinds.refused; op: GapOp; code: GapCode; target?: string; declinedBy?: Actor; reason?: string; what?: string };

export type UndoWitness = Readonly<{ target: string; targetWitness: string; ref: string }>;

export type CommitEntry = Readonly<{ kind: 'commit'; id: string; witness: string; routed?: 'start' | 'advance'; undo?: UndoWitness }>;

export type Entry =
  | CommitEntry
  | (SideAct & { readonly id: string; readonly at: string | null; readonly by: By; readonly witness: string });

export interface StreamIdentity {
  readonly stream: string;
  readonly generation: string;
  readonly dataRevision: string;
}
