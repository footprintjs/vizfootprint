import type { Placing } from '../../rowPlacement.js';
import type { ColumnsOutput } from '../../../analysis/index.js';
import { canNameSlot, derivedColumnName, isRejection, cellOf, type DataProvider } from '../../../data/index.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { landedColumnProblems, landedMeaning } from '../../../encoding/index.js';
import { messageOf } from '../../gapLedger.js';
import { judgeSource } from '../../names/decide.js';
import type { RunTrace } from '../../../why/types.js';
import type { GapCode, GapRow } from '../../types.js';
import type { LiveSession } from '../state.js';
import { physicalTableOf } from '../read/derived.js';
import { providerOf } from '../read/providers.js';
import { declaredColumnsOf, ownColumnsOf } from '../read/columns.js';
import { gapCodeFor } from './context.js';

/** Why something an act computed may not land, as the gap it is filed as. */
export interface LandingRefusal {
  readonly code: GapCode;
  readonly detail: string;
  readonly target: string;
}

/** The table an act's columns are for and whose act it is: what the judges of its table and of its names read. */
export interface NamesLanding {
  readonly analysisId: string;
  readonly out: Pick<ColumnsOutput, 'table'>;
  readonly analysis: RegisteredAnalysis | undefined;
  readonly takenAsAgent: boolean;
  /** The act's commit. Absent before there is one, and what depends on it is then judged only as it is written. */
  readonly commitId?: string;
  /** The table the act read. Absent once the act is on the log: its record cannot be written again ({@link unnamedClause}). */
  readonly reads?: string;
}

/** …and the columns it computed: what the judge of a column reads beside them. */
export interface ColumnsLanding extends NamesLanding {
  readonly out: ColumnsOutput;
  readonly trace: RunTrace | undefined;
}

/**
 * What the refusal of an act adds over a table nobody provides, where its record never named
 * that table: the columns are for its kind's own (`data` for a formula), which a dashboard
 * need not have. It says which table the act read, because the same act lands once the record
 * names that one. Empty for a record that names a table, and for a module.
 */
function unnamedClause({ analysisId, out, analysis, reads }: NamesLanding): string {
  const record = analysis?.record as { readonly table?: string } | undefined;
  if (reads === undefined || record === undefined || record.table !== undefined) return '';
  return ` — the record of analysis "${analysisId}" names no table, so its columns are for "${out.table}"; this act read "${reads}": name that table in the record`;
}

/**
 * Who answers for the table the columns land on: its engine, and the names that are
 * the table's OWN — or why NOT ONE of the columns may be written.
 */
function landsOnto(session: LiveSession, landing: NamesLanding, provider: DataProvider | undefined, own: ReadonlySet<string> | { readonly rejected: string }): { readonly provider: DataProvider; readonly own: ReadonlySet<string> } | { readonly refusal: LandingRefusal } {
  const { analysisId, out, analysis, commitId } = landing;
  // a source refusal in the analysis's own taxonomy: no view is involved, and a declared column's
  // agent must be able to tell a source it cannot reach from a tree it can repair
  const source = (detail: string) => ({ refusal: { code: gapCodeFor(session, analysisId, 'source', analysis), detail, target: out.table } });
  if (!provider) return source(`no provider for table "${out.table}"${unnamedClause(landing)}`);
  // an id a replayed log brought in, carrying the slot grammar's own reserved marker: two
  // acts could not be told apart in the store, so nothing is written (`../../../data/derivedColumns.ts`)
  if (commitId !== undefined && !canNameSlot(commitId)) {
    return { refusal: { code: 'guard-failed', detail: `analysis "${analysisId}" ran at commit "${commitId}", whose id cannot name a column slot — its columns were not written`, target: out.table } };
  }
  // the engine could not say which columns are the map's, so nothing may
  // be written over them — refusing is the only honest direction
  if ('rejected' in own) return source(`analysis "${analysisId}" produced columns, but table "${out.table}" could not say which columns are its own: ${own.rejected}`);
  // an engine that DECLARES it takes no new column is believed, not tried: read after its answer
  // above, because one that is still starting declares nothing it will stand by (`../../../def/wasmStartup.ts`)
  if (provider.capabilities.canMaterialize === false) return source(`analysis "${analysisId}" produced columns, but the engine of table "${out.table}" (${provider.engine}) takes no new column (canMaterialize: false). Declare engine "memory" for "${out.table}", or bring the column with its data.`);
  return { provider, own };
}

