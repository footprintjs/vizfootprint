import { changed } from '../changeSignal.js';
import {
  type DashboardDef,
  type FdrStepper,
  type SavedStore,
  type BookmarkStore,
  type CommitIdStore,
  type RelationEdge,
  type RegisteredAnalysis,
  type CapabilityDecl,
  type ViewEncodingDecl,
  type ViewDecl,
  type DispatchVerb,
  type IntentClass,
  DEFAULT_INTENTS,
  type DashboardRuntime,
} from '../types.js';
import { createLordPlusPlus, createAlphaInvesting } from '../../fdr/index.js';
import type { BuildDashboardOptions, Dashboard } from './contract.js';
import type { Landing } from './landing.js';
import type { ResourceRefreshOutcome, RefreshOutcome, RefreshResult } from '../refresh.js';
import type { WasmBackend } from '../wasmBackend.js';
import { DEFAULT_RELATION_KIND } from '../relations.js';
import { registerAnalysisSlot } from '../register.js';
import { absenceByTable, keysByTable, unnamedTable } from '../builtinAnalyses.js';
import { withFacetBinding } from '../facet.js';
import { voiceOf, materializeLinks } from '../../links/index.js';
import { ownRowsOf, layerLinkViewOf } from '../layers.js';
import { layerAddress } from '../layerAddress.js';
import { tableReachOf } from '../tableReach.js';
import { engineInfo } from '../wasmStartup.js';
import { wasmLazyNote } from './engines.js';
import { resolveFacets } from '../../encoding/index.js';
import { deepFreeze } from '../../detach/index.js';
import { noSuchName, journalRecord } from './journal.js';
import { restoreSavedInto, restoreBookmarksInto } from '../restore.js';
import { createInteractionSession } from '../../session/session.js';
import { dashboardChecks } from './checks.js';

function makeFdrStepperFactory(def: DashboardDef): () => FdrStepper {
  const fdr = def.fdr;
  const alpha = fdr?.alpha ?? 0.05;
  if (!fdr || fdr.procedure === 'LORD++') {
    return () =>
      createLordPlusPlus({
        alpha,
        ...(fdr?.w0 !== undefined ? { w0: fdr.w0 } : {}),
        ...(fdr?.gamma !== undefined ? { gamma: fdr.gamma } : {}),
      });
  }
  return () =>
    createAlphaInvesting({
      alpha,
      ...(fdr.w0 !== undefined ? { w0: fdr.w0 } : {}),
      ...(fdr.omega !== undefined ? { omega: fdr.omega } : {}),
    });
}

interface Assembly extends Landing {
  readonly revision: string;
  readonly options: BuildDashboardOptions;
  readonly notes: readonly string[];
  readonly wasm: WasmBackend;
  readonly refresh?: Dashboard['refresh'];
}

/**
 * Everything after the providers exist — ONE assembly for both builders.
 *
 * `refresh` is passed IN rather than layered on afterwards. It used to be
 * layered on (`{ ...dashboard, refresh }` in the async builder), and spreading
 * an object EVALUATES its getters: the moment `sources` became a getter that
 * reads live state, the async dashboard froze a build-time snapshot of it and
 * never saw a refresh again. One object literal, built once, cannot go wrong
 * that way.
 */
