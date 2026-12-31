import { COMMIT_ID_PREFIX, raiseMinted } from '../../../def/recordIds.js';
import { CauseSelectionSession, parseCommitLog, type CommitRecord } from '../../../log/index.js';
import { placementDisagreement, rewrittenPlacement, type RewrittenPlacement } from '../../rowPlacement.js';
import { replayInput } from '../../../log/log.js';
import { tableFilledBy } from '../../../def/filledBy.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { messageOf } from '../../gapLedger.js';
import { columnsNamed } from '../../names/landed.js';
import { ReplayNames } from '../../names/replay.js';
import { analysisActOf, columnsOfRows } from '../../namespaces.js';
import { ANALYSIS_VIEW_PREFIX } from '../../../branches/index.js';
import type { GapCode, NotMadeAct, ReplayResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { type WhyProvenance, EMPTY_SLOTS } from '../analysis/record.js';
import { withPublication } from '../changes/publication.js';
import { seekTo } from '../navigation/move.js';
import { replayRefusal, actToReperform, type ToPerform } from './intent.js';
import { CutTables } from './cutTables.js';
import { stepLanded } from './stepLanded.js';
import { carryErrorBudget } from './errorBudget.js';
import { markNotMade, notBroughtStepWords, otherColumnsWords, readsNotMade, readsNotMadeWords, rowsGivenWords, type MissingRead } from './notMade.js';
import { placementFor } from '../analysis/placement.js';
import { foldEveryLanding } from '../relations/fold.js';
import { withColumns } from '../analysis/handedRows.js';
import { resolveAnalysisInput } from '../analysis/rows.js';
import { columnsToLand, writeColumns } from '../analysis/columns.js';
import { writeTable, writeFilledTable } from '../analysis/tables.js';
import { analysisOver } from '../analysis/context.js';
import { nameWorld } from '../analysis/nameWorld.js';
import { noteAnalysisProvenance } from '../analysis/provenance.js';

export async function replay(session: LiveSession, log: readonly CommitRecord[] | string): Promise<ReplayResult> {
  // ── JUDGE — all of it, while nothing has moved ────────────────────────────
  // This session's own state first: it is the one refusal that does not
  // depend on the payload at all, so a caller replaying into a used session
  // reads why rather than reading about their log.
  if (session.log.records.length > 0) {
    return replayRefusal(session,
      `this session already holds ${session.log.records.length} commit${session.log.records.length === 1 ? '' : 's'} — a replay is a beginning, not a merge; open a fresh session and replay into that`,
    );
  }
  let payload: unknown = log;
  if (typeof log === 'string') {
    try {
      payload = JSON.parse(log);
    } catch (error) {
      return replayRefusal(session, `the log is not JSON: ${messageOf(error)}`);
    }
  }
  // The door back in (`../../../log/README.md`, Law 1 ③): shape, duplicate ids,
  // every parent present, no cycles — stopping at the FIRST bad record, so
  // the sentence names one commit rather than a wall of text.
  const parsed = parseCommitLog(payload);
  if (!parsed.ok) return replayRefusal(session, parsed.problems.join('; '));
  const records = parsed.records;

  // A DRY RUN is the rest of the judge. Landing a record can still throw for
  // reasons no parser judges — a `clientViewIds` naming a view no earlier
  // commit registered, two commits claiming one viewId with different actor
  // metadata, a value the selection port refuses to mint — and the apply
  // phase MAY NOT FAIL PARTWAY (`../../README.md`, law 1) with no rollback
  // anywhere. So every clause is built once against a scratch log that starts
  // exactly as empty as ours, and only then for real. It costs a second pass;
  // enumerating those throws instead would cost a copy of L1's rules that
  // drifts the day one of them changes.
  const inputs = records.map(replayInput);
  // WHY the scratch stays on the built-in whatever port the session holds: both ports give one
  // verdict per spec (the shared judge, pinned by the adapter's parity tests), and a dry run
  // must never touch the live engine
  const scratch = new CauseSelectionSession();
  /** commit id → what to perform again, for exactly the acts this replay must re-perform. */
  const acts = new Map<string, ToPerform>();
  /** commit id → the record that the act's own commit carries, built. */
  const declared = new Map<string, RegisteredAnalysis>();
  /** commit id → this session's own analysis, or that it has none, for each act whose commit carries no record. */
  const own = new Map<string, RegisteredAnalysis | undefined>();
  const cuts = new CutTables();
  // WHAT THE LOG SAYS ABOUT NAMES is read from the log, not judged again (`../../names/replay.ts`): only
  // an `adopts` or a `supersedes` the log itself contradicts refuses the replay
  const replayNames = new ReplayNames(nameWorld(session).declarations());
  for (const [index, rec] of records.entries()) {
    const input = inputs[index]!;
    try {
      scratch.commit(input);
    } catch (error) {
      return replayRefusal(session, `commit #${index} "${input.id}" cannot be landed: ${messageOf(error)}`);
    }
    // AND every act this replay will have to RE-PERFORM must be performable,
    // judged here with the rest of the judge and never after landing. A gap
    // would be too late: the session would be left holding an act it could
    // not do — which is the shape of defect this door exists to remove.
    const act = actToReperform(session, rec, cuts);
    if (act !== undefined && 'unperformable' in act) {
      return replayRefusal(session, `commit #${index} "${rec.id}" cannot be re-performed: ${act.unperformable}`);
    }
    cuts.step(rec.id, rec.parent, act?.performs?.cut?.name);
    const said = analysisActOf(rec.value);
    if (rec.viewId.startsWith(ANALYSIS_VIEW_PREFIX)) {
      const analysisId = rec.viewId.slice(ANALYSIS_VIEW_PREFIX.length);
      if (act?.module === undefined) own.set(rec.id, session.analysis(analysisId));
      const value = rec.value as { readonly declares?: unknown; readonly adopts?: unknown; readonly supersedes?: unknown } | null | undefined;
      const named = replayNames.step({
        commitId: rec.id,
        parent: rec.parent,
        analysisId,
        actor: rec.cause.requestedBy,
        record: act?.module?.record,
        columns: columnsNamed(said),
        declaredBy: said?.declaredBy,
        carried: rec.cause.replayedFrom !== undefined,
        declares: value?.declares,
        adopts: value?.adopts,
        supersedes: value?.supersedes,
      });
      if (named !== undefined) return replayRefusal(session, `commit #${index} "${rec.id}" ${named}`);
    } else replayNames.pass(rec.id, rec.parent);
    if (act === undefined) continue;
    // WHY the module rides beside the table: an id declared twice on one log is
    // two acts with two declarations, and each is re-performed with ITS OWN —
    // a re-performance that read the tip's registration would rebuild the
    // earlier act's column from the later formula, under the earlier
    // provenance, and look exactly like a correct answer.
    if (act.performs !== undefined) acts.set(rec.id, act.performs);
    if (act.module !== undefined) declared.set(rec.id, act.module);
  }
  const gapsBefore = session.gapLedger.size;

  const completed = await withPublication(session, 'replay', async (publication) => {
    // ── APPLY — assignment only; the dry run proved none of it can throw ──────
    // A number a landed record already names is spent, exactly as it is for a
    // restored bookmark (`../../../log/README.md`, Law 2): without this a fresh
    // dashboard would happily mint `s3` again and the replayed `s3` would start
    // meaning two acts.
    raiseMinted(COMMIT_ID_PREFIX, records.map((r) => r.id), session.runtime.commitIds);
    // A replay STAMPS NOTHING. `stampData` says which data version an act was
    // true of at the moment it happened; a record that carries one replays it
    // verbatim, and a record that carries none never made that claim — writing
    // today's version onto it would be the replay inventing provenance.
    // …nor today's EXTENT: a record that holds none was true of no extent it can be read at.
    const [stamp, stampExtents] = [session.log.stampData, session.log.stampExtents];
    session.log.stampData = session.log.stampExtents = undefined;
    try {
      for (const input of inputs) {
        const { record } = publication.commit(input);
        session.landed(record);
      }
    } finally {
      [session.log.stampData, session.log.stampExtents] = [stamp, stampExtents];
    }
    // Every record that the log leaves in force, registered before anything is
    // re-performed — assignment only, over modules the judge already built. A
    // log holding record-declared analyses therefore needs nothing registered
    // on this session first; one holding module-declared ones still does, and
    // says so in the gap below. An id declared twice stands for the last word,
    // as on a walk, and for this session's own analysis where code came after it.
    // Where it has none, the id is still that of whoever declared the code.
    for (const { id, commitId } of replayNames.lastDeclared()) {
      const module = declared.get(commitId);
      if (module !== undefined) session.localAnalyses.set(id, module);
      session.localDeclaredBy.set(id, commitId);
    }
    // …and who declared what each act ran: the names it landed answer for that one
    for (const [commitId, declarer] of replayNames.declarers) if (declarer !== undefined) session.stepDeclaredBy.set(commitId, declarer);
    // …and what each act without a record ran, for whoever carries its step on (`../analysis/carriedStep.ts`)
    for (const [commitId, analysis] of own) if (analysis !== undefined) session.ranCode.set(commitId, { analysis, here: false });
    // THE ERROR BUDGET COMES WITH THE LOG. Every test the log holds was made,
    // and each one spent budget where it was made. No test is run again here
    // and nothing new is spent: the recorded results are fed through this
    // session's stepper in the order they arrived, so the session, in the
    // dashboard that made the log, stands where the one that made it stood. It used to start at the full budget
    // instead, which meant saving and replaying handed out a fresh one — the
    // one thing an online error budget must never do.
    // (After the registrations above: a carried row is named by its analysis's
    // own declaration, exactly as the row the walk wrote was.)
    const carried = carryErrorBudget(session, records);
    // Where `landed` left both pointers — the same place a walk of these acts
    // would have ended, and where the fold is rebuilt once the acts below have
    // been re-performed at their own positions.

    // ── OUTBOUND — re-performing an act reaches code this library does not own ─
    // The log is the record of ACTS. A derived column's VALUES are not on it —
    // they live in the provider store (`../../../data/README.md`) — so a replay
    // re-performs the acts it can and says so about the ones it cannot.
    let reran = 0;
    const rewritten: RewrittenPlacement[] = [];
    const notMade: NotMadeAct[] = [];
    for (const rec of records) {
      if (!rec.viewId.startsWith(ANALYSIS_VIEW_PREFIX)) continue;
      const analysisId = rec.viewId.slice(ANALYSIS_VIEW_PREFIX.length);
      const ran = { commitId: rec.id, analysisId };
      const recorded = analysisActOf(rec.value);
      const act = acts.get(rec.id);
      const { holds, notGiven, ...there } = stepLanded(session, { commit: rec, analysisId, record: act?.analysis.record ?? recorded?.def, act: recorded, declarer: replayNames.declarers.get(rec.id) });
      let { lands } = there;
      session.names.landed(rec.id, holds); // held, whether it can be made again or not
      /** The act stands in the log, but what it landed is not here, and this gap is why. */
      const failed = async (code: GapCode, detail: string): Promise<void> => {
        session.gapLedger.file(code, 'replay', detail, analysisId);
        await markNotMade(session, ran, lands, false);
      };
      /** …or it reads what is not here itself, and is no more made again than that. */
      const leaveOut = async (absent: MissingRead): Promise<void> => {
        const names = await markNotMade(session, ran, lands, absent.given);
        const words = readsNotMadeWords(rec.id, analysisId, names, absent);
        if (absent.given) notMade.push({ commitId: rec.id, analysisId, names, reason: 'reads-not-made', because: absent.commitId, words });
        else session.gapLedger.file(absent.kind === 'column' ? 'needs-column' : 'needs-backend-data', 'replay', words, analysisId);
      };
      // NO LOG CARRIES ROWS, so an act over other rows than the table's is not made again. Nothing failed: it is said beside
      // the answer (`ReplayResult.notMade`) and never as a gap, because an ordered history opens only without one.
      if (recorded?.rows === 'given') {
        const names = await markNotMade(session, ran, lands, true);
        if (names.length > 0) notMade.push({ commitId: rec.id, analysisId, names, reason: 'rows-given', words: rowsGivenWords(rec.id, analysisId, names) });
        continue;
      }
      if (own.has(rec.id) && own.get(rec.id) === undefined) {
        // Honest, not silent: a column this act made is simply not here, so a
        // later read answers `needs-column` — and this line is why.
        await failed('needs-analysis-kind', `commit ${rec.id} ran analysis "${analysisId}", which this session does not declare — any column it wrote could not be rebuilt; declare it and replay again`);
        continue;
      }
      // `acts` holds exactly the records the judge accepted as re-performable,
      // with the table each one read — so the rule for "does anything of this
      // act live outside the log?" is asked once, in `actToReperform`, and
      // never restated here. An act that made no column and no table — a statistic,
      // a fit, a `groupBy` that fills none — leaves nothing outside the log, so it
      // is not in the map and is not re-run. (No `sink` is passed either: a re-performance is not
      // a new test. The budget each test spent was carried from the log above,
      // once; stepping again here would charge for it twice.)
      if (act === undefined) {
        // …unless its commit says so, and what this session has under the id by now lands nothing at all
        if (own.has(rec.id) && lands.length > 0) await failed('guard-failed', otherColumnsWords(rec.id, analysisId, lands));
        continue;
      }
      // …and with what THIS ACT ran, never with what is in force under its id: that is the
      // tip's word, and this act may predate it. Where its record names no table, it keeps
      // the absence vocabulary of the rows it read, as on the walk.
      const performing = analysisOver(session, act.analysis, act.table);
      if (performing.notBrought !== undefined) {
        const names = await markNotMade(session, ran, lands, false);
        session.gapLedger.file('needs-analysis-kind', 'replay', notBroughtStepWords(rec.id, analysisId, names, performing.notBrought), analysisId);
        continue;
      }
      const threw = (error: unknown): Promise<void> => failed('effect-failed', `commit ${rec.id} ran analysis "${analysisId}", but re-running it threw: ${messageOf(error)}`);
      // …and with all of it loaded before its rows are read, as on the walk (`../analysis/perform.ts`)
      try {
        const loading = performing.load?.();
        if (loading !== undefined) await loading;
      } catch (error) {
        await threw(error);
        continue;
      }
      // The act is re-performed AT ITS OWN POSITION: which `risk` an analysis
      // could read is a question about the cursor (law 5), and running them all
      // at the tip would answer it with columns the act never saw.
      seekTo(session, rec.id);
      // …and never over what is not here: an older act's column of that name is another column
      const columns = columnsOfRows(recorded);
      const absent = await readsNotMade(session, { analysis: performing, table: act.table, lands, act: recorded, madeOn: rec.parent });
      /** An older commit of code does not say which columns it landed. Its answer does, so it is asked for them also where it is not to land. */
      const unnamed = performing.record === undefined && performing.def.produces === 'columns' && recorded?.lands === undefined;
      if (absent !== undefined && !(unnamed && absent.kind === 'column')) {
        await leaveOut(absent);
        continue;
      }
      // …and over THE TABLE IT READ, off the record itself, never assumed.
      // …with the tables it reads BESIDE that one, read the same way at the same
      // position: the ONE input path serves both doors, so a replayed act sees
      // the rows its original saw. No permission is re-judged here — the act
      // already happened, and a replay re-performs it rather than re-deciding it.
      // …under the rule its OWN channel reads by: a columns act runs over the whole
      // table (its values must align to the row order), and every other channel —
      // an aggregate's table among them — over the selection folded HERE. Reading a
      // table act whole would rebuild it from rows the act never folded in.
      const input = await resolveAnalysisInput(session, performing.def.produces === 'columns', act.table, performing.def.reads ?? [], performing.def.requiresCompleteInput);
      if ('rejected' in input) {
        await failed('needs-backend-data', `commit ${rec.id} ran analysis "${analysisId}", but its input could not be read back: ${input.rejected}`);
        continue;
      }
      // …with the columns its rows had
      const rows = columns === undefined ? input.rows : withColumns(input.rows, columns);
      let run: Awaited<ReturnType<typeof performing.run>>;
      try {
        run = await performing.run(rows, { related: input.related });
      } catch (error) {
        await (absent === undefined ? threw(error) : leaveOut(absent));
        continue;
      }
      const output = run.result.ok ? run.result.output : undefined;
      /** The columns that would land here. */
      const would = output?.as === 'columns' ? columnsToLand(session, { analysisId, out: output, trace: run.trace, analysis: performing, takenAsAgent: false }) : [];
      if (output?.as === 'columns' && unnamed) {
        lands = would.map((name) => ({ kind: 'column', name, table: output.table }));
        session.names.landed(rec.id, lands);
      }
      if (absent !== undefined) {
        await leaveOut(absent);
        continue;
      }
      if (output === undefined) {
        await failed('guard-failed', `commit ${rec.id} ran analysis "${analysisId}", but re-running it found no honest answer on this data — what it landed could not be rebuilt`);
        continue;
      }
      // The SAME two owners the walk lands through, at the replayed commit's own
      // id — so a column goes back into the slot it had, and a table is cut into
      // the slot it had, with the key and the relation minted from the record again.
      let slots: ReadonlyMap<string, string> = EMPTY_SLOTS;
      if (output.as === 'columns') {
        // placed the way the act placed them: by row key when it ran over another table, refused when it cannot be —
        // and CHECKED against what the record says the act did (`../../rowPlacement.ts` · `placementDisagreement`)
        const pending = placementFor(session, analysisId, act.table, rows, output, columns !== undefined);
        const disagrees = placementDisagreement(rec.id, analysisId, act.table, recorded, output.table === act.table ? undefined : output.table);
        if (disagrees !== undefined) {
          await failed('guard-failed', disagrees);
          continue;
        }
        const placing = pending instanceof Promise ? await pending : pending;
        if (placing !== undefined && !('place' in placing)) {
          await failed('guard-failed', `commit ${rec.id} ran analysis "${analysisId}", but its values could not be placed again: ${'refusal' in placing ? placing.refusal : placing.rejected}`);
          continue;
        }
        // …but none that the step did not land: the code here may not be the code that ran there, and compute more, and so may a record that follows other relations here
        const more = would.filter((name) => !lands.some((one) => one.name === name));
        if (notGiven !== undefined) session.gapLedger.file('guard-failed', 'replay', notGiven, analysisId);
        const landing = more.length === 0 ? output : { ...output, columns: Object.fromEntries(Object.entries(output.columns).filter(([name]) => !more.includes(name))) };
        const written = await writeColumns(session, analysisId, landing, run.trace, rec.id, 'replay', performing, false, placing);
        slots = written.slots;
        const left = lands.filter(({ name }) => !written.materialized.includes(name));
        if (left.length > 0) {
          // its commit says that it computed them, and what it runs here does not
          if (written.gap === undefined) session.gapLedger.file('guard-failed', 'replay', otherColumnsWords(rec.id, analysisId, left, recorded?.def !== undefined), analysisId);
          await markNotMade(session, ran, left, false);
        }
        // a placement the record did not say (a log written before the record said one), or one whose counts moved, is reported
        // beside the answer (`ReplayResult.placements`) only once its values HAVE landed — a refused write is a gap, and only a gap
        const differs = placing === undefined || written.materialized.length === 0 ? undefined : rewrittenPlacement(rec.id, analysisId, act.table, recorded, placing.placement);
        if (differs !== undefined) rewritten.push(differs);
      } else if (output.as === 'table' && act.cut !== undefined) {
        if (writeTable(session, analysisId, output, act.cut, act.table, rec.id, 'replay', performing) !== undefined) await markNotMade(session, ran, lands, false);
      } else if (output.as === 'table' && tableFilledBy(session.runtime.def, analysisId) !== undefined) {
        // …and the other door's table goes back into the DECLARED table the def says this act
        // fills, at the replayed commit's own id — so the fill lands in the slot it had. The
        // declaration is read from THIS dashboard's def and never from the log, for the reason a
        // replayed `bringOver` follows this session's relations: which table an act fills is
        // declared, not recorded.
        if (writeFilledTable(session, analysisId, output, tableFilledBy(session.runtime.def, analysisId)!, act.table, rec.id, 'replay', performing) !== undefined) await markNotMade(session, ran, lands, false);
      } else {
        // The act was accepted as one that lands something, and it landed something
        // else — a module whose declared channel and its answer disagree. Named, not
        // guessed at: guessing would put real values under real provenance.
        await failed('guard-failed', `commit ${rec.id} ran analysis "${analysisId}", but re-running it produced ${output.as === 'table' ? 'a table no declaration on the commit could cut' : `a ${output.as}`} — what it landed could not be rebuilt`);
        continue;
      }
      // `why({kind:'column'})` answers about the act, and the act is the
      // replayed commit — so the provenance is rebuilt beside the values, with
      // the picks these reads were made under, as `declareAnalysis` records it.
      const prov: WhyProvenance = {
        analysisId,
        declaringCommitId: rec.id,
        inputSelectionCommitIds: input.picks,
        ...(run.trace ? { trace: run.trace } : {}),
        ...(rec.correlationId !== undefined ? { correlationId: rec.correlationId } : {}),
        // the ledger row this test was carried into, so `why().fdr` answers on a replay as it does on a walk
        ...(carried.steps.has(rec.id) ? { fdrStep: carried.steps.get(rec.id)! } : {}),
      };
      session.noteColumnProvenance(slots, prov);
      // …and the hypothesis channel beside it, on the same rule the walk uses:
      // a declared test is answerable by `why({kind:'hypothesis'})` whichever
      // channel it produced on.
      if (performing.kind === 'test') noteAnalysisProvenance(session, analysisId, prov);
      reran += 1;
    }
    await foldEveryLanding(session, records); // after the re-performances: a clause may name a column one of them wrote
    // The invocation's finally restores the CURRENT head before any listener
    // runs, even if a re-performance exits while visiting an earlier record.
    return { reran, tests: { carried: carried.steps.size, unreadable: carried.unreadable, rejudged: carried.rejudged, unchecked: carried.unchecked }, placements: { rewritten }, ...(notMade.length > 0 ? { notMade } : {}) };
  }, true);

  // Publication has attempted its effects before these reads, so observer
  // failures are included; a later overview failure cannot strand records.
  const filed = session.gapLedger.size - gapsBefore;
  const overview = await session.overview();
  return { ok: true, landed: records.length, reran: completed.reran, tests: completed.tests, placements: completed.placements, ...(completed.notMade === undefined ? {} : { notMade: completed.notMade }), filed, overview };
}