/** Why no column of this NAME may be written, or `undefined` where one may: its name and its table decide, never its values. */
function nameRefusal(session: LiveSession, landing: NamesLanding, name: string, own: ReadonlySet<string>): LandingRefusal | undefined {
  const { analysisId, out, analysis, takenAsAgent, commitId } = landing;
  // A DERIVED column may never take a DECLARED column's name. Source data is the map: it is not
  // the trace's to edit, and overwriting it would destroy real values for every branch and every
  // session on this dashboard, with no commit recording the destruction. A refusal, not a merge.
  const slot = commitId === undefined ? undefined : derivedColumnName(name, commitId);
  const collision = own.has(name) ? name : slot !== undefined && own.has(slot) ? slot : undefined;
  // THE SOURCE LAW, decided by the name rule's one function (`../../names/decide.ts` · `judgeSource`)
  const refused = judgeSource(analysisId, { kind: 'column', name, table: out.table }, collision, own, takenAsAgent);
  return refused === undefined ? undefined : { code: gapCodeFor(session, analysisId, 'invalid', analysis), detail: refused, target: name };
}

/** Why ONE of the columns may not be written, or `undefined` where it may: judged before a value moves. */
function columnRefusal(session: LiveSession, landing: ColumnsLanding, name: string, own: ReadonlySet<string>): LandingRefusal | undefined {
  const { analysisId, out, trace, analysis } = landing;
  // THE ACT'S OWN DECLARATION — the vocabulary it used, and whether the def also claims this
  // column. One owner per column and the act owns the one it lands (`../../../encoding/facets.ts` ·
  // `meaningOf`), so two speakers is refused exactly as the collision below is: named, filed, and
  // this column alone does not land. The def says nothing of a table with no `columns` map, nor of
  // a derived one (there is no def entry to contradict).
  const defColumns = session.runtime.def.data[out.table]?.columns;
  const problems = landedColumnProblems(out.columns[name], `analysis "${analysisId}" lands column "${name}" on table "${out.table}"`, name, defColumns === undefined ? undefined : (cellOf(defColumns, name) as (typeof defColumns)[string] | undefined));
  if (problems.length > 0) return { code: gapCodeFor(session, analysisId, 'invalid', analysis), detail: problems.join(' '), target: name };
  if (!Array.isArray(trace?.state[name])) return { code: 'guard-failed', detail: `analysis "${analysisId}" produced no values for column "${name}"`, target: name };
  return nameRefusal(session, landing, name, own);
}

/** What becomes of the columns of an act: the ones that land, and why each of the others does not. */
export interface Landing {
  readonly columns: readonly string[];
  readonly refusals: readonly LandingRefusal[];
}

/** The names that are a table's own, or why its engine does not say them. */
type OwnNames = ReadonlySet<string> | { readonly rejected: string };

/** `names`, each by `judge`. Where the table takes no new column at all, that is said once and no column lands. */
function landingOf(session: LiveSession, landing: NamesLanding, names: readonly string[], own: OwnNames, judge: (name: string, own: ReadonlySet<string>) => LandingRefusal | undefined): Landing {
  const onto = landsOnto(session, landing, providerOf(session, landing.out.table), own);
  if ('refusal' in onto) return { columns: [], refusals: [onto.refusal] };
  const refused = names.map((name) => judge(name, onto.own));
  return { columns: names.filter((_, i) => refused[i] === undefined), refusals: refused.filter((one) => one !== undefined) };
}

