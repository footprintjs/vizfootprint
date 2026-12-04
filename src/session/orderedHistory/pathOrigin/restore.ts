import type { Entry } from '../types.js';
import type { SwitchEvent } from './pairs.js';
import { OriginRecorder } from './state.js';
import { earlierPointerRevision } from '../earlierRevision.js';

export interface OriginPointer {
  readonly version: 2 | 3 | 4;
  readonly lineage: string;
  readonly dashboardRevision: string;
}

type SavedRow = Entry & {pathOrigin?: unknown};
interface SavedProfile {
  version: number; lineage: string; dashboardRevision: string;
  nativeUndo?: boolean; originPrefix?: number; entries: SavedRow[];
}

function requireMatch(ok: unknown): asserts ok {
  if (!ok) throw new Error('invalid path-origin checkpoint');
}

/** Strip private fields even from legacy rows that were allowed to carry extra data. */
export function prepareOriginRestore(data: SavedProfile, pointer: OriginPointer, undo: boolean) {
  // A pointer that names its dashboard by a 3.x revision is refused in words, never compared (`../earlierRevision.ts`)
  const earlier = earlierPointerRevision(pointer);
  if (earlier !== undefined) throw new Error(earlier);
  requireMatch(pointer && (pointer.version === 2 || pointer.version === 3 || pointer.version === 4) &&
    data.version === pointer.version && pointer.lineage === data.lineage &&
    pointer.dashboardRevision === data.dashboardRevision);
  const native = data.version === 4;
  if (native) requireMatch(data.nativeUndo === undo);
  const prefix = native ? data.originPrefix : data.entries.length;
  requireMatch(typeof prefix === 'number' && Number.isSafeInteger(prefix) && prefix >= 0 && prefix <= data.entries.length);
  const recorder = new OriginRecorder(prefix);
  const entries = data.entries.map((raw, index) => {
    const { pathOrigin: _private, ...clean } = raw;
    const needsPair = index >= prefix && (raw.kind === 'switch-path' || raw.kind === 'seek') && raw.by !== 'unknown';
    if (native) requireMatch(Object.hasOwn(raw, 'pathOrigin') === needsPair);
    return clean;
  });

  function verify(index: number, row: Exclude<Entry, {kind:'commit'}>, event: SwitchEvent, before: string | null) {
    if (index < recorder.prefix) return;
    const expected = recorder.pairs.bind(row, event, before);
    if (!expected) return;
    const saved = data.entries[index]!.pathOrigin;
    requireMatch(saved && typeof saved === 'object' && !Array.isArray(saved));
    requireMatch(Object.keys(saved).length === Object.keys(expected).length &&
      Object.entries(expected).every(([k,v]) => Object.hasOwn(saved,k) && Reflect.get(saved,k) === v));
  }
  return { entries, recorder, verify };
}

export type OriginRestore = ReturnType<typeof prepareOriginRestore>;
