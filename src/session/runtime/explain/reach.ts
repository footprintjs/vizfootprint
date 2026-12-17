import type { MatchClause } from '../../../data/index.js';
import { definitionOrder, noteHow, reachesBySource, type ReachesBySource, type ReachHows } from '../../reaches.js';
import { addressesOf, labelAt } from '../../layers.js';
import type { NarrowedAt, TravelledAt } from '../../types.js';
import type { LiveSession } from '../state.js';
import { tableReachAt, narrowedAt } from '../read/reach.js';
import { tableFor } from '../read/views.js';
import { currentGraph } from '../read/graph.js';

/**
 * THE `narrowedFor` AND `travelled` PRODUCER — for every live and remembered
 * clause, what became of it at each consumer it reached: the ones it could
 * not be judged on ({@link SelectionInfo.narrowedFor}) and the ones it
 * TRAVELLED a relation to ({@link SelectionInfo.travelled}), each keyed by
 * the SOURCE address (what `Overview.activeSelections` / `clearedSelections`
 * list) and then by the CONSUMER address. One walk, two maps: a consumer is
 * in one of them or in neither, never both — a travelled clause was judged.
 *
 * WHY it is the SAME judgement `why()` makes, everywhere: each consumer's
 * entry is `narrowedAt(clause, tableFor(consumer), reach)` — the exact call
 * `reachingCommits` makes for the view a `why({kind:'chart'})` asks about —
 * over `clausesFor(consumer)`, the exact list it walks (which answers a
 * travelled clause with `ReachingClause.via`, so the travelled map is that
 * answer grouped, never a second fold), against ONE `tableReachAt()` reading
 * for the whole walk (so two consumers can never be judged against two
 * moments). This walk merely stands at EVERY address on the map
 * (`addressesOf`: each view, each layer under its address — a layer is a
 * consumer gated on its own table) instead of one, and turns the answer
 * inside out: grouped by who SENT the clause, because that is the row the
 * overview lists.
 *
 * It used to take a second reading — `readableColumns`, the engine's own
 * column list `overview()` had awaited for its Sources projection — to close
 * the one gap `why()` could not: a table declared as bare `rows` with no
 * `columns` key is `undeclared` to the definition, and `why()` is genuinely
 * synchronous. That knowledge now lives in ONE place, written at build and
 * at each re-land (`runtime.landedColumns`) and read into `tableReachAt()`
 * itself, so this walk and `why()` judge from the same list — and the
 * mapped-aim exemption that used to live here alone (`narrowedAt`) holds for
 * both. NO engine call is made for this walk: the Sources projection's own
 * per-table read is its own, and the overview asks nothing further.
 *
 * A source with no entry is not in either map at all, so a dashboard whose
 * clauses are judgeable everywhere, over tables no relation joins, leaves
 * every overview row byte-identical.
 */
export function reachedBySource(session: LiveSession): { readonly narrowedFor: ReadonlyMap<string, Record<string, NarrowedAt>>; readonly travelled: ReadonlyMap<string, Record<string, TravelledAt>> } & ReachesBySource {
  const reach = tableReachAt(session);
  const narrowedFor = new Map<string, Record<string, NarrowedAt>>();
  const travelled = new Map<string, Record<string, TravelledAt>>();
  const hows: ReachHows = new Map(); // how each clause arrived, for `reaches` (`../../reaches.ts`)
  for (const consumer of addressesOf(session.runtime.views.values())) {
    const table = tableFor(session, consumer);
    // the consumer's declared name, by the ONE resolver and the ONE fallback order (`../../layers.ts` · labelAt) — absent when none is declared, never invented
    const label = labelAt(session.runtime.views, consumer);
    for (const c of session.clausesFor(consumer)) {
      if (c.via !== undefined) {
        // it travelled: the clause as it arrived and how — `from` stays off the row (the row IS the source's clause)
        const { from: _made, ...via } = c.via;
        const entry = travelled.get(c.from) ?? {};
        entry[consumer] = { clause: c.clause as MatchClause, via, ...(label !== undefined ? { label } : {}) }; // a travelled clause is the `match` (`clausesReaching` · `travelledTo`)
        travelled.set(c.from, entry);
        noteHow(hows, c.from, consumer, 'travelled');
        continue;
      }
      const narrowed = narrowedAt(session, c, table, reach);
      noteHow(hows, c.from, consumer, narrowed === undefined ? 'direct' : 'narrowed');
      if (narrowed === undefined) continue; // judged here — nothing to say
      const entry = narrowedFor.get(c.from) ?? {};
      entry[consumer] = { ...narrowed, ...(label !== undefined ? { label } : {}) };
      narrowedFor.set(c.from, entry);
    }
  }
  const labelOf = (address: string): string | undefined => labelAt(session.runtime.views, address);
  return { narrowedFor, travelled, ...reachesBySource({ consumers: definitionOrder(session.runtime.views, session.runtime.def.encodings), graph: currentGraph(session), live: session.activeFilters, cleared: session.clearedFilters, hows, labelOf }) };
}
