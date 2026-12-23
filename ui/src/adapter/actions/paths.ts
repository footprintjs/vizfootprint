import type { AdoptSummaryView } from '../model/state.js';
import { mapCompareResult, type RawCompareResult } from '../compareView.js';
import type { RawAdoptResult } from '../session/sources.js';
import type { SessionView } from '../session/contract.js';
import type { ActionContext } from './context.js';

/**
 * TL-1 — turn an `adoptPath` answer into the numbers a person reads: how many
 * steps landed, how many were honestly skipped (and why), how many collided.
 * A refusal keeps its reason (the session's gap detail, or a transport error) —
 * the UI must never show "adopted" when nothing happened.
 */
export function summarizeAdopt(name: string, raw: RawAdoptResult): AdoptSummaryView {
  if (raw.ok !== true) {
    return {
      ok: false,
      path: name,
      applied: 0,
      skipped: 0,
      conflicts: 0,
      skippedReasons: [],
      reason: raw.gap?.detail ?? raw.error ?? 'the adopt was refused',
      ...(raw.status === 'unknown' && { status: raw.status }),
    };
  }
  const steps = raw.steps ?? [];
  return {
    ok: true,
    path: raw.path ?? name,
    applied: raw.applied ?? 0,
    skipped: raw.skipped ?? 0,
    conflicts: (raw.conflicts ?? []).length,
    skippedReasons: steps.filter((s) => !s.applied).map((s) => s.skippedReason ?? 'skipped'),
  };
}

type PathActions = Pick<
  SessionView,
  | 'switchPath'
  | 'renamePath'
  | 'newPathAt'
  | 'compare'
  | 'bringOver'
  | 'undo'
  | 'archivePath'
  | 'restorePath'
  | 'discardFromHere'
  | 'adoptPath'
>;

export function pathActions(context: ActionContext): PathActions {
  const { source, as, endpoints, doFetch, postJson, postForJson, afterAction } = context;

  return {
    // ── named paths (BR-2): sessionSource calls the BR-1 methods directly; the
    // poll source POSTs to the OWN endpoints (see the PollEndpoints contract).
    // A rejected call lands as a typed gap in the next snapshot — never a throw.
    async switchPath(name) {
      if (source.kind === 'session') source.session.switchPath(name, as);
      else await postJson(endpoints.paths, { action: 'switch', name });
      await afterAction();
    },

    async renamePath(from, to) {
      if (source.kind === 'session') source.session.renamePath(from, to, as);
      else await postJson(endpoints.paths, { action: 'rename', from, to });
      await afterAction();
    },

    async newPathAt(commitId, name) {
      if (source.kind === 'session') source.session.newPathAt(commitId, name, as);
      else await postJson(endpoints.paths, { action: 'new', commitId, name });
      await afterAction();
    },

    async compare(aRef, bRef) {
      // read-only: no afterAction — comparing never moves the cursor or head
      if (source.kind === 'session') {
        const raw = await Promise.resolve(source.session.compare(aRef, bRef));
        return mapCompareResult(raw as RawCompareResult);
      }
      try {
        const res = await doFetch(endpoints.compare, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ a: aRef, b: bRef }),
        });
        if (!res.ok) return { ok: false, reason: `the compare endpoint answered ${res.status}` };
        return mapCompareResult((await res.json()) as RawCompareResult);
      } catch {
        return { ok: false, reason: 'could not reach the compare endpoint' };
      }
    },

    async bringOver(commitId) {
      if (source.kind === 'session') await Promise.resolve(source.session.bringOver(commitId, { as }));
      else await postJson(endpoints.bringOver, { commitId });
      await afterAction();
    },

    async undo(commitId) {
      if (source.kind === 'session') await Promise.resolve(source.session.undo(commitId, { as }));
      else await postJson(endpoints.undo, { commitId });
      await afterAction();
    },

    // ── the trail lifecycle (TL-1): the three hiding/rewinding actions are
    // fire-and-reconcile like switchPath (a refusal shows up as a typed gap in
    // the next snapshot); `adoptPath` is the one whose ANSWER the UI reads back.
    async archivePath(name) {
      if (source.kind === 'session') source.session.archivePath(name, { as });
      else await postJson(endpoints.paths, { action: 'archive', name });
      await afterAction();
    },

    async restorePath(name) {
      if (source.kind === 'session') source.session.restorePath(name, { as });
      else await postJson(endpoints.paths, { action: 'restore', name });
      await afterAction();
    },

    async discardFromHere(commitId) {
      if (source.kind === 'session') source.session.discardFromHere({ ...(commitId !== undefined ? { at: commitId } : {}), as });
      else await postJson(endpoints.paths, { action: 'discard', ...(commitId !== undefined ? { commitId } : {}) });
      await afterAction();
    },

    async adoptPath(name) {
      let raw: RawAdoptResult;
      if (source.kind === 'session') {
        raw = await Promise.resolve(source.session.adoptPath(name, { as }));
      } else {
        raw = await postForJson(endpoints.paths, { action: 'adopt', name });
      }
      await afterAction();
      return summarizeAdopt(name, raw);
    },
  };
}
