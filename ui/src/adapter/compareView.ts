/**
 * Pure normalization of a session `compare()` result (or the identical JSON a
 * compare endpoint returns) into the plain-language {@link CompareView} the
 * CompareModal renders. The raw shape is `src/session` `CompareResult`: the
 * `branches/` foldDiff (changed / onlyA / onlyB over FoldEntry values) plus
 * per-side row counts. Components never read FoldEntry — this module turns
 * each entry into words a non-developer can read:
 *
 *   selection  → "price 30 – 210" / "category is Formal"
 *              → "price at least 150" / "date up to 2026-05-31 00:00 UTC" /
 *                "price at least 20, less than 30" (a range is said by the
 *                library's one owner of range words, `rangeWords`)
 *   encoding   → "x axis shows price"
 *   analysis   → "test ran (p = 0.004)" / "ran" / "ran over rows that the app handed in"
 */

import { readEnd } from 'vizfootprint/data';
import { formatPValue, rangeWords } from 'vizfootprint/session';
import type { CompareChangeView, CompareEntryView, CompareView } from './types.js';

/** The `src/branches` FoldEntry wire shape (duck-typed — this also arrives as poll JSON). */
interface RawFoldEntry {
  readonly kind: 'selection' | 'encoding' | 'analysis' | 'link' | 'prose';
  readonly viewId?: string;
  readonly clause?: {
    readonly kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';
    readonly field: string;
    readonly value: unknown;
    /** kind:'cell' only (D30) — the two selected fields. */
    readonly fields?: readonly [string, string];
  };
  readonly channel?: string;
  readonly field?: string;
  readonly value?: unknown;
  readonly analysisId?: string;
  /** layer 4: the edited edge (kind:'link'). */
  readonly link?: { readonly source: string; readonly kind: string; readonly target: string; readonly response: string };
  readonly edgeId?: string;
  /** the chart text layer: the slot and its record (kind:'prose'). */
  readonly slot?: string;
  readonly record?: { readonly text?: unknown; readonly author?: { readonly kind?: unknown } } | null;
  /** the last writer of the key (rides the wire; informational here). */
  readonly commitId?: string;
}

/** The `src/session` CompareResult wire shape (duck-typed for the poll source). */
export interface RawCompareResult {
  readonly ok: boolean;
  readonly a?: { readonly ref: string; readonly tip: string; readonly rows: number | null };
  readonly b?: { readonly ref: string; readonly tip: string; readonly rows: number | null };
  readonly ancestor?: string | null;
  readonly changed?: readonly { readonly key: string; readonly a: RawFoldEntry; readonly b: RawFoldEntry }[];
  readonly onlyA?: readonly { readonly key: string; readonly value: RawFoldEntry }[];
  readonly onlyB?: readonly { readonly key: string; readonly value: RawFoldEntry }[];
  readonly gap?: { readonly detail?: string };
}

/** A short, safe rendering of a clause value (never a deep dump). */
function word(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') return String(v);
  return 'a value';
}

/** What the entry is ABOUT — the view it acts on, or the analysis id. */
export function entryLabel(e: RawFoldEntry): string {
  if (e.kind === 'analysis') return e.analysisId ?? 'analysis';
  if (e.kind === 'prose') return `${e.viewId ?? 'view'}.${e.slot ?? 'words'}`;
  return e.viewId ?? 'view';
}

/**
 * A range in plain words, by the library's one owner (`rangeWords`): "30 – 210", "at least 150",
 * "at least 20, less than 30", and no bound on either side as "any value (no bound on either side)". An end
 * it cannot say (no number or text) is said end by end in this module's safe words, never dumped.
 */
function rangeText(range: readonly unknown[]): string {
  return rangeWords(range, String) ?? `${word(readEnd(range[0])?.value)} – ${word(readEnd(range[1])?.value)}`;
}

/** One cell side in plain words ("price 100 – 150" / "category is Formal") — D30. */
function cellSideWords(field: string, side: unknown): string {
  return Array.isArray(side) ? `${field} ${rangeText(side)}` : `${field} is ${word(side)}`;
}

