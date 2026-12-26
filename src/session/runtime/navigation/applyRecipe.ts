import type { Actor, Cause } from '../../../cause/index.js';
import type { AgentCallIdentity, StatedApproval } from '../../../log/index.js';
import { undoRows } from '../../orderedHistory/recording.js';
import { dispatchNativeUndo } from '../../orderedHistory/undo/operation.js';
import { actTarget } from '../../approvedAct.js';
import { isClearedSelection } from '../../../branches/fold.js';
import type { LinkDecl } from '../../../links/index.js';
import type { ProseRecord, ProseSlot } from '../../../prose/index.js';
import { kindOfAct, selectionAction } from '../../wire.js';
import { WINDOW_FIELD, windowScope } from '../../viewWindow.js';
import { askOfRecorded } from '../../windowAsk.js';
import { SORT_FIELD, sortScope } from '../../viewSort.js';
import { sortAskOfRecorded } from '../../sortAsk.js';
import { clearAllAction } from '../../clearAll.js';
import { LAYOUT_VIEW_PREFIX, type PlanRecipe } from '../../../branches/index.js';
import type { BringOverResult, DispatchAction, GapRow } from '../../types.js';
import type { LiveSession } from '../state.js';
import { carryStep, refuseCarried, type NotCarried } from '../analysis/carriedStep.js';
import { offersNow, offerStamp, movedFrom } from '../changes/guards.js';
import { effectiveColumnsOf } from '../read/columns.js';
import { noteRefused } from '../changes/refusal.js';
import { windowBindings } from '../layout/window.js';
import { walkMissingHere } from './walkAgain.js';

/**
 * Execute a plan through the ONE dispatch entry (commit-on-intent stays in
 * one place — NO new verbs): the landed commit is ordinary, its cause
 * carries `replayedFrom`/`revertOf` (+ `conflicts` when the plan reported
 * any) — so the story survives serialization, replay, and /api/state.
 */
export async function executePlan(session: LiveSession,
  plan: { readonly recipe: PlanRecipe; readonly conflicts: readonly string[] },
  bookmark: { replayedFrom?: string; revertOf?: string },
  op: 'bringOver' | 'undo' | 'adoptPath',
  as: Actor | undefined,
  attribution?: { readonly agentCall?: AgentCallIdentity; readonly correlationId?: string; readonly approval?: StatedApproval },
  nativeUndo?: ReturnType<typeof undoRows>,
): Promise<BringOverResult> {
  const actor = as ?? session.defaultActor;
  // the plan was read at this position; the act it lands is bound to it (`heldGuard`)
  const readAt = session._cursor;
  const cause: Cause = {
    requestedBy: actor,
    computedBy: actor,
    ...bookmark,
    ...(plan.conflicts.length > 0 ? { conflicts: plan.conflicts } : {}),
  };
  const action = await actionForRecipe(session, plan.recipe, cause, op);
  if ('gap' in action) return { ok: false, gap: action.gap };
  // the recipe was read across an await: a plan made for one position never lands at another. Judged here, and
  // the dispatch below opens at this same position with nothing awaited between, so its own commit judges the rest
  const moved = movedFrom(session, readAt);
  if (moved !== undefined) {
    const gap = session.gapLedger.file('stale-offer', op, moved, actTarget(action));
    noteRefused(session, actor, gap);
    return { ok: false, gap };
  }
  // a replay (undo, bring-over, adopt) answers the current offer for its node when the session requires one —
  // the person chose the step; the offer is the position's stamp, not a second choice. A step whose view has
  // no such voice under THIS definition is refused in its own words (undo never called whats_here).
  let stamped: DispatchAction = action;
  if (session.requireOffer && (action.verb === 'select' || action.verb === 'filter') && !('clear' in action)) {
    const voiced = offersNow(session).some((o) => o.viewId === action.viewId && o.kind === kindOfAct(action));
    if (!voiced) {
      return { ok: false, gap: session.gapLedger.file('stale-offer', op, `this step selects on view "${action.viewId}" ${kindOfAct(action)}, which that view has no voice for — the definition changed since the step was landed`, action.viewId) };
    }
    stamped = { ...action, asOf: offerStamp(session) };
  }
  const correlated = attribution?.correlationId === undefined ? stamped : { ...stamped, correlationId: attribution.correlationId };
  const invoke = () => session.dispatch(correlated, {
    as: actor,
    ...(attribution?.agentCall !== undefined ? { agentCall: attribution.agentCall } : {}),
    ...(attribution?.approval !== undefined ? { approval: attribution.approval } : {}),
  });
  const result = await dispatchNativeUndo(session, nativeUndo, correlated, nativeUndo ? session.refs.currentBranch() : null, session._cursor, actor, invoke);
  if (!result.ok) return { ok: false, gap: result.rejection };
  // An analyze recipe's record rides inside the AnalysisCommit (absent only
  // for a degenerate run, which honestly lands nothing); every other recipe
  // verb (select/filter/reencode/annotate) lands a top-level commit.
  const commit = plan.recipe.apply === 'analysis' ? result.analysis!.commit : result.commit!;
  return {
    ok: true,
    recipe: plan.recipe,
    conflicts: plan.conflicts,
    ...(commit ? { commit } : {}),
    result,
  };
}

