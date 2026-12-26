/**
 * WHAT A LIVE SESSION SHOWS WHERE IT STANDS, under the keys of a record and each as one text, so that a test can hold a record
 * against it. The session's answers are its own: nothing in this file goes through the rules of a record.
 */
import { stateAt } from 'foottrace';
import { encodingKey, linkKey, proseKey, selectionKey } from '../branches/keys.js';
import { foldStateAt } from '../branches/index.js';
import type { PredicateClause } from '../data/index.js';
import type { CommitRecord } from '../log/index.js';
import { effectiveColumnsOf } from '../session/runtime/read/columns.js';
import { columnsGoneAt, derivedAt, derivedTablesAt, filledTablesAt, tablesGoneAt } from '../session/runtime/read/derived.js';
import { resolveEncodings } from '../session/runtime/read/encodings.js';
import { currentGraph } from '../session/runtime/read/graph.js';
import { holdsView } from '../session/runtime/read/views.js';
import type { LiveSession } from '../session/runtime/state.js';
import { columnKey, sessionRecord, tableKey, type RecordEntry, type SessionRecord, type StartEntry } from './index.js';
import type { Heard, RandomSession, Session } from './sessions.coverage.helpers.js';

/** Every table that a random session can have. */
export const TABLES = ['nodes', 'edges', 'made', 'cutA', 'cutB'];

const live = (session: Session): LiveSession => session as unknown as LiveSession;

/** Does the session have this chart, or this layer of one? The dashboard and a note are no chart, and their words are about the default table. */
export const isHere = ({ session }: Pick<RandomSession, 'session'>, viewId: string): boolean => viewId === 'dashboard' || viewId.startsWith('note:') || holdsView(live(session), viewId);

/** One text for a value, whatever the order of its parts. */
export function textOf(value: unknown): string {
  return JSON.stringify(value, (_, held: unknown) => (typeof held === 'object' && held !== null && !Array.isArray(held) ? Object.fromEntries(Object.entries(held).sort(([a], [b]) => (a < b ? -1 : 1))) : held)) ?? 'nothing';
}

/** A pick as one text. A commit holds it as `value`, an engine is asked with its parts by name. */
export function pickText(clause: { readonly kind: string; readonly field?: string; readonly fields?: readonly string[]; readonly value?: unknown }): string {
  const { kind, field, fields, value } = clause;
  const parts = { ...clause, ...(typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {}) } as { readonly values?: unknown; readonly exclude?: boolean; readonly ids?: unknown };
  if (kind === 'match') return textOf({ kind, field, values: parts.values, exclude: parts.exclude === true });
  if (kind === 'neighbourhood') return textOf({ kind, fields, ids: parts.ids });
  return textOf(kind === 'cell' ? { kind, fields, value } : { kind, field, value });
}

const pickAt = (clause: Parameters<typeof pickText>[0], commitId: string | undefined): string => `${pickText(clause)} by ${commitId}`;

/** Everything the session shows where it stands: picks, axes, words, links, and the columns and tables that steps made. */
export function shownBy(session: Session): ReadonlyMap<string, string> {
  const at = live(session);
  const shown = new Map<string, string>();
  for (const [viewId, clause] of at.activeFilters) shown.set(selectionKey(viewId), pickAt(clause, at.activeFilterCommits.get(viewId)));
  for (const [viewId, axes] of at.activeEncodings) for (const [channel, field] of Object.entries(axes)) shown.set(encodingKey(viewId, channel), field);
  for (const [viewId, slots] of at.activeProse) for (const [slot, record] of slots) shown.set(proseKey(viewId, slot), textOf(record));
  for (const [viewId, slots] of at.activeProposals) for (const [slot, { proposal, ...value }] of slots) shown.set(proseKey(viewId, `${slot}:proposal`), textOf(value.status === 'open' ? value : { ...value, proposal }));
  for (const { id, origin, response, mapping } of currentGraph(at).edges) if (origin !== 'default') shown.set(linkKey(id), textOf({ response, mapping }));
  for (const table of session.tablesAt()) for (const { name, commitId } of derivedAt(at, table).values()) shown.set(columnKey(table, name), commitId);
  for (const { name, commitId } of [...derivedTablesAt(at).values(), ...filledTablesAt(at).values()]) shown.set(tableKey(name), commitId);
  return shown;
}

/** A column that a link brings to an axis of a chart, from the axis of another one. */
export interface Brought {
  readonly column: string;
  readonly edge: string;
  readonly from: string;
  readonly fromChannel: string;
}
/** The columns on the axes of a chart: its own, those that links bring it, and what it shows. Its own rules may turn down one that a link brings, and then it shows its own. */
export interface Axes {
  readonly own: Readonly<Record<string, string>>;
  readonly brought: ReadonlyMap<string, Brought>;
  readonly shown: Readonly<Record<string, string>>;
}

/** …as the session resolves them where it stands. A layer has only its own. */
export async function axesOf(session: Session, viewId: string): Promise<Axes> {
  const at = live(session);
  const [own, table] = [at.viewEncodings(viewId), at.defaultTable];
  const columns = await effectiveColumnsOf(at, table);
  const its = 'rejected' in columns ? undefined : resolveEncodings(at, at.runtime.encoding.facetsOf(table, columns)).get(viewId);
  if (its === undefined) return { own, brought: new Map(), shown: own };
  const { edges } = currentGraph(at);
  const taken = Object.entries(its.followed).map(([channel, { edge, from, sourceChannel }]) => [channel, { column: its.bindings[channel]!, edge, from, fromChannel: sourceChannel }] as const);
  const turnedDown = Object.entries(its.refused).map(([channel, { edge, field: column }]) => {
    const { source: from, channels } = edges.find(({ id }) => id === edge)!;
    return [channel, { column, edge, from, fromChannel: channels!.filter((pair) => pair.to === channel && at.viewEncodings(from)[pair.from] === column).at(-1)!.from }] as const;
  });
  return { own, brought: new Map([...taken, ...turnedDown]), shown: its.bindings };
}