/** The entry's value in plain words. */
export function entryDetail(e: RawFoldEntry): string {
  if (e.kind === 'selection') {
    const c = e.clause;
    if (!c) return 'a selection';
    if (c.kind === 'cell') {
      // D30: the compound cell — both sides, joined the way a person says it
      const pair = c.value as readonly [unknown, unknown] | null;
      if (pair === null || c.fields === undefined) return `${c.field} cell cleared`;
      return `${cellSideWords(c.fields[0], pair[0])} and ${cellSideWords(c.fields[1], pair[1])}`;
    }
    if (c.kind === 'point') return `${c.field} is ${word(c.value)}`;
    if (c.kind === 'match') {
      // SET-1: the list in words, its polarity as a word
      const v = c.value as { readonly values?: readonly unknown[]; readonly exclude?: boolean } | null;
      if (v === null || v === undefined) return `${c.field} match cleared`;
      // the same words the chips and the commit log use — one vocabulary for one clause
      return `${c.field} ${v.exclude === true ? 'not in' : 'in'} {${(v.values ?? []).map(word).join(', ')}}`;
    }
    if (c.value === null) return `${c.field} filter cleared`;
    return `${c.field} ${rangeText(c.value as readonly unknown[])}`;
  }
  if (e.kind === 'encoding') return `${e.channel ?? '?'} axis shows ${word(e.value)}`;
  if (e.kind === 'prose') {
    // the prose plane: what the slot says on this path, and who said it
    const text = typeof e.record?.text === 'string' ? e.record.text : '';
    const by = typeof e.record?.author?.kind === 'string' ? ` (${e.record.author.kind})` : '';
    return text.length > 0 ? `says "${text}"${by}` : `words derived${by}`;
  }
  if (e.kind === 'link') {
    // layer 4: an edited edge — the edge as declared, in the matrix's own words
    const l = e.link;
    return l ? `${l.source} ${l.kind} → ${l.target}: ${l.response}` : 'a link edit';
  }
  // analysis: a declared-test entry lands under the pValue analog, whose value
  // is the ACT — `{ id, table, pValue }` — so a replay can re-perform it. Surface
  // the p when it is there, in the library's one p formatter (a bound below
  // 0.0001, never "p = 0"); the id and the table are the entry's own label already.
  const act = e.value as { readonly pValue?: unknown; readonly rows?: unknown } | null | undefined;
  const over = rowsWords(act?.rows);
  return e.field === 'pValue' && typeof act?.pValue === 'number' ? `test ran (${formatPValue(act.pValue)})${over}` : `ran${over}`;
}

/** What a run says of rows that the app handed in, where the table read again would not give it the same. Two runs over other rows are listed as a change even where their numbers are equal, because no log carries those rows: this says why. */
function rowsWords(rows: unknown): string {
  if (rows === 'given') return ' over rows that the app handed in';
  const columns = (rows as { readonly columns?: unknown } | null | undefined)?.columns;
  if (!Array.isArray(columns)) return '';
  return ` over the table's rows with ${columns.length === 0 ? 'no columns' : `only these columns: ${columns.map(word).join(', ')}`}`;
}

function toEntry(key: string, e: RawFoldEntry): CompareEntryView {
  return { key, kind: e.kind, label: entryLabel(e), detail: entryDetail(e) };
}

/**
 * Normalize a raw compare result. A rejected compare maps to `{ ok: false }`
 * with the gap's honest detail as the reason (never a silent empty diff).
 */
export function mapCompareResult(raw: RawCompareResult): CompareView {
  if (!raw.ok) {
    return { ok: false, reason: raw.gap?.detail ?? 'compare failed' };
  }
  const changed: CompareChangeView[] = (raw.changed ?? []).map((c) => ({
    key: c.key,
    kind: c.a.kind,
    label: entryLabel(c.a),
    a: entryDetail(c.a),
    b: entryDetail(c.b),
  }));
  return {
    ok: true,
    a: { ref: raw.a!.ref, tip: raw.a!.tip, rows: raw.a!.rows },
    b: { ref: raw.b!.ref, tip: raw.b!.tip, rows: raw.b!.rows },
    ancestor: raw.ancestor ?? null,
    changed,
    onlyA: (raw.onlyA ?? []).map((o) => toEntry(o.key, o.value)),
    onlyB: (raw.onlyB ?? []).map((o) => toEntry(o.key, o.value)),
  };
}