/**
 * `judge` on the names that are the table's own. The ones on record answer at once where they keep no column off it, so that
 * such an act is not kept waiting. They may be older than the table, so its engine is asked before one is.
 */
function onItsOwnNames(session: LiveSession, table: string, judge: (own: OwnNames) => Landing): Landing | Promise<Landing> {
  const known = ownColumnsOf(session, table);
  const atOnce = known === undefined ? undefined : judge(known);
  return atOnce?.refusals.length === 0 ? atOnce : declaredColumnsOf(session, table).then(judge);
}

/**
 * WHICH COLUMNS OF AN ANSWER LAND: the ones with values, in words that this library takes, and under no name that the table
 * has itself. Asked before the act's commit, which names them where its record does not (`../../namespaces.ts` ·
 * `AnalysisAct.lands`). {@link writeColumns} writes these and no others: a column that the commit does not name would be one
 * that nobody was asked about, and that a replay does not make.
 */
export function columnsLanding(session: LiveSession, landing: ColumnsLanding): Landing | Promise<Landing> {
  return onItsOwnNames(session, landing.out.table, (own) => columnsOnto(session, landing, own));
}

/**
 * …for an act of old, whose commit should name its columns and does not: by the names on record alone. Its engine is asked
 * once, by {@link writeColumns}, and what it refuses then is a gap. Asked here too, an engine that fails now and answers
 * then would lose a column without a word.
 */
export function columnsOnRecord(session: LiveSession, landing: ColumnsLanding): Landing {
  return columnsOnto(session, landing, ownColumnsOf(session, landing.out.table) ?? new Set());
}

/** All the columns of an answer, on a table with these names of its own. */
function columnsOnto(session: LiveSession, landing: ColumnsLanding, own: OwnNames): Landing {
  return landingOf(session, landing, Object.keys(landing.out.columns), own, (name, its) => columnRefusal(session, landing, name, its));
}

/**
 * Its twin before a value is computed: of the table alone, and of `names`, the ones known by then. An engine that does not
 * answer now says nothing, as it may answer by the time that the act lands: the names on record stand in.
 */
export async function namesLanding(session: LiveSession, landing: NamesLanding, names: readonly string[]): Promise<Landing> {
  const { table } = landing.out;
  const judge = (own: OwnNames): Landing => landingOf(session, landing, names, own, (name, its) => nameRefusal(session, landing, name, its));
  return onItsOwnNames(session, table, (own) => {
    if (!('rejected' in own) || providerOf(session, table) === undefined) return judge(own);
    return { ...judge(ownColumnsOf(session, table) ?? new Set()), refusals: [] };
  });
}

/**
 * THE ONE OWNER of the derived-column write: judge which names this table's
 * MAP already holds, then land one slot per column under the act that made
 * it. R11 — a columns-channel output re-enters the data space as ordinary,
 * filterable columns.
 *
 * Two callers, one rule. `declareAnalysis` performs an act for the first
 * time; `replay` re-performs one the log already records (the log carries
 * that an analysis ran, never the values it wrote — see `../../../data/README.md`).
 * They differ only in the `op` a gap carries, which is why the rule lives
 * here rather than twice: a second copy would agree until the day the judge
 * changed, and then a replayed dashboard would be governed by the older one.
 *
 * `commitId` is the act, and it is the whole point: the slot is
 * `<name>@<commitId>`, so two branches computing `risk` are two arrays and a
 * replay — which keeps every id — rebuilds each into the slot it had.
 *
 * `takes`: what lands, as it was decided before the commit ({@link columnsLanding}), or what the commit of a replayed act
 * says. NOTHING ELSE IS WRITTEN, also where the table has lost a column of its own since: nobody was asked about that name.
 */
