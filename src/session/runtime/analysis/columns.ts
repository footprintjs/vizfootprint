import type { Placing } from '../../rowPlacement.js';
import type { ColumnsOutput } from '../../../analysis/index.js';
import { canNameSlot, derivedColumnName, isRejection, cellOf } from '../../../data/index.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { landedColumnProblems, landedMeaning } from '../../../encoding/index.js';
import { messageOf } from '../../gapLedger.js';
import { judgeSource } from '../../names/decide.js';
import type { RuntimeSnapshot } from 'footprintjs';
import type { GapRow } from '../../types.js';
import type { LiveSession } from '../state.js';
import { physicalTableOf } from '../read/derived.js';
import { providerOf } from '../read/providers.js';
import { declaredColumnsOf } from '../read/columns.js';
import { gapCodeFor } from './context.js';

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
 */
export async function writeColumns(session: LiveSession,
  analysisId: string,
  out: ColumnsOutput,
  snapshot: RuntimeSnapshot | undefined,
  commitId: string,
  op: 'declareAnalysis' | 'replay',
  analysis: RegisteredAnalysis | undefined = session.analysis(analysisId),
  takenAsAgent = false,
  placing?: Placing,
): Promise<{ materialized: string[]; slots: ReadonlyMap<string, string>; gap?: GapRow }> {
  const materialized: string[] = [];
  const slots = new Map<string, string>();
  let gap: GapRow | undefined;
  const provider = providerOf(session, out.table);
  // JUDGE FIRST (../../../session/README.md): which names on this table are the
  // MAP's — declared source data — decides, before a single value moves,
  // which of this analysis's columns are allowed to land at all. A store
  // column the derived registry does not know is declared.
  const declared = await declaredColumnsOf(session, out.table);
  if (!provider) {
    // a source refusal in the analysis's own taxonomy: no view is involved, and a declared column's
    // agent must be able to tell a source it cannot reach from a tree it can repair
    gap = session.gapLedger.file(gapCodeFor(session, analysisId, 'source', analysis), op, `no provider for table "${out.table}"`, out.table);
  } else if (!canNameSlot(commitId)) {
    // an id a replayed log brought in, carrying the slot grammar's own reserved marker: two
    // acts could not be told apart in the store, so nothing is written (`../../../data/derivedColumns.ts`)
    gap = session.gapLedger.file('guard-failed', op, `analysis "${analysisId}" ran at commit "${commitId}", whose id cannot name a column slot — its columns were not written`, out.table);
  } else if ('rejected' in declared) {
    // the engine could not say which columns are the map's, so nothing may
    // be written over them — refusing is the only honest direction
    gap = session.gapLedger.file(gapCodeFor(session, analysisId, 'source', analysis), op, `analysis "${analysisId}" produced columns, but table "${out.table}" could not say which columns are its own: ${declared.rejected}`, out.table);
  } else {
    // What the def says about the columns of the table being landed on — the OTHER speaker, read
    // once for the whole output. Undefined for a table with no `columns` map, and for a derived
    // table (there is no def entry to contradict).
    const defColumns = session.runtime.def.data[out.table]?.columns;
    for (const name of Object.keys(out.columns)) {
      // THE ACT'S OWN DECLARATION, judged before a value moves — the vocabulary it used, and
      // whether the def also claims this column. One owner per column and the act owns the one
      // it lands (`../../../encoding/facets.ts` · `meaningOf`), so two speakers is refused exactly as
      // the collision below is: named, filed, and this column alone does not land.
      const problems = landedColumnProblems(out.columns[name], `analysis "${analysisId}" lands column "${name}" on table "${out.table}"`, name, defColumns === undefined ? undefined : (cellOf(defColumns, name) as (typeof defColumns)[string] | undefined));
      if (problems.length > 0) {
        gap = session.gapLedger.file(gapCodeFor(session, analysisId, 'invalid', analysis), op, problems.join(' '), name);
        continue;
      }
      const values = snapshot?.sharedState[name];
      if (!Array.isArray(values)) {
        gap = session.gapLedger.file('guard-failed', op, `analysis "${analysisId}" produced no values for column "${name}"`, name);
        continue;
      }
      // A DERIVED column may never take a DECLARED column's name. Source
      // data is the map: it is not the trace's to edit, and overwriting it
      // would destroy real values for every branch and every session on this
      // dashboard, with no commit recording the destruction. A refusal, not
      // a merge — and judged here, before anything is written.
      const slot = derivedColumnName(name, commitId);
      // THE SOURCE LAW, decided by the name rule's one function (`../../names/decide.ts` · `judgeSource`)
      const collision = declared.has(name) ? name : declared.has(slot) ? slot : undefined;
      const sourceRefused = judgeSource(analysisId, { kind: 'column', name, table: out.table }, collision, declared, takenAsAgent);
      if (sourceRefused !== undefined) {
        gap = session.gapLedger.file(gapCodeFor(session, analysisId, 'invalid', analysis), op, sourceRefused, name);
        continue;
      }
      // OUTBOUND, and after the declaring commit already landed: writing a
      // column back into the data space reaches a provider (a wasm engine,
      // an HTTP backend), which may reject — handled below — or THROW. A
      // throw used to escape `declareAnalysis` entirely, leaving the commit
      // on the trace, the head moved, the FDR alpha spent, and the caller
      // holding an exception for an analysis that had really happened. It
      // is a typed gap now, and the run's other columns still get their
      // turn: the answer says exactly which column did not land.
      let landed: Awaited<ReturnType<typeof provider.materializeColumn>>;
      try {
        // run over ANOTHER table: each value goes to the row with its key, never to the row at its position (`../../rowPlacement.ts`)
        landed = await provider.materializeColumn(physicalTableOf(session, out.table), slot, placing === undefined ? values : placing.place(values));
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
