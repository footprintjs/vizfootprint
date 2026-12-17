import type { CommitRecord } from '../../../log/index.js';
import { ledgerRowDifferences, loggedTests, type FdrStep, type LoggedTest, type UnreadableTest } from '../../../fdr/index.js';
import { deepFreeze } from '../../../detach/index.js';
import { CHART_VIEW_PREFIX } from '../../../branches/index.js';
import type { RejudgedTest, ReplayedTests } from '../../types.js';
import type { LiveSession } from '../state.js';

/**
 * The name a carried ledger row goes under: the one the lane's own writer
 * used when the test was made. An analysis names its hypothesis by its
 * module's declared id (`def.id`), which the log does not repeat, so it is
 * read from the analysis this session declares under the act's id — and is
 * the act's id itself when the session declares none. A chart claim is named
 * by its correlation id, or its own. A test nobody can read has only its commit.
 */
export function carriedHypothesisId(session: LiveSession, test: LoggedTest): string {
  if (test.act === undefined) return test.correlationId ?? test.commitId;
  if (test.viewId.startsWith(CHART_VIEW_PREFIX)) return test.correlationId ?? test.act.id;
  return session.analysis(test.act.id)?.def.id ?? test.act.id;
}

/**
 * Feed the tests a log holds through this session's stepper, in arrival
 * order, and write the ledger rows. Called once, by `replay`, on a session
 * that holds nothing yet.
 *
 * The rows are COMPUTED HERE, by this session's procedure and settings, from
 * the recorded p-values, because this session's procedure is the one that
 * goes on judging. Each is then CHECKED against the row the test recorded
 * for itself (`TestAct.ledgerRow`): a row that differs is returned in
 * `rejudged` with both rows, and a readable test with no recorded row in
 * `unchecked`. Replayed whole into the dashboard that made it, both are empty.
 *
 * A test whose record cannot be read still happened and still spent budget.
 * Its p-value is unknown, so it is entered at p = 1: it costs what a test
 * costs and can never be a discovery — the rule an untested chart claim
 * enters on. Under LORD++ that is the cautious side: raising a p-value can
 * never add a discovery or loosen a later threshold. Under alpha-investing
 * it is NOT guaranteed cautious (that procedure's wealth is not monotone in
 * the p-values), and no fixed value would be. It is returned in `unreadable`
 * so the caller can say so.
 */
export function carryErrorBudget(session: LiveSession, records: readonly CommitRecord[]): Omit<ReplayedTests, 'carried'> & { readonly steps: Map<string, FdrStep> } {
  const steps = new Map<string, FdrStep>();
  const unreadable: UnreadableTest[] = [];
  const rejudged: RejudgedTest[] = [];
  const unchecked: string[] = [];
  for (const test of loggedTests(records)) {
    const recorded = test.act?.ledgerRow;
    // the row's own name when it has one: it is the name the test was entered under
    const hypothesisId = recorded?.hypothesisId ?? carriedHypothesisId(session, test);
    if (test.unreadable !== undefined) unreadable.push({ commitId: test.commitId, reason: test.unreadable });
    const step = deepFreeze(
      session.fdrStepper.step({
        hypothesisId,
        pValue: test.act?.pValue ?? 1,
        timestamp: ++session.testClock,
        ...(recorded?.branchId !== undefined ? { branchId: recorded.branchId } : {}),
      }),
    );
    session._ledger.push(step);
    steps.set(test.commitId, step);
    // THE CHECK. A readable test either carries the row it got, and the row
    // computed here is compared with it, or it carries none and is listed as
    // unchecked. Neither stops the replay: the acts happened either way.
    if (recorded !== undefined) {
      const differs = ledgerRowDifferences(recorded, step);
      if (differs.length > 0) rejudged.push(deepFreeze({ commitId: test.commitId, recorded, computed: step, differs }));
    } else if (test.act !== undefined) unchecked.push(test.commitId);
  }
  return { steps, unreadable, rejudged, unchecked };
}
