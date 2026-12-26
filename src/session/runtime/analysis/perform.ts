import type { Cause } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import { approvalOf, type Approved } from '../../approvedAct.js';
import { NO_RELATED_ROWS, type RelatedRows } from '../../../analysis/index.js';
import { engineHere, loadEngine } from '../../../analysis/engine/index.js';
import { recordedScalarKey } from '../../../analysis/scalarProvenance/index.js';
import { judgeAnalysisReads } from '../../../def/relations.js';
import { isPValue, ledgerRowToRecord, TEST_ANALOG_FIELD, type FdrStep, type TestAct } from '../../../fdr/index.js';
import type { Row } from '../../../data/index.js';
import { tableFilledBy } from '../../../def/actFilled.js';
import { deepFreeze } from '../../../detach/index.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { PublicationScope } from '../../publicationScope.js';
import type { LandedName } from '../../names/rule.js';
import { stampCause } from '../../stampCause.js';
import { ANALYSIS_FIELD, type AnalysisAct } from '../../namespaces.js';
import type { ReadRefusal } from '../../viewReadTypes.js';
import { ANALYSIS_VIEW_PREFIX } from '../../../branches/index.js';
import type { AnalysisCommit, DeclareAnalysisOptions, GapCode, GapRow } from '../../types.js';
import type { LiveSession } from '../state.js';
import { type WhyProvenance, EMPTY_SLOTS } from './record.js';
import { type ActGate, unknownAnalysis } from './contract.js';
import { offerStamp, movedSince, movedFrom } from '../changes/guards.js';
import { relationsAt } from '../read/providers.js';
import { placementFor } from './placement.js';
import { dataStampFor } from '../read/versions.js';
import { nextId } from '../changes/id.js';
import { effectiveColumnsOf, relatedColumnsOf } from '../read/columns.js';
import { heldRows } from './heldRows.js';
import { givenRows, type RowsTold } from './givenRows.js';
import { withColumns } from './handedRows.js';
import { resolveAnalysisInput, resolveRelatedRows } from './rows.js';
import { analysisOver, gapCodeFor } from './context.js';
import { columnsToLand, writeColumns } from './columns.js';
import { nothingLands } from './landing.js';
import { writeTable, writeFilledTable, aggregateOf } from './tables.js';
import { noteAnalysisProvenance } from './provenance.js';

/**
 * The act itself, over the analysis it runs. `gate` is the name rule's part
 * of it: `rowsRead` once its rows are read, `admit` synchronously before its
 * commit (a refusal, or what its commit records), and `confirm` with the
 * commit that landed. The names its commit lands are noted as being written
 * until its writes settle, however they settle (`../../names/ledger.ts`).
 *
 * `columns`: the act carries a step whose rows had these columns only
 * (`./carriedStep.ts`), so it runs over the table's rows with no others.
 */
export async function performAnalysis(session: LiveSession,
  id: string,
  opts: DeclareAnalysisOptions,
  agentCall: AgentCallIdentity | undefined,
  approved: Approved | undefined,
  publication: PublicationScope,
  analysis: RegisteredAnalysis | undefined,
  gate: ActGate,
  columns?: readonly string[],
): Promise<AnalysisCommit> {
  const releases: (() => void)[] = [];
  try {
    return await performGated(session, id, opts, agentCall, approved, publication, analysis, gate, releases, columns);
  } finally {
    for (const release of releases) release();
    gate.ended?.();
  }
}

