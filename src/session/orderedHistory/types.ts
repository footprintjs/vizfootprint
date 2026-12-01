import type { Actor } from '../../cause/index.js';
import type { GapCode, GapOp } from '../types.js';

export type By = Actor | 'unknown';
export type SideAct =
  | { kind: 'seek' | 'fork'; to: string }
  | { kind: 'switch-path' | 'new-path'; name: string; to: string }
  | { kind: 'rename-path'; from: string; name: string }
  | { kind: 'archive' | 'restore'; name: string }
  | { kind: 'discard'; name: string; to: string; kept: string }
  | { kind: 'bookmark'; op: 'create' | 'rename' | 'describe' | 'forget'; bookmark: string; name: string }
  | { kind: 'refused'; op: GapOp; code: GapCode; target?: string };

export type Entry = {readonly witness: string} & (
  | { readonly kind: 'commit'; readonly id: string; readonly routed?: 'start' | 'advance' }
  | (SideAct & { readonly id: string; readonly at: string | null; readonly by: By }));

export interface StreamIdentity {
  readonly stream: string;
  readonly generation: string;
  readonly dataRevision: string;
}
