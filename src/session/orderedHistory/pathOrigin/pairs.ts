import type { RefEvent } from '../../../branches/types.js';
import { isActor } from '../../../cause/index.js';
import type { Entry } from '../types.js';

export type SwitchEvent = Extract<RefEvent, { type: 'switch' }>;
type SideRow = Exclude<Entry, { kind: 'commit' }>;
const nativeUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function receipt(row: SideRow, event: SwitchEvent) {
  return {
    id: row.id, witness: row.witness, by: row.by, from: row.at, kind: row.kind,
    ordinal: event.ts, type: event.type, path: event.to, target: event.at,
  };
}

/** Index only pairs delivered by a native writer or verified by row-ordered replay. */
export class OriginPairs {
  readonly events = new WeakMap<RefEvent, SideRow>();
  readonly rows = new Map<string, SideRow>();
  private readonly receipts = new WeakMap<Entry, ReturnType<typeof receipt>>();

  bind(row: SideRow | undefined, event: SwitchEvent, before: string | null) {
    if (!row || !nativeUuid.test(row.id) || !nativeUuid.test(row.witness)) {
      throw new Error('missing path origin identity');
    }
    const path = row.kind === 'switch-path' ? row.name : null;
    if ((row.kind !== 'seek' && row.kind !== 'switch-path') || row.at !== before ||
        row.to !== event.at || path !== event.to || this.rows.has(row.id) || this.events.has(event) ||
        !(row.by === 'unknown' || isActor(row.by))) {
      throw new Error('inconsistent path origin');
    }
    if (row.by === 'unknown') return;

    Object.freeze(row);
    this.events.set(event, row);
    this.rows.set(row.id, row);
    const saved = receipt(row, event);
    this.receipts.set(row, saved);
    return saved;
  }

  serialize(rows: readonly Entry[]) {
    return rows.map(row => {
      const pathOrigin = this.receipts.get(row);
      return pathOrigin ? { ...row, pathOrigin } : row;
    });
  }
}