export async function performGated(session: LiveSession,
  id: string,
  opts: DeclareAnalysisOptions,
  agentCall: AgentCallIdentity | undefined,
  approved: Approved | undefined,
  publication: PublicationScope,
  declared: RegisteredAnalysis | undefined,
  gate: ActGate,
  releases: (() => void)[],
  columns: readonly string[] | undefined,
): Promise<AnalysisCommit> {
  if (!declared) throw unknownAnalysis(id);
  const given = heldRows(opts.input, declared); // the rows the call brought, before the act waits
  // THE ENGINE, BEFORE ANYTHING IS ASKED OF THE TABLE (`../../../analysis/engine/`). The first act of a page waits here
  // for it to load. A refresh may take a column away meanwhile, so the columns are judged and the rows are read after
  // that wait, one right after the other as ever. A later act waits for nothing.
  if (!engineHere()) await loadEngine();

  const table = opts.table ?? session.defaultTable;
  // the same record; where it names no table, it keeps the absence vocabulary of the rows it is about to read
  const analysis = analysisOver(session, declared, table);
  /** Nothing happened, and here is the sentence — the shape every refusal below answers with. */
  const refused = (gap: GapRow): AnalysisCommit => ({
    analysisId: id,
    kind: analysis.kind,
    result: { ok: false, reason: 'degenerate-fit', n: 0, fitDegenerate: true },
    gap,
  });
  /**
   * The rows could not be READ. When an ENGINE refused them the act was never
   * performed and nothing is known about the data — that is UNAVAILABLE, a
   * third outcome, and calling it a degenerate fit was a claim about rows
   * nobody ever saw. With no engine to refuse (no provider at all) there is
   * nothing to say about the data, and the judge's shape is the honest one.
   */
  const couldNotRead = (read: ReadRefusal, code: GapCode): AnalysisCommit => {
    const gap = session.gapLedger.file(code, 'declareAnalysis', read.rejected, id);
    return read.rejection === undefined
      ? refused(gap)
      : { analysisId: id, kind: analysis.kind, result: { ok: false, reason: 'unavailable', rejection: read.rejection }, gap };
  };
  // THE PERMISSION, FIRST OF ALL (../../README.md, law 1; ../../../def/README.md law 6).
  // An analysis that reads a table BESIDE the one it runs over may do so only
  // where a declared relation joins the two. This is the cheapest judge on the
  // door — declaration against declaration, no row and no backend — so it is
  // asked before the columns are even fetched.
  const reads = analysis.def.reads ?? [];
  // AT THE CURSOR: a table an act cut is a table, and the edge it minted back
  // to its parent is a permission — on the branch that cut it, and nowhere else.
  const notPermitted = judgeAnalysisReads(id, table, reads, session.tablesAt(), relationsAt(session));
  if (notPermitted.length > 0) {
    return refused(session.gapLedger.file('guard-failed', 'declareAnalysis', notPermitted.join('; '), id));
  }
  // JUDGE NEXT (../../README.md, law 1). An analysis that wants to be judged
  // against the table it reads is asked here, before a row is touched and
  // before a commit exists: the columns visible AT THE CURSOR, so a formula
  // over a column an earlier act derived is judged against what that act
  // actually left there (law 5). Almost every analysis declines this hook
  // and pays nothing for it.
  // …and one that reads a table BESIDE it may ask the same about each of those
  // (`judgeRelated`): the relation permits the read, and says nothing of what the
  // columns over there can be asked.
  const { def } = analysis;
  /** The answer that ends the act: the columns of `judged` could not be read, or its judge has something to say. */
  const endedBy = <C>(judged: string, columns: readonly C[] | ReadRefusal, judge: (columns: readonly C[]) => readonly string[]): AnalysisCommit | undefined => {
    if ('rejected' in columns) {
      return couldNotRead({ ...columns, rejected: `analysis "${id}" could not be judged against table "${judged}": ${columns.rejected}` }, gapCodeFor(session, id, 'source', analysis));
    }
    const problems = judge(columns);
    return problems.length === 0 ? undefined : refused(session.gapLedger.file(gapCodeFor(session, id, 'invalid', analysis), 'declareAnalysis', problems.join('; '), id));
  };
  if (def.judgeTable) {
    const ended = endedBy(table, await effectiveColumnsOf(session, table), (columns) => def.judgeTable!(table, columns));
    if (ended !== undefined) return ended;
  }
  if (def.judgeRelated) {
    for (const beside of reads) {
      const ended = endedBy(beside, await relatedColumnsOf(session, beside), (columns) => def.judgeRelated!(beside, columns));
      if (ended !== undefined) return ended;
    }
  }
  // Resolve input (R11 / the demo's own split: columns-channel over the full
  // table, everything else over the selection). A backend rejection is filed
  // as a typed gap and short-circuits — never silently masked as empty (R14).
  let input: readonly Row[];
  let related: RelatedRows = NO_RELATED_ROWS;
  /** The commits of the picks those rows were read under. Which ones shaped rows that the call brought, nobody can say (`./givenRows.ts`). */
  let picks: readonly string[];
  if (given !== undefined) {
    if (analysis.def.requiresCompleteInput) return refused(session.gapLedger.file('guard-failed', 'declareAnalysis', 'This analysis requires the complete native selection; explicit input cannot vouch for it', id));
    input = given;
    // WHY the related tables are still read: `reads` is a promise about the
    // ACT, not about where the own rows came from. A caller that brings its
    // own rows has not said the edges do not exist — and an analysis handed
    // `{}` for a table it declared would lay out an edgeless graph and call
    // it a success. Half an input is not an input (R14).
    const beside = await resolveRelatedRows(session, reads);
    if ('rejected' in beside) return couldNotRead(beside, 'needs-backend-data');
    ({ related, picks } = beside);
  } else {
    const resolved = await resolveAnalysisInput(session, analysis.def.produces === 'columns', table, reads, analysis.def.requiresCompleteInput);
    if ('rejected' in resolved) return couldNotRead(resolved, gapCodeFor(session, id, 'source', analysis));
    ({ rows: input, related, picks } = resolved);
    if (columns !== undefined) input = withColumns(input, columns);
  }
  // what the rows bound, before the analysis runs (an agent's keyed column: one value per row at most)
  const rowsRefusal = gate.rowsRead?.(input);
  if (rowsRefusal !== undefined) return refused(session.gapLedger.file('guard-failed', 'declareAnalysis', rowsRefusal, id));

  const baseCause: Cause = opts.cause ?? { requestedBy: opts.as ?? session.defaultActor, computedBy: 'system' };
  const stamped = stampCause(baseCause, 'analyze', opts.as); // computedBy FORCED to 'system' (R1)

  /** The declaration a derived TABLE is minted from — present exactly for an aggregate ({@link aggregateOf}). */
  const aggregate = aggregateOf(session, analysis);
  /** …and the DECLARED table this act fills, when the def says it fills one ({@link writeFilledTable}). */
  const fills = tableFilledBy(session.runtime.def, id);
  let hypothesis: AnalysisCommit['hypothesis'];
  let fdrStep: FdrStep | undefined;
  /** The row as the test's own commit will carry it; empty until a test has been stepped. */
  let rowOnTheCommit: { readonly ledgerRow?: FdrStep } = {};
  // THE SINK JUDGES AND HOLDS; THE BUDGET IS SPENT AFTER THE RUN.
  //
  // The sink is called from inside the analysis, while code this library did
  // not write is still running. It used to step the error budget right there,
  // so anything that happened next was too late to matter: a module that
  // reported a result and then threw had spent a step with no commit behind
  // it, and one that reported twice had spent two steps for one commit.
  //
  // So the sink only judges what it is handed and keeps ONE result:
  //  - a value that is not a p-value is refused (`defineAnalysis` already
  //    refuses its own judge's; a hand-written module is not built by it,
  //    and a `NaN` would spend budget on a number that can never reject);
  //  - a second result is refused — one declared test, one result.
  // A refusal is thrown from the sink and thrown again after the run, so a
  // module that swallows it cannot land the act as an ordinary analysis. The
  // stepper is stepped once, below, only when the run came back with a result.
  let sinkRefusal: Error | undefined;
  const refuse = (why: string): never => {
    sinkRefusal ??= new Error(`vizfootprint: analysis "${id}" ${why}`);
    throw sinkRefusal;
  };
  /** Asked after the run, for an act whose call brought its rows: what does its commit say of them? */
  const askRows = given === undefined ? undefined : givenRows(session, { id, analysis, table, rows: given, related, leavesTable: aggregate !== undefined || fills !== undefined });
  const run = await analysis.run(input, {
    related,
    timestamp: ++session.testClock,
    sink: (h) => {
      // only a declared test lands a test commit; a result from anything else would spend a
      // step the log has no record of, and a replay of that log would stand looser than this session
      if (analysis.kind !== 'test') refuse(`reported a test result, but is declared as "${analysis.kind}", not as a test`);
      if (hypothesis !== undefined) refuse('reported a second test result — one declared test has one result');
      if (!isPValue(h.pValue)) refuse(`reported the p-value ${String(h.pValue)} — a p-value is a finite number in [0,1]`);
      hypothesis = h;
    },
  });
  if (sinkRefusal !== undefined) throw sinkRefusal;

  // R14: a degenerate result lands NOTHING (no commit) and spends NO wealth
  // (the sink never fired) — the honest flag is the whole answer.
  if (!run.result.ok) {
    return { analysisId: id, kind: analysis.kind, result: run.result };
  }
  // the names this act would land (`../../names/`): the run produced them; an agent's act is judged on
  // them at its commit, and from its commit until its writes settle they are noted as being written
  const output = run.result.output;
  // WHERE ITS VALUES LAND, judged after the run and before anything lands: over another table they
  // are placed by row key or the act is refused — never written by position (`placementFor`)
  const pending = placementFor(session, id, table, input, output, given !== undefined || columns !== undefined);
  const placing = pending instanceof Promise ? await pending : pending;
  if (placing !== undefined && 'refusal' in placing) return refused(session.gapLedger.file(gapCodeFor(session, id, 'invalid', analysis), 'declareAnalysis', placing.refusal, id));
  if (placing !== undefined && 'rejected' in placing) return couldNotRead(placing, gapCodeFor(session, id, 'source', analysis));
  /** …and the record says so: the table the values landed on and what did not meet a row, present only when it is not the table they were computed over. */
  const landsOn = placing === undefined || placing.placement.landsOn === table ? {} : { landsOn: placing.placement.landsOn, missing: placing.placement.missing, unplaced: placing.placement.unplaced };
  const lands: LandedName[] =
    output.as === 'columns'
      ? Object.keys(output.columns).map((name) => ({ kind: 'column', name, table: output.table }))
      : output.as === 'table' && aggregate !== undefined
        ? [{ kind: 'table', name: output.name, table: output.name }]
        : output.as === 'table' && fills !== undefined
          ? [{ kind: 'table', name: fills, table: fills }]
          : [];
  // MAY NOTHING IT COMPUTED LAND (`./landing.ts`)? Asked here, where the engine can still be asked, and answered below, once
  // everything that could refuse the act before it has spoken. A test that reported its result left that behind: it stays an act
  const asked = hypothesis === undefined ? nothingLands(session, { analysisId: id, analysis, output, snapshot: run.snapshot, reads: table, takenAsAgent: gate.agent, cuts: aggregate !== undefined, fills }) : [];
  const barred = asked instanceof Promise ? await asked : asked;
  // …and the commit of an act over rows that a replay would not read from the table says what they were (`AnalysisAct.rows`)
  const telling: RowsTold | Promise<RowsTold> = askRows === undefined || barred.length > 0 ? { ...(columns === undefined ? {} : { rows: { columns } }), picks: [] } : askRows({ output, snapshot: run.snapshot, placing });
  const { picks: ownPicks, ...brought } = telling instanceof Promise ? await telling : telling;
  // …and one of code says which columns it lands, as no record says it (`AnalysisAct.lands`)
  const named = analysis.record === undefined && output.as === 'columns' ? { lands: columnsToLand(session, { analysisId: id, out: output, snapshot: run.snapshot, analysis, takenAsAgent: gate.agent }) } : {};
  // an approval's position is judged again here, with nothing awaited before the commit and before the budget is
  // spent: the reads and the run above may have let another act land (`positionGuard` says the same of every door)
  const shownAt = approved?.asOf;
  if (shownAt !== undefined && shownAt !== offerStamp(session)) {
    return refused(session.gapLedger.file('stale-offer', 'declareAnalysis', movedSince(session, shownAt), id));
  }
  // …and so is the position the act read its rows at (`heldGuard`): no column, no budget, no commit lands elsewhere
  const movedUnder = movedFrom(session, publication.readAt);
  if (movedUnder !== undefined) return refused(session.gapLedger.file('stale-offer', 'declareAnalysis', movedUnder, id));
  // THE NAME RULE'S LAST WORD, with no await between it and the commit (`../../names/decide.ts`)
  const admitted = gate.admit(lands);
  if ('refusal' in admitted) return refused(session.gapLedger.file('guard-failed', 'declareAnalysis', admitted.refusal, id));
  // an act that would leave nothing behind is refused, in the sentence of each thing it could not leave: no step stands for it
  if (barred.length > 0) return refused(barred.map(({ code, detail, target }) => session.gapLedger.file(code, 'declareAnalysis', detail, target)).at(-1)!);

  // the test produced a result and nothing refused it: spend the budget now, exactly once
  if (hypothesis !== undefined) {
    fdrStep = session.fdrStepper.step(hypothesis);
    // frozen where it LANDS, like a commit and like a gap row: an audit row
    // is finished the moment it is written, and `ledger()` copies the list
    // but shares the rows
    session._ledger.push(deepFreeze(fdrStep));
    rowOnTheCommit = ledgerRowToRecord(fdrStep);
  }

  // Land ONE cause-tagged provenance commit for the invocation.
  const analysisViewId = `${ANALYSIS_VIEW_PREFIX}${id}`; // single-sourced wire prefix (BR-1)
  let landField = ANALYSIS_FIELD;
  // THE ACT, in enough detail to perform it again: the id, the TABLE IT READ,
  // and — when the analysis is one that CAN be written down — its own
  // declaration. The slot used to carry the id alone, which the `viewId`
  // already said; then the table, without which a replay had to guess which
  // rows an act ran over. The declaration is the last piece: an analysis
  // built from a builtin record is data all the way down, so a log holding
  // one is enough to perform it again with nothing registered first. A module
  // carries none, because a function cannot ride. See {@link AnalysisAct}.
  const declaration = {
    ...(analysis.record !== undefined ? { def: analysis.record } : {}),
    ...(admitted.declares ? {} : { declares: false as const }),
    ...(admitted.adopts ? { adopts: true as const } : {}),
    ...(admitted.supersedes.length > 0 ? { supersedes: admitted.supersedes } : {}),
  };
  const dataStamp = dataStampFor(session, table);
  const act = { id, table, ...landsOn, ...brought, ...named, ...declaration } satisfies AnalysisAct;
  let landValue: unknown = act;
  if (analysis.kind === 'test' && hypothesis) {
    // The L1-native test emission: a point commit on the reserved 'pValue'
    // field (fromLog re-derives it; R6 holds — brushes never land here). The
    // slot carries the ACT and the p-value together: this lane's value used
    // to be the bare number, which named neither the analysis nor the table
    // it read — so a test that ALSO writes columns could not be replayed.
    landField = TEST_ANALOG_FIELD;
    // …and the ROW IT GOT, computed just above: the one thing a replay cannot
    // otherwise know is what this test was judged against where it was made.
    landValue = { ...act, pValue: hypothesis.pValue, ...rowOnTheCommit } satisfies TestAct;
  }
  const { record } = publication.commit({
    ...(agentCall !== undefined ? { agentCall } : {}),
    ...approvalOf(approved),
    id: nextId(session),
    parent: session._cursor, // R8 branch-on-act: declaring from a past cursor branches first, then lands
    ...(opts.correlationId !== undefined ? { correlationId: opts.correlationId } : {}),
    // WHICH DATA THIS ACT WAS TRUE OF — the table it READ, when that is not the
    // session's default. The session's own hook answers for the default table,
    // which is a different table's version for an act over another one; an
    // aggregate stamped that way would claim a version its rows never came from.
    ...(dataStamp === undefined ? {} : { data: dataStamp }),
    viewId: analysisViewId,
    actorMeta: { actor: 'system' },
    kind: 'point',
    field: landField,
    value: landValue,
    cause: stamped,
  });
  // the act brought its own declaration: it takes force now that its commit landed, before anything is told
  gate.confirm(record.id);
  if (declared.record === undefined) session.ranCode.set(record.id, declared); // its commit cannot carry code
  // …and the names it lands are held from this commit on, while their values are written
  if (lands.length > 0) releases.push(session.names.landing(id, lands));
  session.landed(record);

  // R11: a columns-channel output materializes back into the data space so it
  // re-enters as ordinary, filterable columns.
  let materialized: string[] | undefined;
  /** logical name → the store slot this act landed it in, for the provenance keys below. */
  let slots: ReadonlyMap<string, string> = EMPTY_SLOTS;
  let gap: AnalysisCommit['gap'];
  if (run.result.output.as === 'columns') {
    const written = await writeColumns(session, id, run.result.output, run.snapshot, record.id, 'declareAnalysis', analysis, gate.agent, placing);
    materialized = written.materialized;
    slots = written.slots;
    gap = written.gap;
  } else if (run.result.output.as === 'table' && aggregate !== undefined) {
    // …and a table-channel output lands the same way, one level out: an
    // aggregate re-enters the data space as an ordinary, readable table.
    gap = writeTable(session, id, run.result.output, aggregate, table, record.id, 'declareAnalysis', analysis, gate.agent);
  } else if (run.result.output.as === 'table' && fills !== undefined) {
    // …or into the DECLARED table the def says this act fills, which re-enters
    // nothing: it was already a table, with its own columns, key and relations.
    // The aggregate is asked FIRST and keeps precedence — its record rides the
    // commit and mints its own table, which is what a replay rebuilds from. A
    // def can never reach this line with both (the def door refuses an
    // aggregate in `filledBy`); a session-local override that registers one
    // lands what its own record says, exactly as it always did.
    gap = writeFilledTable(session, id, run.result.output, fills, table, record.id, 'declareAnalysis', analysis);
  }

  // ── L6 provenance capture (collect during the run, never post-process) ──────
  // `why()` names the picks that the reads above were made under, and no other
  // pick in force (`./rows.ts`). A columns transform reads its own table whole,
  // so a pick there is not among them; a table read BESIDE it was read under
  // its own clauses, so the brush that shaped it is a causal input. Rows that the
  // call brought are named with the table's picks where they were the table's, or gave its answer.
  const baseProv: WhyProvenance = {
    analysisId: id,
    declaringCommitId: record.id,
    inputSelectionCommitIds: [...new Set([...ownPicks, ...picks])],
    ...(run.snapshot ? { snapshot: run.snapshot } : {}),
    ...(opts.correlationId !== undefined ? { correlationId: opts.correlationId } : {}),
    ...(fdrStep ? { fdrStep } : {}),
  };
  if (output.as === 'columns') {
    session.noteColumnProvenance(slots, baseProv);
    // A `kind:'test'` analysis is a HYPOTHESIS whichever channel it produced
    // on. `why({kind:'hypothesis'})` names it by its analysis id, and the
    // columns channel must not be the reason that question has no answer —
    // the test really ran, and its ledger row is right there in `baseProv`.
    if (analysis.kind === 'test') noteAnalysisProvenance(session, id, baseProv);
  } else if (output.as === 'scalar') {
    const kernelKey = recordedScalarKey(run.snapshot, output);
    noteAnalysisProvenance(session, id, { ...baseProv, ...(kernelKey !== undefined ? { kernelKey } : {}) });
  } else {
    // table / geometry — indexed for `why({kind:'hypothesis'})`; no scalar key
    // (kernel tier reports `kernel-key-unresolved`, honestly).
    noteAnalysisProvenance(session, id, baseProv);
  }

  return {
    analysisId: id,
    kind: analysis.kind,
    result: run.result,
    commit: record,
    ...(hypothesis ? { hypothesis } : {}),
    ...(fdrStep ? { fdrStep } : {}),
    ...(materialized ? { materialized } : {}),
    ...(placing !== undefined ? { placement: placing.placement } : {}),
    ...(gap ? { gap } : {}),
  };
}
