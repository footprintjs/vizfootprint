import { isClearedSelection } from '../../../branches/fold.js';
import type { LinkDecl } from '../../../links/index.js';
import { PROPOSAL_LANE, type ProseProposal, type ProseRecord, type ProseSlot } from '../../../prose/index.js';
import { layerAddressesOf } from '../../layers.js';
import { recordClause } from '../../wire.js';
import { RESERVED_PROBE_FIELDS } from '../../namespaces.js';
import {
  ENCODING_VIEW_PREFIX,
  LAYOUT_VIEW_PREFIX,
  LINK_VIEW_PREFIX,
  isEncodingSet,
  encodingSetOf,
  PROSE_VIEW_PREFIX,
  clearsOf,
} from '../../../branches/index.js';
import type { LiveSession } from '../state.js';
import { dropSelection } from '../changes/clear.js';
import { branchPath, noteFoldCommits } from './lineage.js';
import { holdsView } from '../read/views.js';
import { foldProse, foldProposal } from '../text/fold.js';

/**
 * Rebuild the resolved selection fold (active filters + their input-selection
 * commit ids) as the PURE fold of the branch path root→cursor. Only real view
 * probes fold into the selection; annotation/analysis/encoding commits (whose
 * viewIds are not declared views) and reserved-field commits are inert. A
 * cleared interval drops the view's filter, exactly as `doProbe` does live.
 *
 * Also rebuilds `activeEncodings` (the `reencode` verb's fold, SPEC Q6 8th
 * verb): seeded from each declared view's `initial` map AND from each of its
 * LAYERS' (under the layer's address), then overridden by every `encoding:`
 * commit on the path, in order — so `seek` restores whatever channel→field
 * mapping was live at that point in history, and a declared layer binding is
 * still there afterwards because no commit ever moved it.
 */
export function rebuildFold(session: LiveSession, cursorId: string | null): void {
  session.travelWrites += 1; // counted with the record writes, so a rebuilt fold never reuses a set worked out before it — a guard: no known case gets past the key's other inputs
  session.activeFilters.clear();
  session.activeFilterCommits.clear();
  session.clearedFilters.clear();
  session.activeEncodings.clear();
  session.activeEncodingCommits.clear();
  session.activeLinks.clear();
  session.activeLinkCommits.clear();
  session.activeLayouts.clear();
  session.activeLayoutCommits.clear();
  for (const view of session.runtime.views.values()) {
    if (view.encoding?.initial) session.activeEncodings.set(view.viewId, Object.freeze({ ...view.encoding.initial }));
    // THE FRAME IS ITS LAYERS, for the encoding plane too. The fold is keyed by
    // ADDRESS — the same addresses `activeSelections` and `addressesOf` use — so
    // a layer's declared axes seed it under the layer's address exactly as a
    // view's do under the view's id. WHY: a layer's bindings ARE declared on the
    // layer, and the desk that draws the layer must read them where every other
    // binding is read; before this, a layered view with no view-level `initial`
    // (a frame) answered nothing at all and each host carried the axes as
    // literals of its own. `activeEncodingCommits` stays unseeded, as it always
    // was: a declared binding has no commit, and a layer has no later one either.
    for (const [address, layer] of layerAddressesOf(view)) if (layer.initial) session.activeEncodings.set(address, Object.freeze({ ...layer.initial }));
  }
  session.activeProse.clear();
  session.activeProposals.clear();
  for (const [viewId, slots] of session.runtime.prose) session.activeProse.set(viewId, new Map(Object.entries(slots) as [ProseSlot, ProseRecord][]));
  for (const rec of branchPath(session, cursorId)) {
    if (rec.viewId.startsWith(LINK_VIEW_PREFIX)) {
      // Layer 4: an edited edge, last-wins per edge id; null un-declares it
      const id = rec.viewId.slice(LINK_VIEW_PREFIX.length);
      if (rec.value === null) {
        session.activeLinks.delete(id);
        session.activeLinkCommits.delete(id); // R4: the commit-id twin is cleared WITH its value — an un-declared edge shapes nothing
      } else {
        session.activeLinks.set(id, rec.value as LinkDecl);
        session.activeLinkCommits.set(id, rec.id);
      }
      continue;
    }
    if (rec.viewId.startsWith(ENCODING_VIEW_PREFIX)) {
      const targetViewId = rec.viewId.slice(ENCODING_VIEW_PREFIX.length);
      const current = session.activeEncodings.get(targetViewId) ?? {};
      // a binding set (the `*` marker) carries several channels in one commit
      const landedChannels = isEncodingSet(rec) ? encodingSetOf(rec) : { [rec.field]: String(rec.value) };
      session.activeEncodings.set(targetViewId, Object.freeze({ ...current, ...landedChannels }));
      noteFoldCommits(session, session.activeEncodingCommits, targetViewId, Object.keys(landedChannels), rec.id); // R4
      continue;
    }
    // LY-1: the layout fold — last-wins per (scope, prop), exactly like the
    // encoding fold above, so seek/switchPath restore the OLD arrangement.
    // No initial seeding: an empty scope means "the consumer's default".
    if (rec.viewId.startsWith(PROSE_VIEW_PREFIX)) {
      const viewId = rec.viewId.slice(PROSE_VIEW_PREFIX.length);
      if (rec.field.endsWith(PROPOSAL_LANE)) foldProposal(session, viewId, rec.field.slice(0, -PROPOSAL_LANE.length) as ProseSlot, rec.value as ProseProposal, rec.id);
      else foldProse(session, viewId, rec.field as ProseSlot, rec.value === null ? null : (rec.value as ProseRecord));
      continue;
    }
    if (rec.viewId.startsWith(LAYOUT_VIEW_PREFIX)) {
      const scope = rec.viewId.slice(LAYOUT_VIEW_PREFIX.length);
      const current = session.activeLayouts.get(scope) ?? {};
      session.activeLayouts.set(scope, Object.freeze({ ...current, [rec.field]: String(rec.value) }));
      noteFoldCommits(session, session.activeLayoutCommits, scope, [rec.field], rec.id); // R4
      continue;
    }
    // a clear of several selections as one act: each view it names drops its selection, exactly as its own clear would
    for (const cleared of clearsOf(rec)) dropSelection(session, cleared.viewId, rec);
    if (!holdsView(session, rec.viewId)) continue; // skip annotation:/analysis: commits (a layer address is a view's place, and folds)
    if (RESERVED_PROBE_FIELDS.has(rec.field)) continue;
    if (isClearedSelection(rec)) {
      // a cleared interval, cell, match — or point — drops the filter (ONE rule, shared with the branch fold);
      // what it WAS is kept for the edges whose `onClear` says leave or excludeAll
      dropSelection(session, rec.viewId, rec);
    } else {
      session.clearedFilters.delete(rec.viewId);
      session.activeFilters.set(rec.viewId, recordClause(rec));
      session.activeFilterCommits.set(rec.viewId, rec.id);
    }
  }
}
