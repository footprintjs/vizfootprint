import type { Actor, Cause } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import { approvalOf, type Approved } from '../../approvedAct.js';
import { declaresDirection, neighbourhoodEndpoints } from '../../../def/relations.js';
import { directionRefusal, walkNeighbourhood, walkRefusal } from '../../neighbourhood.js';
import { notOnePlainValue, neighbourhoodFieldLabel, type NeighbourhoodValue } from '../../../data/index.js';
import type { DispatchVerb } from '../../../def/types.js';
import { settleWalk } from '../../walkSelection/source.js';
import { stampCause } from '../../stampCause.js';
import { probeClause } from '../../wire.js';
import { RESERVED_PROBE_FIELDS } from '../../namespaces.js';
import type { DispatchResult, WalkAsk } from '../../types.js';
import type { LiveSession } from '../state.js';
import { withPublication, notifyAdapter } from '../changes/publication.js';
import { heldGuard } from '../changes/guards.js';
import { noteCleared } from '../changes/clear.js';
import { relationsAt } from '../read/providers.js';
import { nextId } from '../changes/id.js';
import { allRows } from '../read/engine.js';
import { effectiveColumnsOf } from '../read/columns.js';
import { holdsView, tableFor, metaFor } from '../read/views.js';
import { clausesOn } from '../read/selections.js';
import { noteTravel } from '../relations/versions.js';
import { travelFor } from '../relations/fold.js';
import { probeGuard } from '../actions/capabilities.js';
import { takesBackPick } from './takeBack.js';
import { missingView, missingColumn, reject } from '../changes/refusal.js';

/**
 * The NEIGHBOURHOOD probe (packet 5): ONE gesture on a node selects the ties
 * INSIDE the set it walks to — the induced subgraph — and lands ONE commit.
 *
 * The act is judged against the table its address names — the EDGES table,
 * because the predicate this walk lands is "both ends are in the set" over
 * the edges, and a clause names columns of the table it is judged against.
 * `field` names one endpoint; the OTHER end is read off the declared
 * relations (`../../../def/relations.ts`, law 7), never guessed from the rows.
 *
 * The walk runs ONCE, here, over `allRows` at the cursor — so derived
 * columns and the live clauses of the OTHER views on that table are honoured
 * (its own is not: a view is never filtered by itself) — and the answer
 * is recorded WITH its question (`{ seed, derivation, hops, to?, ids }`),
 * because a read at a cursor answers about that cursor and the rows may
 * move. WHICH walk is the act's own `walk` ({@link WalkAsk}) — absent is one
 * hop of ego, and every question is judged askable before a row is read. Rides
 * the `select` verb, the same fold key (`selection:${viewId}`, last-wins per
 * view) and the same clearing rule (`seed: null`), so branching, compare and
 * time travel are untouched by construction.
 */