/** Map a plan recipe onto the ordinary dispatch action that lands it. */
export async function actionForRecipe(session: LiveSession, recipe: PlanRecipe, cause: Cause, op: 'bringOver' | 'undo' | 'adoptPath'): Promise<DispatchAction | { gap: GapRow }> {
  const refuse = (why: NotCarried): { gap: GapRow } => ({ gap: refuseCarried(session, op, why, cause.requestedBy) });
  switch (recipe.apply) {
    case 'clear-selections':
      return clearAllAction(cause, recipe.viewIds);
    case 'selection':
    case 'clear-selection':
      if (recipe.apply === 'selection' && !isClearedSelection(recipe)) {
        const why = recipe.kind === 'neighbourhood' && session.notMade.length > 0 ? await walkMissingHere(session, recipe.viewId) : undefined;
        return why === undefined ? selectionAction(recipe, cause) : refuse(why);
      }
      // A recorded clear and an undo with no prior selection dispatch the same kind of clear.
      if (recipe.kind === 'neighbourhood') return { verb: 'select', viewId: recipe.viewId, field: recipe.fields![0], seed: null, cause };
      if (recipe.fields !== undefined) {
        return { verb: 'select', viewId: recipe.viewId, fields: recipe.fields, values: null, cause };
      }
      if (recipe.kind === 'match') return { verb: 'select', viewId: recipe.viewId, field: recipe.field, values: null, cause };
      if (recipe.kind === 'point') return { verb: 'select', viewId: recipe.viewId, field: recipe.field, value: null, cause };
      return { verb: 'filter', viewId: recipe.viewId, field: recipe.field, range: null, cause };
    case 'encoding':
      return { verb: 'reencode', viewId: recipe.viewId, channel: recipe.channel, field: recipe.field, cause };
    case 'clear-encoding': {
      // "Absent at parent" for an encoding means: restore the view's DECLARED
      // initial binding. The encoding commit being undone came from THIS
      // session's log, so doReencode already validated the view + its
      // declared encoding surface — both lookups are safe by construction.
      const initial = session.runtime.views.get(recipe.viewId)!.encoding!.initial?.[recipe.channel];
      if (initial === undefined) {
        return { gap: session.gapLedger.file('guard-failed', op, `view "${recipe.viewId}" declares no initial "${recipe.channel}" binding to restore`, recipe.viewId) };
      }
      return { verb: 'reencode', viewId: recipe.viewId, channel: recipe.channel, field: initial, cause };
    }
    case 'encoding-set': {
      // a null channel means "the declared initial" — resolved here, the same way clear-encoding does above
      const bindings: Record<string, string> = {};
      for (const [channel, field] of Object.entries(recipe.bindings)) {
        const resolved = field ?? session.runtime.views.get(recipe.viewId)!.encoding!.initial?.[channel];
        if (resolved === undefined) {
          return { gap: session.gapLedger.file('guard-failed', op, `view "${recipe.viewId}" declares no initial "${channel}" binding to restore`, recipe.viewId) };
        }
        bindings[channel] = resolved;
      }
      return { verb: 'reencode', viewId: recipe.viewId, bindings, cause };
    }
    case 'analysis': {
      // only a carried step has this recipe (an analysis is never undone), so its cause names the commit it carries
      const asked = carryStep(session, cause);
      const why = asked instanceof Promise ? await asked : asked;
      if (why !== undefined) return refuse(why);
      return { verb: 'analyze', analysisId: recipe.analysisId, ...(recipe.table !== undefined ? { table: recipe.table } : {}), cause };
    }
    case 'annotation':
      return { verb: 'annotate', target: recipe.target, note: recipe.note, cause };
    case 'prose':
      // the plan layer types the record structurally (it imports only the log); doDescribe judges it again before landing
      return { verb: 'describe', viewId: recipe.viewId, slot: recipe.slot as ProseSlot, record: recipe.record as ProseRecord | null, cause };
    case 'link': {
      // the plan layer types the edge structurally (it imports only the log); the real LinkDecl narrows it back here
      const link = recipe.link as LinkDecl;
      return { verb: 'link', ...link, cause };
    }
    case 'clear-link': {
      const link = recipe.link as LinkDecl;
      return { verb: 'link', source: link.source, kind: link.kind, target: link.target, response: null, cause };
    }
    case 'layout': {
      // LY-1: re-land the arrangement prop here through the navigate verb.
      // a sort re-lands through its own door and judge (`../../sortAsk.ts`), never the plain layout door, which refuses its scope
      if (recipe.scope.startsWith(sortScope('')) && recipe.prop === SORT_FIELD) {
        const asked = sortAskOfRecorded(recipe.value);
        if ('refusal' in asked) return { gap: session.gapLedger.file('guard-failed', op, asked.refusal, asked.target) };
        return { verb: 'navigate', viewId: recipe.scope.slice(sortScope('').length), sort: asked.ask, cause };
      }
      if (!recipe.scope.startsWith(windowScope(''))) {
        return { verb: 'navigate', viewId: `${LAYOUT_VIEW_PREFIX}${recipe.scope}`, field: recipe.prop, value: recipe.value, cause };
      }
      // a window re-lands through its own door and judge (`../../windowAsk.ts`), never the plain layout door, which refuses its scope
      const viewId = recipe.scope.slice(windowScope('').length);
      const cols = await effectiveColumnsOf(session, session.defaultTable);
      if ('rejected' in cols) return { gap: session.gapLedger.file('needs-backend-data', op, cols.rejected, viewId) };
      const bindings = windowBindings(session, viewId, session.runtime.encoding.facetsOf(session.defaultTable, cols));
      const asked = askOfRecorded(recipe.value, session.activeLayouts.get(recipe.scope)?.[WINDOW_FIELD], bindings);
      if ('refusal' in asked) return { gap: session.gapLedger.file('guard-failed', op, asked.refusal, asked.target) };
      return asked.ask === undefined ? { verb: 'navigate', viewId, cause } : { verb: 'navigate', viewId, window: asked.ask, cause };
    }
  }
}
