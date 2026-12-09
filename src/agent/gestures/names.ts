/**
 * THE NAMES A GESTURE TOOL IS JUDGED AGAINST, and the one refusal shape of the
 * gesture tools. A refusal here is a sentence and, where a name is close, the
 * closest real names (`nearest`, the session's own rule, `../../session/nearestNames.ts`).
 * It files nothing: these tools refuse at prepare, before the session is asked
 * to do anything.
 */
import type { NearestColumn, NearestView, Overview } from '../../session/index.js';
import { closestNames } from '../../session/nearestNames.js';
import { layerAddress } from '../../def/index.js';

/** Why a gesture tool refused a call. */
export type VizGestureRefusalReason =
  | 'PAYLOAD_INVALID'
  | 'UNKNOWN_VIEW'
  | 'UNKNOWN_TABLE'
  | 'UNKNOWN_COLUMN'
  | 'NOT_SHOWN'
  | 'UNADDRESSABLE_VALUE'
  | 'NO_STEP'
  | 'POSITION_MOVED'
  | 'UNREADABLE';

/** The closest real names a refusal lists: views, columns or tables. */
export type GestureNearest = readonly NearestView[] | readonly NearestColumn[] | readonly NearestTable[];

/** A table a person may have meant. */
export interface NearestTable {
  readonly table: string;
}

/**
 * A gesture tool's refusal: a reason to branch on, the sentence, and the closest real names when any is close.
 * `NO_STEP` says, beside it, where the cursor is and which step back and forward remain (`null`: none).
 * `POSITION_MOVED` says how many of the call's steps were not sent (`left`), and, for `clear_all` and `open`,
 * what this call's own steps landed before the session moved (`cleared` / `landed`; empty when none did).
 */
export type VizGestureRefusal =
  | {
      readonly ok: false;
      readonly reason: Exclude<VizGestureRefusalReason, 'NO_STEP' | 'POSITION_MOVED'>;
      readonly detail: string;
      readonly nearest?: GestureNearest;
    }
  | {
      readonly ok: false;
      readonly reason: 'POSITION_MOVED';
      readonly detail: string;
      readonly left: number;
      readonly cleared?: readonly { readonly viewId: string; readonly commit: string }[];
      readonly landed?: readonly string[];
      readonly correlationId?: string;
    }
  | {
      readonly ok: false;
      readonly reason: 'NO_STEP';
      readonly detail: string;
      readonly cursor: string | null;
      readonly back: string | null;
      readonly forward: string | null;
    };

export function gestureRefusal(reason: Exclude<VizGestureRefusalReason, 'NO_STEP' | 'POSITION_MOVED'>, detail: string, nearest?: GestureNearest): VizGestureRefusal {
  return { ok: false, reason, detail, ...(nearest !== undefined && nearest.length > 0 ? { nearest } : {}) };
}

/** A name a person may have meant, with its label when it has one. */
export interface Named {
  readonly name: string;
  readonly label?: string;
}

/** One name and its label, the label left out when there is none. */
export const named = (name: string, label: string | undefined): Named => (label !== undefined ? { name, label } : { name });

/** Every address an act can name — each view, then its layers — with the label a person knows it by. */
export function addressesOf(overview: Overview): Named[] {
  return overview.views.flatMap((v) => [named(v.viewId, v.label), ...(v.layers ?? []).map((l) => named(layerAddress(v.viewId, l.layerId), l.label))]);
}

/** The columns of a table at the cursor, as the overview lists them. */
export function columnsOf(overview: Overview, table: string) {
  /* v8 ignore next -- every table an address draws or the overview lists has its column reading; the arm keeps the type honest */
  return overview.columns[table] ?? [];
}

/** The closest of the names given to one that does not exist, as `nearest` lists views. */
export function nearestViews(asked: string, known: readonly Named[]): NearestView[] {
  return closestNames(asked, known).map((k) => ({ viewId: k.name, ...(k.label !== undefined ? { label: k.label } : {}) }));
}

/** The closest columns of a table (of those `among`, when given), as `nearest` lists columns. */
export function nearestColumns(asked: string, overview: Overview, table: string, among?: readonly string[]): NearestColumn[] {
  const facets = columnsOf(overview, table).filter((f) => among === undefined || among.includes(f.field));
  return closestNames(asked, facets.map((f) => named(f.field, f.label))).map((k) => ({ field: k.name, ...(k.label !== undefined ? { label: k.label } : {}) }));
}

/** The table an address draws: a layer's own, the default table for a view. */
export function tableOf(overview: Overview, address: string): string {
  for (const v of overview.views) {
    for (const l of v.layers ?? []) if (layerAddress(v.viewId, l.layerId) === address) return l.table;
  }
  return overview.defaultTable;
}

/** An unknown view, refused with the closest addresses. */
export function unknownView(viewId: string, known: readonly Named[]): VizGestureRefusal {
  return gestureRefusal('UNKNOWN_VIEW', `no declared view ${JSON.stringify(viewId)}`, nearestViews(viewId, known));
}

/** An unknown table, refused with the closest tables at the cursor. */
export function unknownTable(table: string, overview: Overview): VizGestureRefusal {
  const tables = Object.keys(overview.columns);
  const nearest = closestNames(table, tables.map((name) => ({ name }))).map((k) => ({ table: k.name }));
  return gestureRefusal('UNKNOWN_TABLE', `no table ${JSON.stringify(table)} here — the tables are ${tables.join(', ')}`, nearest);
}

/** An unknown column of a table, refused with the closest columns of that table. */
export function unknownColumn(field: string, overview: Overview, table: string): VizGestureRefusal {
  return gestureRefusal('UNKNOWN_COLUMN', `no column ${JSON.stringify(field)} in table ${JSON.stringify(table)}`, nearestColumns(field, overview, table));
}
