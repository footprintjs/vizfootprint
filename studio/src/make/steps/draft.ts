import type { MakeReading, MakeColumn, MakeAnalysis, MakeDraft, MakeChartKind, MakeView, MakeAbsence } from '../types.js';
import { describeTable, parseCSV, nameRecord } from 'vizfootprint/data';
import { MAKE_ANALYSIS_ID, MAKE_CHART_KINDS, MAKE_ENCODING_RULES } from './options.js';
import type { BuiltinAnalysisDecl, DashboardDef } from 'vizfootprint/def';

// ── step 1: bring data ──────────────────────────────────────────────────────

/** What reading the pasted text produced: the description, or every reason there is nothing to describe. */
export type TableReading = { readonly ok: true; readonly reading: MakeReading } | { readonly ok: false; readonly refusals: readonly string[] };

/**
 * Read the CSV and say what is in it — `describeTable`'s answer, with the four
 * things that are not a table refused in a sentence first.
 *
 * The sniffed types come back untouched and are the SEED of step two, never its
 * answer: a description is what the data says, a declaration is what the person
 * says, and this wizard never lets the first stand in for the second.
 */
export function readTable(csv: string): TableReading {
  if (csv.trim().length === 0) return { ok: false, refusals: ['there is nothing to read yet — paste a CSV, or choose a file'] };
  const described = describeTable(csv);
  const refusals: string[] = [];
  // No "this has no columns" arm: a CSV's first line is its header, and text
  // with no first line is text with nothing in it, which the check above already
  // said. What CAN go wrong is a header cell with nothing in it.
  if (described.rows === 0) refusals.push('this CSV has a header and no rows — there is nothing to describe, and nothing to draw');
  // WHY the parser's header and not the description's columns: a repeated header cell is a fact about
  // the TEXT, and the parser collapses it into ONE row key — so `describeTable` names it once, which
  // is the truth about the table and would leave this door with nothing to refuse.
  const seen = new Set<string>();
  for (const name of parseCSV(csv).header) {
    if (name.trim().length === 0) refusals.push('one of the header\u2019s columns has no name — a column nobody can name is a column nobody can bind');
    else if (seen.has(name)) refusals.push(`the column "${name}" is in the header twice — a column is named once, or the two of them cannot be told apart`);
    seen.add(name);
  }
  if (refusals.length > 0) return { ok: false, refusals };
  return { ok: true, reading: described };
}

/** The columns a fresh reading seeds: the sniffed type, and nothing else — no role, because nobody has said one. */
export function seedColumns(reading: MakeReading): readonly MakeColumn[] {
  return reading.columns.map((c) => (c.type === 'unknown' ? { name: c.name } : { name: c.name, type: c.type }));
}

/**
 * What each column READ as, kept beside what the person then DECLARED, so a
 * screen can print both. `{}` before anything has been read — a column with no
 * entry simply says nothing, which is true.
 */
export function sniffedTypes(reading: MakeReading | null): Readonly<Record<string, string>> {
  if (reading === null) return {};
  return Object.fromEntries(reading.columns.map((c) => [c.name, c.type]));
}

/**
 * One column's declaration with its empty slots REMOVED.
 *
 * A `<select>` set back to "not said" hands back `''`, and a label typed and
 * then deleted is `''` too. Neither is a declaration: an empty string in a
 * def's `role` is a refusal from the validator about the empty string, where
 * an ABSENT role is the wizard's own refusal naming the column — which is the
 * sentence a person can act on.
 */
export function declaredColumn(column: MakeColumn): MakeColumn {
  return {
    name: column.name,
    ...(column.type === undefined ? {} : { type: column.type }),
    ...(column.role === undefined ? {} : { role: column.role }),
    ...(column.scale === undefined ? {} : { scale: column.scale }),
    ...(column.label === undefined || column.label.length === 0 ? {} : { label: column.label }),
  };
}

/**
 * The analysis picker's raw strings as the def's builtin RECORD, or `null` when
 * no analysis was chosen.
 *
 * An option left blank is left OUT rather than sent as an empty string, for the
 * reason above: the library's refusal for a MISSING option names the analysis
 * that needed it, and its refusal for an empty one would be about the empty
 * string. The two numeric options are the only ones this file knows by name,
 * and it knows them because a `<input type="number">` hands back text.
 */
export function analysisOf(kind: string, options: Readonly<Record<string, string>>): MakeAnalysis | null {
  if (kind === '') return null;
  const decl: Record<string, unknown> = { builtin: kind };
  for (const [key, value] of Object.entries(options)) {
    if (value === '') continue;
    decl[key] = key === 'k' || key === 'minPoints' ? Number(value) : value;
  }
  return { id: MAKE_ANALYSIS_ID, decl: decl as unknown as BuiltinAnalysisDecl };
}