export async function doNeighbourhoodProbe(session: LiveSession,
  viewId: string,
  field: string,
  seed: unknown,
  walk: WalkAsk | undefined,
  cause: Cause,
  as: Actor | undefined,
  intent: DispatchResult['intent'],
  correlationId: string | undefined,
  agentCall?: AgentCallIdentity,
  asOf?: string,
  approved?: Approved,
): Promise<DispatchResult> {
  const result = await withPublication(session, 'select', async (publication): Promise<DispatchResult> => {
    const verb: DispatchVerb = 'select';
    // 1. the view must be declared (R14: needs-view) — a layer address names a declared layer of one.
    if (!holdsView(session, viewId)) {
      return reject(session, verb, intent, missingView(session, verb, viewId), as);
    }
    // 2. the view's own door (R14, the two codes of `probeGuard`) — a walk is a DECLARED
    //    emission kind, implied by nothing (`../../../links/voice.ts`).
    const takesBack = takesBackPick(session, viewId, field, seed); // then nothing about the data is asked (step 4)
    const guard = probeGuard(session, viewId, 'neighbourhood', takesBack);
    if (guard) return reject(session, verb, intent, session.gapLedger.file(guard.code, verb, guard.detail, viewId), as);
    // 2b. a walk may not start from a reserved session field (R6), like every other probe.
    if (RESERVED_PROBE_FIELDS.has(field)) {
      return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, `field "${field}" is reserved by the session and cannot be selected on`, field), as);
    }
    // 2c'. the node the walk starts from, and the node a path runs to, are each ONE PLAIN VALUE (`doProbe`, 2c)
    const unplainAsk = notOnePlainValue('neighbourhood', { seed, to: walk?.to });
    if (unplainAsk !== null) return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, `select on "${field}": ${unplainAsk}`, field), as);
    // 2c. the WALK QUESTION must be ASKABLE (R3) — the walk's own door owns those
    //     laws (`../../neighbourhood.ts`, `walkRefusal`), and it is read HERE so an
    //     unaskable question is refused before an engine is asked for a single row.
    //     Judged whatever the seed is: the question is either legal or it is not,
    //     and a clear that carried an illegal one still asked something impossible.
    //     The SEED goes last: a `walk` is a payload, and a payload naming its own `seed` may not
    //     quietly move the act — the node the act named is the node that is walked from and recorded.
    const relations = relationsAt(session);
    const question = { ...walk, seed }; // read once: the question judged is the question walked
    const unaskable = walkRefusal(question, declaresDirection(relations));
    if (unaskable !== null) {
      return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, unaskable, field), as);
    }
    // 3. the EDGE: two declared relations at one identity (law 7). Read off the
    //    MAP, in declaration order, so either end names the same walk.
    const table = tableFor(session, viewId); // a layer's own table; the default for a view
    const ends = neighbourhoodEndpoints(relations, table, field);
    if ('rejected' in ends) {
      return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, ends.rejected, field), as);
    }
    const { fields, directed } = ends;
    // 3b. a walk that follows a direction needs an edge that declares one (law 8)
    const undirected = directionRefusal(question.derivation, fields, directed);
    if (undirected !== null) {
      return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, undirected, field), as);
    }
    // 4. BOTH endpoint columns must be VISIBLE on this branch (R14: needs-column
    //    / needs-backend-data) — the doProbe guard, applied to the pair the map named.
    const cols = await effectiveColumnsOf(session, table);
    if (!takesBack) {
      if ('rejected' in cols) {
        return reject(session, verb, intent, session.gapLedger.file('needs-backend-data', verb, cols.rejected, field), as);
      }
      for (const end of fields) {
        if (!cols.some((c) => c.name === end)) {
          return reject(session, verb, intent, missingColumn(session, verb, end, table, cols), as);
        }
      }
    }
    publication.judged();
    // 5. the WALK — once, now, at the cursor. A clear reads no rows: there is no
    //    question to answer, and asking would be an engine call for a null.
    let value: NeighbourhoodValue = null;
    if (seed !== null) {
      // WHY the acting view's OWN clause is left out: a view is never filtered by
      // its own selection (the crossfilter law this package keeps everywhere else
      // — `clausesReaching`, `clientViewIds`). The gesture was made on the graph
      // as this view DRAWS it, so the walk answers about that graph; reading
      // under the last walk would answer about the ego net it left behind, which
      // is not what anybody clicked on.
      const own = session.activeFilters.get(viewId);
      // The walk reads under `clausesOn`, which NARROWS to the clauses this table
      // can judge (`../../clausesReaching.ts` · `unjudgeableColumn`) — the law this
      // probe used to keep a private copy of, and now shares with every other
      // read. It judges against the same `effectiveColumnsOf` reading the
      // endpoint check above was made against, so the guard and the walk cannot
      // disagree about what this table has.
      const here = (await clausesOn(session, table)).filter((c) => c !== own);
      const rows = await allRows(session, table, here);
      if ('rejected' in rows) {
        return reject(session, verb, intent, session.gapLedger.file('needs-backend-data', verb, rows.rejected, field), as);
      }
      // ONE door for the live act and a saved picture's re-ask alike — so the CEILING
      // (`NEIGHBOURHOOD_ID_CEILING`) refuses the same walk in both. The question was
      // already judged askable at steps 2c and 3b, so the only refusal left here is that ceiling:
      // an answer too big to record, which nothing about the declaration can repair.
      const walked = walkNeighbourhood(rows, fields, question, directed);
      if (!walked.ok) {
        return reject(session, verb, intent, session.gapLedger.file('result-too-large', verb, walked.rejected, field), as);
      }
      // …and so is every id it reached. The ids come from the DATA: an endpoint column holding a list
      // put that list's text into the recorded SQL, unquoted, with no caller involved at all.
      const unplainAnswer = notOnePlainValue('neighbourhood', { ids: walked.body.ids });
      if (unplainAnswer !== null) return reject(session, verb, intent, session.gapLedger.file('guard-failed', verb, `select on "${field}": ${unplainAnswer}`, field), as);
      value = walked.body;
    }
    // 5b. the walk's clause TRAVELS the relations its edges carry, before the commit — the point door's step, the same law
    const landing = value === null ? null : await travelFor(session, viewId, probeClause('neighbourhood', neighbourhoodFieldLabel(fields), value, fields), verb);
    // 6. land ONE cause-tagged commit (commit-on-intent), parented at the CURSOR
    //    (R8 branch-on-act) — the question and its answer in one value. A named position is judged again
    //    here, as doProbe judges it.
    const moved = heldGuard(session, verb, viewId, asOf, publication.readAt, intent, as);
    if (moved !== null) return moved;
    const stamped = stampCause(cause, verb, as);
    const { record, clause } = publication.commit({
      ...(agentCall !== undefined ? { agentCall } : {}),
      ...approvalOf(approved),
      id: nextId(session),
      parent: session._cursor,
      ...(correlationId !== undefined ? { correlationId } : {}),
      viewId,
      actorMeta: metaFor(session, viewId), // a layer lands as its own source under its address
      kind: 'neighbourhood',
      field: neighbourhoodFieldLabel(fields), // display-only joint label; the pair is authoritative
      fields: [fields[0], fields[1]],
      value,
      cause: stamped,
    }, ({ record, clause }) => notifyAdapter(session, viewId, clause, verb, record.id));
    session.landed(record);
    if (landing === null) {
      if (record.cause.revertOf === undefined && record.cause.replacedBy === undefined) noteCleared(session, viewId, record.id); // an undo takes the selection back, it does not "clear" it — the same rule as the point door
      session.activeFilters.delete(viewId);
      session.activeFilterCommits.delete(viewId);
    } else {
      session.clearedFilters.delete(viewId);
      // the record's own (copied, frozen) walk, never the payload's — the point door's rule
      session.activeFilters.set(viewId, probeClause('neighbourhood', neighbourhoodFieldLabel(fields), record.value, fields));
      session.activeFilterCommits.set(viewId, record.id);
      noteTravel(session, record.id, landing.travel);
    }
    // R3 inbound: hand the resolved clause to a mounted adapter to re-render.
    // OUTBOUND — after the act, and unable to fail it (see notifyAdapter).

    return { ok: true, verb, intent, commit: record };
  });
  if (result.ok && result.commit && seed !== null) settleWalk(session, result.commit);
  return result;
}