export async function writeColumns(session: LiveSession,
  landing: ColumnsLanding & { readonly commitId: string },
  op: 'declareAnalysis' | 'replay',
  takes: Landing,
  placing?: Placing,
): Promise<{ materialized: string[]; slots: ReadonlyMap<string, string>; gap?: GapRow }> {
  const materialized: string[] = [];
  const slots = new Map<string, string>();
  let gap: GapRow | undefined;
  const refuse = ({ code, detail, target }: LandingRefusal): GapRow => session.gapLedger.file(code, op, detail, target);
  const { analysisId, out, trace, commitId } = landing;
  const provider = providerOf(session, out.table);
  // JUDGE FIRST (../../../session/README.md): which names on this table are the
  // MAP's — declared source data — decides, before a single value moves,
  // which of this analysis's columns are allowed to land at all. A store
  // column the derived registry does not know is declared.
  const onto = landsOnto(session, landing, provider, await declaredColumnsOf(session, out.table));
  if ('refusal' in onto) {
    gap = refuse(onto.refusal);
  } else {
    for (const name of Object.keys(out.columns)) {
      const refused = columnRefusal(session, landing, name, onto.own);
      if (refused !== undefined) {
        gap = refuse(refused);
        continue;
      }
      if (!takes.columns.includes(name)) {
        const kept = takes.refusals.find(({ target }) => target === name) ?? takes.refusals[0];
        if (kept !== undefined) gap = refuse(kept);
        continue;
      }
      const slot = derivedColumnName(name, commitId);
      const values = trace!.state[name] as readonly unknown[]; // an array: `columnRefusal` refuses a column with no values
      // OUTBOUND, and after the declaring commit already landed: writing a
      // column back into the data space reaches a provider (a wasm engine,
      // an HTTP backend), which may reject — handled below — or THROW. A
      // throw used to escape `declareAnalysis` entirely, leaving the commit
      // on the trace, the head moved, the FDR alpha spent, and the caller
      // holding an exception for an analysis that had really happened. It
      // is a typed gap now, and the run's other columns still get their
      // turn: the answer says exactly which column did not land.
      let landed: Awaited<ReturnType<DataProvider['materializeColumn']>>;
      try {
        // run over ANOTHER table: each value goes to the row with its key, never to the row at its position (`../../rowPlacement.ts`)
        landed = await onto.provider.materializeColumn(physicalTableOf(session, out.table), slot, placing === undefined ? values : placing.place(values));
      } catch (error) {
        gap = session.gapLedger.file('effect-failed', op, `analysis "${analysisId}" ran, but writing column "${name}" back into table "${out.table}" threw: ${messageOf(error)}`, name);
        continue;
      }
      if (isRejection(landed)) {
        const code = landed.reason === 'not-implemented' || landed.reason === 'no-backend-connection' || landed.reason === 'backend-busy' ? 'needs-backend-data' : 'guard-failed';
        /* v8 ignore next -- every provider's materializeColumn() rejection (memory/wasm/server, src/data/*Provider.ts) always supplies a `detail`; the `landed.reason` fallback is unreachable via the public API */
        gap = session.gapLedger.file(code, op, landed.detail ?? landed.reason, name);
      } else {
        // The slot is the act's; the NAME is what everything else speaks. Registered against the
        // table SLOT the values went into, never the logical name: a later act that re-cuts that
        // name is a different table, and this column is not one of its columns.
        // …and WHAT THE ACT SAID IT WAS, beside the act that said it. Absent when the act said
        // nothing beyond its type, so a registry row for every act written before an act could
        // speak is byte-for-byte the row it always was (`../../../data/derivedColumns.ts`).
        const landed = landedMeaning(out.columns[name]!);
        session.runtime.derived.record({ table: physicalTableOf(session, out.table), name, physical: slot, commitId, ...(landed !== undefined ? { landed } : {}) });
        slots.set(name, slot);
        materialized.push(name);
      }
    }
  }
  return { materialized, slots, ...(gap ? { gap } : {}) };
}
