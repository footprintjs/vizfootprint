import { changed } from '../changeSignal.js';
import type { Landing } from './landing.js';
import { type LandedResource, markArriving, landResource } from './resources.js';
import {
  type SourceAdapter,
  openResource,
  type ResourceSnapshotOptions,
  isUnchanged,
  resourceBytes,
  isResourceRefusal,
  openSource,
  isSourceRefusal,
} from '../../source/index.js';
import { isRejection } from '../../data/index.js';
import type { RefreshOptions, ResourceRefreshOutcome, RefreshResult, RefreshOutcome } from '../refresh.js';
import { dropComputedFrom } from './derived.js';
import { type LandedPrefix, prefixOf, notGrowing } from '../growing.js';
import type { Dashboard } from './contract.js';
import { noSuchName, notReloadableMessage, journalRecord } from './journal.js';
import { notTheDeclaredTable } from '../declaredTable.js';

interface RefreshState extends Landing {
  readonly adapters: readonly SourceAdapter[];
  readonly refusedLanding: ReadonlyMap<string, string>;
  readonly growingPrefixes: Map<string, readonly LandedPrefix[]>;
}

/** Serialize reads, swaps and journal writes per dashboard. */
export function createRefresh(state: RefreshState): Dashboard['refresh'] {
  const { def, store, adapters, providers, engines, sources, journal, derived,
    derivedTables, filled, landedColumns, refusedLanding, growingPrefixes } = state;
  /**
   * Re-read ONE declared resource with the version held. A refused re-fetch
   * leaves yesterday's bytes exactly where they are — {@link landResource} is
   * called only on a landing that arrived — and says so in the carrier's own
   * reason (the table door's law, unchanged).
   *
   * It is handed the {@link LandedResource} rather than a name to look up,
   * which is why it has no "nothing landed" arm: the caller routes off the
   * landed map, so a name that reaches here has both the declaration to
   * re-open and the version to ask with.
   */
  const runResource = async (name: string, { decl, info }: LandedResource, opts: RefreshOptions): Promise<ResourceRefreshOutcome> => {
    // …and the one thing a reader deserves while it runs: that these bytes are moving
    // (`markArriving`). Written around the whole read — the open included — and taken
    // back however it ends, so no refusal can leave the word standing.
    const settled = markArriving(store, name);
    try {
      const handle = await openResource(decl, name, adapters);
      try {
        const read: ResourceSnapshotOptions & { readonly sinceVersion: string } = {
          sinceVersion: info.version,
          // absent unless the host asked: a carrier sees the same options object it always did
          ...(opts.onResourceProgress !== undefined ? { onProgress: opts.onResourceProgress } : {}),
          ...(opts.signal !== undefined ? { signal: opts.signal } : {}),
        };
        const snap = await handle.snapshot(read);
        // a carrier that cannot answer conditionally but vouches for the same version moved nothing either
        if (isUnchanged(snap) || snap.version === info.version) return { unchanged: true, version: snap.version };
        landResource(store, name, decl, snap);
        return { changed: true, from: info.version, to: snap.version, retrievedAt: snap.retrievedAt, bytes: resourceBytes(snap) };
      } finally {
        await handle.close();
      }
    } catch (e) {
      return { refused: true, reason: isResourceRefusal(e) ? e.reason : 'no-resource', message: e instanceof Error ? e.message : String(e) };
    } finally {
      settled();
    }
  };
  const run = async (which?: readonly string[], opts: RefreshOptions = {}): Promise<RefreshResult> => {
    // ONE answer per name asked: a name given twice fetches its carrier twice, and the second
    // pass reads the FIRST pass's own swap as "unchanged" — overwriting the change it just made
    const asked = [...new Set(which ?? [...Object.keys(def.data), ...Object.keys(def.resources ?? {})])];
    const out: Record<string, RefreshOutcome> = {};
    const outResources: Record<string, ResourceRefreshOutcome> = {};
    for (const table of asked) {
      // own keys only, the way `judgeProviders` reads the same map: `toString` is not a declared table
      const decl = Object.prototype.hasOwnProperty.call(def.data, table) ? def.data[table] : undefined;
      const held = Object.prototype.hasOwnProperty.call(sources, table) ? sources[table] : undefined;
      // …and a RESOURCE before the table arms, because the two namespaces are disjoint by the
      // def door's own refusal: a name that is a resource is never also a table. Routed off what
      // LANDED rather than off the declaration — a refresh re-reads what landed, and a declared
      // resource always landed — so the pair it needs arrives in one lookup.
      const heldResource = store.landed.get(table);
      if (heldResource !== undefined) {
        outResources[table] = await runResource(table, heldResource, opts);
        continue;
      }
      if (decl === undefined) {
        // an unknown name is refused as such — never described as a table with inline rows
        out[table] = { refused: true, reason: 'no-source', message: noSuchName(table, def) };
        continue;
      }
      if (decl.filledBy !== undefined) {
        // A TABLE WITH NO CARRIER (`../actFilled.ts`). `refresh()` moves carriers, and there
        // is none here: the rows come from an act, which is PERFORMED (`declareAnalysis`)
        // and never re-read. Refused in the `no-source` reason the carrier-less table
        // already answers in — the same shape, with the tail that is true of this one:
        // "inline rows never move" would be a false sentence about a table with no rows.
        out[table] = { refused: true, reason: 'no-source', message: `data["${table}"] declares no source — the act "${decl.filledBy}" fills it, and an act is performed, never refreshed` };
        continue;
      }
      if (decl.source === undefined || held === undefined) {
        // A declared source with nothing held is a landing this build REFUSED (guard 2,
        // `../declaredTable.ts`) — the only way a source table has no version. It is
        // refused again in the words the build note said, because "declares no source"
        // would be a false sentence about a table that declares one.
        const refused = refusedLanding.get(table);
        out[table] =
          refused !== undefined
            ? { refused: true, reason: 'not-the-declared-table', message: `data["${table}"]: ${refused}` }
            : { refused: true, reason: 'no-source', message: `data["${table}"] declares no source — inline rows never move` };
        continue;
      }
      // ONE PATH FOR EVERY ENGINE: open the source, take the snapshot, hand the
      // rows to the engine that holds the table and let IT compute the delta
      // (src/data/README.md, "A refresh is computed where the rows live"). The
      // provider stays the SAME object, so nothing holding a reference goes
      // stale; the memory engine swaps its arrays, the wasm engine re-lands in
      // its SQL backend — never, on refresh, the wasm table rebuilt as a memory
      // one, which would silently change the engine `dashboard.engines` names.
      const provider = providers.get(table)!;
      /* v8 ignore next 5 -- the port's law for an engine with no `replaceRows` (the stubs): no door reaches it today, because a source table
       * is routed to memory or wasm by the def door and a host provider on a source table is refused by `judgeProviders` — it is here so
       * the engine that arrives with `source` support and no reland is refused in words, never rebuilt on another engine; the sentence is pinned */
      if (provider.replaceRows === undefined) {
        out[table] = { refused: true, reason: 'not-reloadable', message: notReloadableMessage(table, engines[table] ?? provider.engine) };
        continue;
      }
      try {
        const handle = await openSource(decl.source, table, adapters);
        try {
          // the signal a host passed to `refresh` reaches a TABLE's carrier too: one word
          // for "stop this refresh", and a cancelled read leaves the rows in place, exactly
          // as a cancelled resource read leaves its bytes (absent unless the host asked)
          const snap = await handle.snapshot({ sinceVersion: held.version, ...(opts.signal !== undefined ? { signal: opts.signal } : {}) });
          // a carrier that cannot answer conditionally but vouches for the same version moved nothing either
          if (isUnchanged(snap) || snap.version === held.version) {
            out[table] = { unchanged: true, version: snap.version };
            continue;
          }
          // GUARD 2 AT THE SECOND LANDING (`../declaredTable.ts`): bytes that are not
          // this table are refused BEFORE the engine is handed them, so the rows in
          // place stay exactly where they are — a route that started answering an
          // error page never replaces yesterday's data with it.
          const notThisTable = notTheDeclaredTable(table, decl, snap.rows);
          if (notThisTable !== undefined) {
            out[table] = { refused: true, reason: 'not-the-declared-table', message: `data["${table}"]: ${notThisTable}` };
            continue;
          }
          // GUARD 3, AND ONLY FOR A TABLE THAT DECLARED IT (`../growing.ts`): does this
          // reading EXTEND the one already landed? Judged in the same place and the same
          // shape as guard 2, and for the same reason — a declaration falsified here leaves
          // the rows in place, where one falsified after the reland would have already
          // destroyed the prefix every earlier commit's extent names. The def door has
          // already made the key present and the engine memory (`../validate.ts`).
          const heldPrefix = growingPrefixes.get(table);
          let arrivedPrefix: readonly LandedPrefix[] | undefined;
          if (heldPrefix !== undefined) {
            arrivedPrefix = prefixOf(snap.rows, decl.key!);
            const broke = notGrowing(table, heldPrefix, arrivedPrefix);
            if (broke !== undefined) {
              out[table] = { refused: true, reason: 'not-growing', message: broke };
              continue;
            }
          }
          // the names the OLD rows carried, read before they go: the engine answers the new schema with the delta
          const oldCols = await provider.columns(table);
          const landed = await provider.replaceRows(table, snap.rows, decl.key !== undefined ? { key: decl.key } : {});
          if (isRejection(landed)) {
            // the engine's own words: nothing moved, and the registries below are left exactly as they were
            /* v8 ignore next -- both shipped engines quote a detail on every reland refusal; the reason is the honest fallback for a host provider that does not */
            out[table] = { refused: true, reason: 'not-reloadable', message: landed.detail ?? landed.reason };
            continue;
          }
          const arrived = new Set(landed.columns.map((c) => c.name));
          /* v8 ignore next -- the columns were listed a moment ago by the same provider; the arm keeps the type honest */
          const goneSlots = (isRejection(oldCols) ? [] : oldCols).map((c) => c.name).filter((c) => !arrived.has(c));
          // The SESSION's registries, not the engine's: a derived column is
          // REPORTED by the name a person knows, not by the slot it lived in; and
          // the registry is dropped with the rows that held it, or the session
          // would keep resolving a name the store lacks. On the wasm engine no
          // column was ever materialised (`canMaterialize: false`), so the list
          // names only columns the new bytes themselves dropped.
          const spelling = derived.logicalByPhysical(table);
          const lost = goneSlots.map((c) => spelling.get(c) ?? c);
          derived.clear(table);
          // A derived TABLE goes the same way and is reported the same way: its
          // record says which version of this parent it was cut from, and that
          // version no longer exists — so it is dropped rather than left
          // serving yesterday's rows under today's name.
          // …and every COMPUTED table that lived on those rows goes with them, whichever
          // registry it lives in and however many generations down — one fixpoint over
          // both, so the two lists are true by construction rather than by counting levels
          // (`dropComputedFrom`). An act-filled table does not vanish with its rows: it is
          // still DECLARED, so it is unlanded again and says at every read that they were
          // withdrawn.
          const { derivedLost: tablesLost, filledLost } = dropComputedFrom(derivedTables, filled, table);
          sources[table] = { ...held, version: snap.version, retrievedAt: snap.retrievedAt, rows: snap.rows.length };
          // the re-land is the second act that writes the registry (`../../data/landedColumns.ts`): the NEW version
          // beside the schema the engine answered WITH the delta — no second `columns()` call, and the old list is
          // replaced whole, because the old rows are gone. `unchanged` and a refused re-land never reach this line.
          landedColumns.set(table, snap.version, landed.columns);
          // the new prefix is held only once the rows really moved — a reland the engine
          // refused leaves the door judging the next reading against what is still landed
          if (arrivedPrefix !== undefined) growingPrefixes.set(table, arrivedPrefix);
          out[table] = { changed: true, from: held.version, to: snap.version, retrievedAt: snap.retrievedAt, rows: snap.rows.length, delta: landed.delta, ...(lost.length > 0 ? { materialisedLost: lost } : {}), ...(tablesLost.length > 0 ? { derivedLost: tablesLost } : {}), ...(filledLost.length > 0 ? { filledLost } : {}) };
        } finally {
          await handle.close();
        }
      } catch (e) {
        out[table] = { refused: true, reason: isSourceRefusal(e) ? e.reason : 'no-source', message: e instanceof Error ? e.message : String(e) };
      }
    }
    journal.push(journalRecord(asked, out, outResources));
    changed(journal);
    // the key is absent when no resource was asked (see `RefreshResult.resources`)
    return { tables: out, ...(Object.keys(outResources).length > 0 ? { resources: outResources } : {}) };
  };
  // refreshes run one after another: two overlapping ones would read each other's swap as a change of their own
  // `run` never rejects today (every table's failure is REPORTED in its outcome); the chain survives even if that changes
  let queue: Promise<unknown> = Promise.resolve();
  const refresh = (which?: readonly string[], opts?: RefreshOptions): Promise<RefreshResult> => {
    const next = queue.then(() => run(which, opts));
    /* v8 ignore next -- the settle-on-rejection arm guards an invariant no test can break */
    queue = next.catch(() => undefined);
    return next;
  };
  return refresh;
}
