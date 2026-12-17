import type { AbsenceDecl } from '../types.js';
import { isObject } from '../record.js';
import type { FacetSource } from '../../encoding/index.js';
import { absenceContradictionOf } from '../../data/absenceContradiction.js';
import { silenceOfDecl } from '../../data/silence.js';

/**
 * The absence fields a well-formed `absence` names, for the column-declaration
 * check. Plural since silence belongs to a COLUMN: a list declaration has one
 * state column per entry, and each of them owes its role `absence`. A malformed
 * entry contributes nothing (it is already refused).
 */
export function absenceFieldsOf(src: Record<string, unknown>): readonly string[] {
  return wellFormedEntriesOf(src.absence).map((entry) => entry.field);
}

/** The `carries` list of a well-formed vocabulary — the states that hold a number anyway; absent when malformed, which is already a problem of its own. */
function carriesOf(a: Record<string, unknown>): { readonly carries?: readonly string[] } {
  const c = a.carries;
  return Array.isArray(c) && c.every((x) => typeof x === 'string') ? { carries: c as readonly string[] } : {};
}

/** The `governs` list of a well-formed entry — the value columns it speaks for; absent when malformed or unstated ("every other column"). */
function governsOf(a: Record<string, unknown>): { readonly governs?: readonly string[] } {
  const g = a.governs;
  return Array.isArray(g) && g.every((x) => typeof x === 'string') ? { governs: g as readonly string[] } : {};
}

/** The `arithmetic` word of a well-formed entry — carried only when it is one of the two words (a third is already a problem). */
function arithmeticOf(a: Record<string, unknown>): { readonly arithmetic?: 'present-only' | 'carried' } {
  const w = a.arithmetic;
  return w === 'present-only' || w === 'carried' ? { arithmetic: w } : {};
}

/**
 * A well-formed anchor word — the definition's own `present` or `unknown` — as
 * a non-empty string, or undefined when it is unstated OR malformed (malformed
 * is already a problem of its own, and the port then falls back to the default).
 */
function anchorWordOf(a: Record<string, unknown>, key: 'present' | 'unknown'): string | undefined {
  const w = a[key];
  return typeof w === 'string' && w.length > 0 ? w : undefined;
}

/** The two anchor keys of a well-formed entry — carried only when the definition named them (the adapter defaults the rest). */
function anchorsOf(a: Record<string, unknown>): { readonly present?: string; readonly unknown?: string } {
  const present = anchorWordOf(a, 'present');
  const unknown = anchorWordOf(a, 'unknown');
  return { ...(present === undefined ? {} : { present }), ...(unknown === undefined ? {} : { unknown }) };
}

/** One entry as a declaration, or undefined when it is malformed (already a problem of its own). */
function wellFormedEntryOf(a: unknown): AbsenceDecl | undefined {
  if (!isObject(a) || typeof a.field !== 'string' || !Array.isArray(a.states) || !a.states.every((x) => typeof x === 'string')) return undefined;
  return { field: a.field, states: a.states as string[], ...anchorsOf(a), ...carriesOf(a), ...governsOf(a), ...arithmeticOf(a) };
}

/**
 * Every well-formed entry of an `absence` declaration, bare or a list — the
 * shape the port's adapter takes (`../../data/silence.ts` · `silenceOfDecl`), so
 * this door and every reader beneath it read one declaration one way.
 */
function wellFormedEntriesOf(a: unknown): readonly AbsenceDecl[] {
  const raw = Array.isArray(a) ? (a as readonly unknown[]) : a === undefined ? [] : [a];
  return raw.map(wellFormedEntryOf).filter((entry): entry is AbsenceDecl => entry !== undefined);
}

/** The `{ columns, absence }` a facet resolver may read — only the well-formed parts (a malformed part is already a problem). */
export function facetSourceOf(src: Record<string, unknown> | undefined): FacetSource {
  if (src === undefined) return {};
  const absence = wellFormedEntriesOf(src.absence);
  const columns = isObject(src.columns) && Object.values(src.columns).every(isObject) ? (src.columns as FacetSource['columns']) : undefined;
  return { ...(absence.length > 0 ? { absence } : {}), ...(columns !== undefined ? { columns } : {}) };
}

/**
 * A table that CONTRADICTS ITSELF is refused here, once: a row its absence
 * column calls silent whose declared MEASURE holds a number
 * (`../../data/absenceContradiction.ts`). Only inline rows can be judged at this
 * door — a CSV or a source is read at build — and only declared measures are
 * values; a table declaring neither an absence vocabulary nor a measure says
 * nothing this check can hold it to.
 */
export function judgeAbsenceKept(rows: readonly unknown[], source: FacetSource, where: string, problems: string[]): void {
  if (source.absence === undefined) return;
  const measures = Object.entries(source.columns ?? {}).filter(([, decl]) => decl.role === 'measure').map(([name]) => name);
  if (measures.length === 0) return;
  // The reading, not the declaration: each measure is judged against the entry that governs IT, so a
  // table whose radius is silent while its mass is present is no longer refused for holding both.
  const refusal = absenceContradictionOf(rows, silenceOfDecl(source.absence), measures, where);
  if (refusal !== undefined) problems.push(refusal);
}