export function assemble(input: Assembly): Dashboard {
  const { def, revision, options, providers, engines, sources, store, notes, journal,
    derived, derivedTables, filled, landedColumns, wasm, refresh } = input;
  const saved: SavedStore = { list: [], minted: 0 }; // saved selections: logic beside the log, shared by every session (the counter rides the store: it outlives every session)
  const bookmarks: BookmarkStore = { list: [], minted: 0 }; // bookmarks: names on moments beside the log, shared by every session
  // the commit-id counter: beside those two stores because those two stores POINT AT commit ids
  // across sessions — an id must therefore be unique per dashboard, not per session
  const commitIds: CommitIdStore = { minted: 0 };
  // the session-id counter, on the same reasoning one line up: a session id
  // names a session ACROSS the dashboard (a served answer's `basis.session`
  // says which one folded it), so it is minted per dashboard, never per session
  const sessionIds = { minted: 0 };
  const tables = [...providers.keys()];
  const keys: Record<string, string> = Object.fromEntries(Object.entries(def.data).flatMap(([t, d]) => (d.key !== undefined ? [[t, d.key]] : [])));
  // WHY: the materialized-links precedent — the default `kind` is written onto the runtime, not back into the def,
  // so a reader never re-derives it and the def stays byte-identical to what was declared
  const relations: RelationEdge[] = (def.relations ?? []).map((r) => ({ from: { ...r.from }, to: { ...r.to }, kind: r.kind ?? DEFAULT_RELATION_KIND, ...(r.label !== undefined ? { label: r.label } : {}), ...(r.end !== undefined ? { end: r.end } : {}) }));
  const defaultTable = def.defaultTable ?? tables[0]!;

  // ── promote declared analyses (L3) ──
  const analyses = new Map<string, RegisteredAnalysis>();
  for (const [id, slot] of Object.entries(def.analyses ?? {})) {
    // the def's relations ride along: a `bringOver` record reads its joins off
    // them (law 6), and a `derive` record reads its table's absence vocabulary
    // off the same context for the same reason; a record that names no table is
    // about the one its act reads, and a declared analysis reads the default one
    analyses.set(id, registerAnalysisSlot(id, slot, { relations, absence: absenceByTable(def.data), keys: keysByTable(def.data), ...unnamedTable(tables, defaultTable) }));
  }

  // ── declared views + capability envelope + encoding surface ──
  const capabilityByView = new Map<string, CapabilityDecl>();
  for (const cap of def.capabilities ?? []) capabilityByView.set(cap.viewId, cap);
  const encodingByView = new Map<string, ViewEncodingDecl>();
  for (const enc of def.encodings ?? []) encodingByView.set(enc.viewId, withFacetBinding(enc, enc.facet));
  // a grain is declared WHERE THE MARKS ARE, so `grains[]` is keyed by ADDRESS: a view's own id, or a layer's (../README.md, law 6c)
  const grainAt = new Map((def.grains ?? []).map((g) => [g.viewId, g.keys] as const));
  // a picture view draws a declared resource, not rows (../pictures.ts): it carries its picture and has no voice
  const pictureByView = new Map((def.pictures ?? []).map((p) => [p.viewId, p] as const));
  const views = new Map<string, ViewDecl>();
  for (const [viewId, meta] of Object.entries(def.actors)) {
    views.set(viewId, {
      viewId,
      meta,
      ...(capabilityByView.has(viewId) ? { capability: capabilityByView.get(viewId)! } : {}),
      ...(grainAt.has(viewId) ? { grain: grainAt.get(viewId)! } : {}),
      ...(encodingByView.has(viewId) ? { encoding: encodingByView.get(viewId)! } : {}),
      // WHY: the def is deep-frozen at build, so the declared list IS the frozen resolved list; the key is absent on a view that declared none (byte-identical to a view built before layers existed)
      ...(encodingByView.get(viewId)?.layers !== undefined ? { layers: encodingByView.get(viewId)!.layers! } : {}),
      ...(pictureByView.has(viewId) ? { picture: pictureByView.get(viewId)! } : {}),
    });
  }

  // ── dual-intent resolver ──
  const intents: Record<DispatchVerb, IntentClass> = { ...DEFAULT_INTENTS };
  for (const decl of def.agent?.intents ?? []) intents[decl.verb] = decl.intent;

  const makeFdrStepper = makeFdrStepperFactory(def);

  // ── layer 4: the link graph, materialized once (the default rule written out; declared edges override in place) ──
  // the views first, then every layer as its own node under its address (the default rule writes no edge within a frame — src/links/materialize.ts)
  const linkViews = [...views.values()].map((v) => ({
    viewId: v.viewId,
    voice: voiceOf(v.capability, { hasEncodingSurface: v.encoding !== undefined, picture: v.picture !== undefined }),
    // the ROWS this address reads: the DEFAULT table (a layerless view, or a layered one that binds something of
    // its own) — the rows the reach law judges an edge into it against — or NONE, and then the frame is its layers
    // (`../layers.ts` · `readsOwnTable`, the ONE owner; `frame` lists the readers, and no default edge touches it).
    // A PICTURE reads none and says so (`LinkView.picture`): no edge goes into or out of it.
    ...(v.picture !== undefined ? { picture: true as const } : ownRowsOf(v.viewId, { layers: v.layers, initial: v.encoding?.initial }, defaultTable)),
    ...(v.encoding !== undefined ? { channels: v.encoding.channels } : {}),
    // …and the GRAIN declared at this address, which a FRAME never has: it draws no marks, so the def door refused one there
    ...(v.grain !== undefined ? { grain: v.grain } : {}),
  }));
  const voiceByView = new Map(linkViews.map((lv) => [lv.viewId, lv.voice] as const)); // read once per layer: the voice is already computed, never re-derived
  const layerViews = [...views.values()].flatMap((v) => (v.layers ?? []).map((layer) => layerLinkViewOf(v.viewId, layer, voiceByView.get(v.viewId)!, grainAt.get(layerAddress(v.viewId, layer.layerId)))));
  // the reach law's evidence, read off the def ONCE by the owner both doors share (../tableReach.ts)
  const links = materializeLinks([...linkViews, ...layerViews], def.links ?? [], def.linkDefault ?? 'crossfilter', tableReachOf(def));

  const info = engineInfo(engines, notes, () => wasm.startupFailure, wasmLazyNote);
  const runtime: DashboardRuntime = {
    def,
    revision,
    sessionIds,
    defaultTable,
    tables,
    providerFor: (table) => providers.get(table),
    get engines() { return info().engines; },
    analyses,
    views,
    links,
    encoding: {
      rules: def.encodingRules ?? {},
      ports: options.encoding ?? {},
      facetsOf: (table, cols) => resolveFacets(cols, def.data[table]!), // every runtime table is a def table
    },
    prose: new Map((def.prose ?? []).map((p) => [p.viewId, p.slots] as const)),
    sources,
    hostTables: new Set(Object.keys(def.data).filter((table) => options.providers?.[table] !== undefined)),
    // the FACTS only — the runtime is what every session holds, and a session serves an overview (`../types.ts` · `DashboardRuntime.resources`)
    resources: store.info,
    get notes() { return info().notes; },
    keys,
    relations,
    journal,
    saved,
    bookmarks,
    commitIds,
    derived,
    derivedTables: derivedTables.store,
    landedColumns, // written by the two doors above and the refresh door; read by the session's synchronous judges (`../../session/runtime/read/reach.ts` · `tableReachAt`)
    landDerivedTable: (table, rows) => derivedTables.land(table, rows),
    filledTables: filled.store,
    landFilledTable: (table, rows) => filled.land(table, rows),
    makeFdrStepper,
    fdrProcedure: def.fdr?.procedure ?? 'LORD++',
    fdrAlpha: def.fdr?.alpha ?? 0.05,
    intentOf: (verb) => intents[verb],
  };

  // the other build-time constants, on the same reasoning as the def
  deepFreeze(engines);
  deepFreeze(keys);
  deepFreeze(relations);
  deepFreeze(notes);

  return {
    def,
    revision,
    get engines() { return info().engines; },
    // `sources` is the one build-time record that MOVES — `refresh()` replaces
    // a table's entry — so a reader gets a frozen COPY, not the live object.
    get sources() {
      return deepFreeze({ ...sources });
    },
    // …and `resources` moves the same way, for the same reason: `refresh()` replaces an entry
    get resources() {
      return deepFreeze({ ...store.info });
    },
    // The ONE door to the bytes, and it is in-process: nothing here is copied,
    // because the snapshot is already the carrier's own answer and a host hands
    // it straight to a renderer. A name this def does not declare (or one whose
    // landing was refused) answers `undefined` — never an empty body, which a
    // renderer would draw as a structure with no atoms.
    resource: (name) => store.bodies.get(name),
    get notes() { return info().notes; },
    // a synchronous dashboard holds inline sources only, which never move; a table with no source has nothing to refresh —
    // the answer is still journaled, so the tab can say "asked at 14:02: unchanged" instead of nothing.
    // It takes no `RefreshOptions` on purpose: an inline payload is the def's own text, so there is
    // nothing arriving to report and nothing in flight to cut off (see {@link RefreshOptions}).
    refresh: refresh ?? (async (which) => {
      const asked = [...new Set(which ?? [...Object.keys(def.data), ...Object.keys(def.resources ?? {})])];
      // a synchronous dashboard holds INLINE resources only (every other via is refused at its door),
      // and an inline payload is the def's own text: it answers unchanged, like an inline table.
      // Routed off what LANDED, like the async door beside it, so the version arrives with the name
      const askedResources = asked.flatMap((n) => {
        const held = store.landed.get(n);
        return held === undefined ? [] : [[n, { unchanged: true, version: held.info.version }] as const];
      });
      const outResources: Record<string, ResourceRefreshOutcome> = Object.fromEntries(askedResources);
      const isResource = new Set(askedResources.map(([n]) => n));
      const tables: Record<string, RefreshOutcome> = Object.fromEntries(
        asked
          .filter((t) => !isResource.has(t))
          .map((t) => [
            t,
            // own keys only: `toString` is a member of every object, and no table anybody declared
            !Object.prototype.hasOwnProperty.call(def.data, t)
              ? { refused: true, reason: 'no-source', message: noSuchName(t, def) }
              : Object.prototype.hasOwnProperty.call(sources, t)
                ? { unchanged: true, version: sources[t]!.version }
                : { refused: true, reason: 'no-source', message: `data["${t}"] declares no source — inline rows never move` },
          ]),
      );
      const result: RefreshResult = { tables, ...(askedResources.length > 0 ? { resources: outResources } : {}) };
      journal.push(journalRecord(asked, result.tables, outResources));
      changed(journal);
      return result;
    }),
    journal: () => Object.freeze([...journal]), // the entries are already frozen; the list is a fresh one each read
    saved: () => saved.list.map((c) => structuredClone(c)), // a host gets its own copies, never the store's objects
    // A saved condition can target a declared layer on a different table.
    restoreSaved: (list) => restoreSavedInto(saved, list, new Set([...views.keys(), ...layerViews.map(layer => layer.viewId)]), commitIds),
    bookmarks: () => bookmarks.list.map((t) => ({ ...t })),
    restoreBookmarks: (list) => restoreBookmarksInto(bookmarks, list, commitIds),
    createSession: (opts) => createInteractionSession(runtime, opts),
    // the ONE thing this build owns outside this process (../wasmBackend.ts, law 4)
    close: () => wasm.close(),
    ...dashboardChecks(runtime, providers),

  };
}