// ── the assembler ───────────────────────────────────────────────────────────

/**
 * The column declarations a def carries: the absence column is left out, because its role is DERIVED from the vocabulary.
 * Keyed by column name in a record with no prototype (`vizfootprint/data` · `nameRecord`), so a column named
 * `__proto__` keeps its declaration as an ordinary key.
 */
function columnDecls(draft: MakeDraft): Record<string, Record<string, string>> {
  const out = nameRecord<Record<string, string>>();
  for (const column of draft.columns) {
    if (draft.absence !== null && draft.absence.field === column.name) continue;
    const decl: Record<string, string> = {};
    if (column.type !== undefined) decl['type'] = column.type;
    if (column.role !== undefined) decl['role'] = column.role;
    if (column.scale !== undefined) decl['scale'] = column.scale;
    if (column.label !== undefined && column.label.trim().length > 0) decl['label'] = column.label;
    if (Object.keys(decl).length > 0) out[column.name] = decl;
  }
  return out;
}

/** The dashboard's declared words — a slot per sentence the person actually wrote, and no entry at all when they wrote none. */
function proseDecl(draft: MakeDraft): DashboardDef['prose'] {
  const slots: Record<string, unknown> = {};
  const by = { kind: 'human' as const, by: 'the person who made this desk' };
  if (draft.title.trim().length > 0) slots['title'] = { text: draft.title.trim(), author: by, levels: ['construction'] };
  if (draft.caption.trim().length > 0) slots['caption'] = { text: draft.caption.trim(), author: by, levels: ['construction'] };
  if (Object.keys(slots).length === 0) return undefined;
  return [{ viewId: 'dashboard', slots: slots as never }];
}

/**
 * THE DRAFT BECOMES A DEFINITION — the one place that happens, and the reason
 * every judgement above can be honest.
 *
 * What comes out is DATA all the way down: the rows ride as CSV text, the
 * analysis rides as the def's builtin record, the words ride as declared prose.
 * `JSON.parse(JSON.stringify(assembleDef(draft)))` is the same definition, which
 * is what lets a published page carry its own.
 */
export function assembleDef(draft: MakeDraft): DashboardDef {
  const columns = columnDecls(draft);
  const prose = proseDecl(draft);
  const surfaces = draft.views
    .filter((v) => MAKE_CHART_KINDS[v.chartKind].channels.length > 0)
    .map((v) => ({ viewId: v.id, chartKind: v.chartKind, channels: [...MAKE_CHART_KINDS[v.chartKind].channels], initial: { ...v.bindings } }));
  return {
    data: {
      [draft.table]: {
        csv: draft.csv,
        ...(draft.absence === null ? {} : { absence: { field: draft.absence.field, states: [...draft.absence.states] } }),
        ...(Object.keys(columns).length === 0 ? {} : { columns }),
      },
    },
    actors: Object.fromEntries(draft.views.map((v) => [v.id, { actor: 'user' as const, ...(v.label.trim().length === 0 ? {} : { label: v.label.trim() }) }])),
    // the wizard's own requirement rides on the definition, so a `reencode` against the made dashboard
    // is judged by the same door the picker was (`MAKE_ENCODING_RULES`)
    encodingRules: MAKE_ENCODING_RULES,
    // A view with no channels declares NO encoding surface, which is what the
    // library means by one: `channels` may not be empty, and a table binds
    // nothing. (The NNDSS demo's sheet is the same shape — an actor with no
    // encodings entry.) `reencode` against it is then an honest refusal rather
    // than a guess at a channel vocabulary it never had.
    ...(surfaces.length === 0 ? {} : { encodings: surfaces }),
    ...(draft.analysis === null ? {} : { analyses: { [draft.analysis.id]: draft.analysis.decl } }),
    ...(prose === undefined ? {} : { prose }),
    defaultTable: draft.table,
  };
}

/** A fresh view of a kind, named for the person and bound to nothing. */
export function newView(kind: MakeChartKind, index: number): MakeView {
  return { id: `${kind}${String(index)}`, label: '', chartKind: kind, bindings: {} };
}

/** The absence vocabulary as a person types it — a comma-separated list, trimmed, empties dropped. Never de-duplicated: repeating a state is the library's refusal to make, not this file's. */
export function parseStates(text: string): readonly string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** The absence declaration a field and a typed vocabulary make, or `null` when no column was named. */
export function absenceOf(field: string, states: string): MakeAbsence | null {
  return field.length === 0 ? null : { field, states: parseStates(states) };
}