/** The columns and tables that a session lost when it was opened, by their keys: it says so itself, in `notMade`. */
export function lostBy(session: Session): ReadonlySet<string> {
  const tables = [...tablesGoneAt(live(session)).keys()];
  return new Set([...tables.map(tableKey), ...TABLES.flatMap((table) => [...columnsGoneAt(live(session), table).keys()].map((name) => columnKey(table, name)))]);
}

/** A table without rows shows a session no columns, and then it leaves every pick on that table out. No commit says so. */
export async function showsNoColumns(session: Session, table: string): Promise<boolean> {
  const shown = await effectiveColumnsOf(live(session), table);
  return 'rejected' in shown || shown.length === 0;
}

type State = Readonly<Record<string, RecordEntry | StartEntry | undefined>>;

/** What stands after a step of a record (`-1` is before the first), read by foottrace. */
export const stateAfter = ({ record }: SessionRecord, step: number): State => (step < 0 ? (record.initialState as State) : (stateAt(record, step).state as State));

/** The same as {@link shownBy}, from what stands in a record. */
export function heldIn(state: State): ReadonlyMap<string, string> {
  const held = new Map<string, string>();
  for (const [key, entry] of Object.entries(state)) {
    if (entry === undefined || entry.kind === 'analysis') continue; // a session has no one place that shows the last run of a calculation
    held.set(
      key,
      entry.kind === 'selection' ? pickAt(entry.clause, (entry as { readonly commitId?: string }).commitId)
      : entry.kind === 'encoding' ? entry.field
      : entry.kind === 'prose' ? textOf(entry.record)
      : entry.kind === 'link' ? textOf({ response: entry.link.response, mapping: entry.link.mapping })
      : (entry as { readonly commitId: string }).commitId,
    );
  }
  return held;
}

/** The keys under which two of these hold something else. */
export const differing = (one: ReadonlyMap<string, string>, other: ReadonlyMap<string, string>): readonly string[] => [...new Set([...one.keys(), ...other.keys()])].filter((key) => one.get(key) !== other.get(key));

/** What the library's own fold of the log holds at a commit, laid over the start values of a record. That fold does not know the definition, so a step that no session counts is a note to it. */
export function foldedOver({ record }: SessionRecord, { session, uncounted }: RandomSession, commitId: string): State {
  const log = session.log.records.map((commit) => (uncounted.has(commit.id) ? { ...commit, viewId: 'annotation:nobody' } : commit));
  return { ...(record.initialState as State), ...Object.fromEntries(foldStateAt(log, commitId)) };
}

/** The picks that the engines were asked with, each once, without the marks of the steps in the names of columns. */
export function picksHeard(heard: Heard, table?: string): ReadonlySet<string> {
  const nameOf = (physical: string): string => physical.split('@')[0]!;
  const spoken = (clause: PredicateClause): string => {
    const { field, fields } = clause as { readonly field?: string; readonly fields?: readonly string[] };
    return pickText({ ...clause, ...(field === undefined ? {} : { field: nameOf(field) }), ...(fields === undefined ? {} : { fields: fields.map(nameOf) }) });
  };
  return new Set(heard.filter((one) => table === undefined || nameOf(one.table) === table).flatMap(({ clauses }) => clauses.map(spoken)));
}

/** The columns and tables of those questions that a step had made, each as its key and that step, from the names the engines use (`k1@s3`). */
export function madeHeard(heard: Heard): ReadonlyMap<string, string> {
  const made = new Map<string, string>();
  for (const { table, clauses } of heard) {
    const [name, by] = table.split('@') as [string, string?];
    if (by !== undefined) made.set(tableKey(name), by);
    for (const clause of clauses) {
      const { field, fields = [field!] } = clause as { readonly field?: string; readonly fields?: readonly string[] };
      for (const [column, maker] of fields.map((one) => one.split('@') as [string, string?])) if (maker !== undefined) made.set(columnKey(name, column), maker);
    }
  }
  return made;
}

/** One step of a session, with the record of a path that it is on. */
export interface StepOfSession {
  readonly commit: CommitRecord;
  readonly made: SessionRecord;
  /** Where it is on that path, and what the record calls it. */
  readonly at: number;
  readonly id: string;
}

/** Every step of every path of a session, each once. */
export function stepsOf({ def, session }: Pick<RandomSession, 'def' | 'session'>, recordOf = sessionRecord): readonly StepOfSession[] {
  const log = session.log.records;
  const commits = new Map(log.map((commit) => [commit.id, commit]));
  const parents = new Set(log.map(({ parent }) => parent));
  const steps = new Map<string, StepOfSession>();
  for (const { id: tip } of log.filter(({ id }) => !parents.has(id))) {
    const made = recordOf({ def, log }, { to: tip });
    for (const [at, { runtimeStageId: id }] of made.record.commitLog.entries()) {
      const commitId = made.commitOf.get(id)!;
      if (!steps.has(commitId)) steps.set(commitId, { commit: commits.get(commitId)!, made, at, id });
    }
  }
  return [...steps.values()];
}
