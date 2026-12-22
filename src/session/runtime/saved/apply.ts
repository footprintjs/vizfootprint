import type { Cause } from '../../../cause/index.js';
import type { CommitRecord } from '../../../log/index.js';
import { directionRefusal, walkRefusal } from '../../neighbourhood.js';
import { declaresDirection, neighbourhoodEndpoints } from '../../../def/relations.js';
import type { NeighbourhoodValueBody } from '../../../data/index.js';
import type { SavedClause } from '../../../def/types.js';
import { clearAction, selectionAction, walkAsked } from '../../wire.js';
import type { ApplySavedOptions, ApplySavedResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { offerStamp, movedFrom } from '../changes/guards.js';
import { effectiveColumnsOf } from '../read/columns.js';
import { relationsAt } from '../read/providers.js';
import { holdsView, tableFor } from '../read/views.js';
import { savedNames } from './references.js';
import { probeGuard } from '../actions/capabilities.js';
import { tableNotHere } from '../actions/tables.js';

/**
 * Why the walk a condition recorded cannot be asked HERE, or `null`: a walk this build cannot run, or one that
 * follows a direction this dashboard's edges do not declare. An edge that cannot be resolved at all is the act
 * door's own refusal, as it is for every walk.
 */
function walkIssue(session: LiveSession, table: string, c: SavedClause): string | null {
  const relations = relationsAt(session);
  const question = { ...walkAsked(c.value as NeighbourhoodValueBody).walk, seed: null };
  const unaskable = walkRefusal(question, declaresDirection(relations));
  if (unaskable !== null) return unaskable;
  const ends = neighbourhoodEndpoints(relations, table, c.fields![0]);
  return 'rejected' in ends ? null : directionRefusal(question.derivation, ends.fields, ends.directed);
}

export async function applySaved(session: LiveSession, name: string, cause: Cause, opts: ApplySavedOptions = {}): Promise<ApplySavedResult> {
  const saved = session.saved().find((c) => c.name === name);
  if (saved === undefined) return { ok: false, rejected: `no saved selection "${name}" — the saved ones are ${savedNames(session)}` };
  // the judge below reads the engine at THIS position, and every act the apply lands is bound to it: each lands
  // only where the apply's own last act left the session (`heldGuard`; each dispatch then judges its own commit)
  let standsAt = session._cursor;
  // JUDGE FIRST, CLEAR SECOND: a condition on a view no longer here, or on a field the table no longer has, is refused before anything is touched — an apply that could land nothing clears nothing
  // the columns of each table a condition is gated on (a layer's own; the default for a view), asked once per table
  const hasByTable = new Map<string, ReadonlySet<string>>();
  const refused: { viewId: string; rejected: string }[] = [];
  const landable: SavedClause[] = [];
  for (const c of saved.conditions) {
    if (!holdsView(session, c.viewId)) {
      refused.push({ viewId: c.viewId, rejected: `"${c.viewId}" is no longer on the dashboard` });
      continue;
    }
    const table = tableFor(session, c.viewId);
    let has = hasByTable.get(table);
    if (has === undefined) {
      const cols = await effectiveColumnsOf(session, table);
      if ('rejected' in cols) {
        // WHY not always the whole-apply abort below: a table an ACT mints and has not landed at
        // THIS cursor is not a broken engine (the case the abort exists for, `saved.test.ts`, "an
        // engine that cannot list columns…") — it is honestly refused, per cursor, in the probe
        // door's own voice (`tableNotHere`), and the OTHER conditions still get their chance.
        const notHere = tableNotHere(session, c.viewId);
        if (notHere !== null) {
          refused.push({ viewId: c.viewId, rejected: notHere.detail });
          continue;
        }
        return { ok: false, rejected: `"${name}" cannot be applied here — ${cols.rejected}` }; // the select door would refuse every condition without the columns: say so before clearing anything
      }
      has = new Set(cols.map((col) => col.name));
      hasByTable.set(table, has);
    }
    // a two-column condition is gated on BOTH its columns; a one-column condition on its own (`field` is a joint LABEL for the pair kinds, never a column)
    const missing = (c.fields !== undefined ? [...c.fields] : [c.field]).find((f) => !has!.has(f));
    if (missing !== undefined) {
      refused.push({ viewId: c.viewId, rejected: `table "${table}" no longer has the column "${missing}"` });
      continue;
    }
    const cannot = probeGuard(session, c.viewId, c.kind);
    if (cannot !== null) {
      refused.push({ viewId: c.viewId, rejected: cannot.detail });
      continue;
    }
    // a WALK is re-ASKED, so the question it recorded is judged here too (R5) — for the
    // reason a missing column is: a picture whose walk this build cannot run must be
    // refused BEFORE anything lands, or the reader gets half a picture and no sentence.
    const unaskable = c.kind === 'neighbourhood' ? walkIssue(session, table, c) : null;
    if (unaskable !== null) {
      refused.push({ viewId: c.viewId, rejected: unaskable });
      continue;
    }
    landable.push(c);
  }
  if (landable.length === 0) return { ok: false, rejected: `"${name}" cannot be applied here — ${refused.map((r) => r.rejected).join('; ')}` };
  const correlationId = `saved:${name}#${session.log.records.length}`; // one id for the whole batch: the rail folds it (undo is per commit today)
  const intent = cause.intent !== undefined ? `${cause.intent} — applied saved selection ${name}` : `applied saved selection ${name}`; // the name always rides the cause
  const stamped: Cause = { ...cause, intent };
  const dispatchOpts = opts.as !== undefined ? { as: opts.as } : {};
  const applied: CommitRecord[] = [];
  const cleared: CommitRecord[] = [];
  // replace: the picture comes back — every live filter on a view the picture does not name is cleared first, kind-faithfully, and marked as making room (no link remembers it)
  const named = new Set(saved.conditions.map((c) => c.viewId));
  const clears = (opts.mode ?? 'replace') === 'replace' ? [...session.activeFilters].filter(([viewId]) => !named.has(viewId)) : [];
  /** How many of the clears, and of the landable conditions, were sent. */
  let clearsSent = 0;
  let sent = 0;
  /** What this apply landed, in words: a caller who runs it again knows what is already there. */
  const landedWords = (): string => [...cleared.map((r) => `the clear of "${r.viewId}"`), ...applied.map((r) => `the condition on "${r.viewId}"`)].join(', ');
  /** The history moved under the apply: nothing more is sent. Nothing landed yet → refused whole; else what was not sent is refused in the same words. */
  const movedUnder = (): ApplySavedResult | undefined => {
    const landed = applied.length + cleared.length > 0;
    const moved = movedFrom(session, standsAt, landed ? `${landedWords()} stayed landed and the rest of the saved selection was not applied` : undefined);
    if (moved === undefined) return undefined;
    if (!landed) return { ok: false, rejected: moved };
    const unsent = [...clears.slice(clearsSent).map(([viewId]) => viewId), ...landable.slice(sent).map((c) => c.viewId)];
    return { ok: true, name, correlationId, applied, cleared, refused: [...refused, ...unsent.map((viewId) => ({ viewId, rejected: moved }))] };
  };
  const making: Cause = { ...stamped, replacedBy: name };
  for (const [viewId, clause] of clears) {
    const moved = movedUnder();
    if (moved !== undefined) return moved;
    clearsSent += 1;
    const r = await session.dispatch({ ...clearAction(viewId, clause, making), ...offerFor(session), correlationId }, dispatchOpts);
    // a clear of a live clause on a declared view is refused only when the history moved while it read
    if (!r.ok) {
      refused.push({ viewId, rejected: r.rejection.detail });
      continue;
    }
    /* v8 ignore next -- a landed clear always carries its commit; the arm keeps the type honest */
    if (r.commit !== undefined) { cleared.push(r.commit); standsAt = r.commit.id; }
  }
  for (const c of landable) {
    const moved = movedUnder();
    if (moved !== undefined) return moved;
    sent += 1;
    const r = await session.dispatch({ ...selectionAction(c, stamped), ...offerFor(session), correlationId }, dispatchOpts);
    // the pre-flight judges every refusal the doors know (view, columns, capability, an unaskable walk); what is
    // left is the history moving while this act read the engine, which the act refuses in its own words
    if (!r.ok) {
      refused.push({ viewId: c.viewId, rejected: r.rejection.detail });
      continue;
    }
    /* v8 ignore next -- a landed select/filter always carries its commit; the arm keeps the type honest */
    if (r.commit !== undefined) { applied.push(r.commit); standsAt = r.commit.id; }
  }
  // an apply that landed nothing did not happen: it is refused, never answered `ok`
  if (applied.length + cleared.length === 0) {
    /* v8 ignore next -- the pre-flight judged every other refusal, so an apply that landed nothing was moved under */
    return { ok: false, rejected: movedFrom(session, standsAt) ?? `"${name}" cannot be applied here — ${refused.map((r) => r.rejected).join('; ')}` };
  }
  return { ok: true, name, correlationId, applied, cleared, refused };
}

/**
 * The offer a replayed act answers when this session requires one, or nothing
 * when it does not. Recomputed per call, never once per batch: every landed
 * commit moves the cursor, and the stamp with it. WHY a replay answers the
 * offer itself: the person chose the picture; the offer is only the
 * position's stamp, not a second choice — `executePlan` keeps the same law.
 */
export function offerFor(session: LiveSession): { readonly asOf?: string } {
  return session.requireOffer ? { asOf: offerStamp(session) } : {};
}
