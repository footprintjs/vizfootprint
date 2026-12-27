import type { DashboardDef } from '../types.js';
import type { BuildDashboardAsyncOptions, Dashboard } from './contract.js';
import { validateForBuild, DashboardDefError } from '../validate.js';
import { broughtFrom, type Brought } from '../builtin/calculations.js';
import { judgeHostOptions } from './hostOptions.js';
import { buildProvider, learnLanded, versionOf } from './providers.js';
import { wasmBackend, type WasmBackend, wasmRowBytes } from '../wasmBackend.js';
import { AsyncResourceBytes } from '../asyncResourceBytes.js';
import { sealDefinition } from '../seal.js';
import { DEFAULT_AVAILABLE, hostProviderNote, resolveEngine, statsOf, wasmFailedNote } from './engines.js';
import type { SourceInfo } from '../../source/index.js';
import type { RefreshRecord } from '../refresh.js';
import {
  type DataProvider,
  type Engine,
  type ResolvedEngine,
  memoryProvider,
  LandedColumns,
  DerivedColumnStore,
} from '../../data/index.js';
import { resourceStore, landResource } from './resources.js';
import { readResource, readSource } from './carriers.js';
import { type LandedPrefix, prefixOf } from '../growing.js';
import { unlandedProvider, notTheDeclaredTable } from '../declaredTable.js';
import { unfilledTableRefusal } from '../actFilled.js';
import { derivedTableSlots, filledTableSlots } from './derived.js';
import { createRefresh } from './refresh.js';
import { assemble } from './assemble.js';

/**
 * The same build, awaiting every declared source: each table's `source` is
 * opened with the adapters the host brought (`inline` is always known), its
 * snapshot becomes a memory table, and what the adapter vouched for — version,
 * retrieval time, row count — is kept as the table's provenance.
 */
export async function buildDashboardAsync(def: DashboardDef, options: BuildDashboardAsyncOptions = {}): Promise<Dashboard> {
  const problems = validateForBuild(def);
  if (problems.length) throw new DashboardDefError(problems);
  const hostProblems = judgeHostOptions(def, options);
  if (hostProblems.length) throw new DashboardDefError(hostProblems);
  const calculations = broughtFrom(options.analyses);
  const wasm = wasmBackend(options.openSqlConnection, undefined, options.wasmLimits);
  try {
    return await assembleAsync(def, options, calculations, wasm);
  } catch (error) {
    await wasm.close();
    throw error;
  }
}

async function assembleAsync(def: DashboardDef, options: BuildDashboardAsyncOptions, calculations: Brought, wasm: WasmBackend): Promise<Dashboard> {
  // An async build keeps the named inline bytes for its final comparison across adapter waits.
  const namedBytes = new AsyncResourceBytes();
  const revision = sealDefinition(def, namedBytes.remember);
  const available = options.availableEngines ?? DEFAULT_AVAILABLE;
  const notes: string[] = [];
  const sources: Record<string, SourceInfo> = {};
  const journal: RefreshRecord[] = []; // the data journal — refreshes, oldest first
  const providers = new Map<string, DataProvider>();
  const engines: Record<string, Engine> = {};
  // Read resources before tables. Only Dashboard.resource exposes a landed body.
  const store = resourceStore();
  for (const [name, decl] of Object.entries(def.resources ?? {})) {
    const { via, snapshot } = await readResource(decl, name, options.sources ?? [], options.onResourceProgress);
    namedBytes.admit(name, via, snapshot);
    landResource(store, name, decl, snapshot, via);
  }
  // Table → the sentence its landing was refused in (`../declaredTable.ts`, guard 2).
  // The ONE thing the refresh door needs from this loop: a table with a source and no
  // `sources` entry is a refused landing, and it must be refused again in those words
  // rather than described as a table that declares no source.
  const refusedLanding = new Map<string, string>();
  // Table → what its last landing left behind, for the tables that declared
  // `arrival: 'growing'` (`../growing.ts`). Present is the whole test: a table in
  // this map is one the refresh door holds to its declaration, and one whose
  // extent a commit records.
  const growingPrefixes = new Map<string, readonly LandedPrefix[]>();
  for (const [table, source] of Object.entries(def.data)) {
    const host = options.providers?.[table];
    if (host !== undefined) {
      // the same seam here, and the source is never opened for it: the judge
      // above refuses a host provider on a table that declares one, so there is
      // nothing to fetch and nothing to discard
      engines[table] = host.engine;
      providers.set(table, host);
      notes.push(hostProviderNote(table, host.engine, source.engine ?? 'memory'));
      continue;
    }
    if (source.filledBy !== undefined) {
      // A TABLE WITH NO CARRIER (`../actFilled.ts`): there is nothing to decode, nothing to
      // fetch and no engine to route — the rows arrive from the ACT, into a memory slot the
      // act's own commit names (`../../data/filledTables.ts`). What is installed here is the
      // refusal a read gets until then: the ONE unlanded provider, saying which act it waits
      // for. And no `sources` entry, for the reason a refused landing has none — nothing
      // vouched for rows that have not come.
      engines[table] = 'memory';
      providers.set(table, unlandedProvider('memory', unfilledTableRefusal(table, source.filledBy)));
      continue;
    }
    if (source.source !== undefined) {
      // the carrier's refusal is the def's problem, in the same shape the sync door raises it
      const snap = await readSource(source.source, table, options.sources ?? []);
      // A source table's rows go wherever its engine reads them: into this process,
      // or into the SQL backend — which is why a source may declare "wasm" at all
      // (../../def/README.md, "A source table and the wasm engine").
      const resolved: ResolvedEngine = source.engine === 'wasm' ? 'wasm' : 'memory';
      engines[table] = resolved;
      // …but FIRST, are these the DECLARED table's bytes at all (`../declaredTable.ts`,
      // guard 2)? Judged before they land anywhere: no engine receives them, nothing
      // vouches for them (`sources[table]` stays absent), the note carries the whole
      // sentence and this table's provider refuses every read in it. Never a throw —
      // that would lose the tables that did land (`../wasmBackend.ts`, law 3).
      const notThisTable = notTheDeclaredTable(table, source, snap.rows);
      if (notThisTable !== undefined) {
        notes.push(`data["${table}"]: ${notThisTable}`);
        refusedLanding.set(table, notThisTable);
        providers.set(table, unlandedProvider(resolved, notThisTable));
        continue;
      }
      providers.set(
        table,
        source.engine === 'wasm'
          ? wasm.provider(table, wasmRowBytes(snap.rows), source.layout)
          : memoryProvider(snap.rows, { tableName: table, ...(source.layout ? { layout: source.layout } : {}) }),
      );
      sources[table] = {
        format: source.source.format,
        via: source.source.via,
        // an inline payload is never repeated; a locator is
        ...(source.source.via !== 'inline' && typeof source.source.at === 'string' ? { at: source.source.at } : {}),
        version: snap.version,
        retrievedAt: snap.retrievedAt,
        rows: snap.rows.length,
        // …and the EXTENT tag, carried only when it is true: `rows` above is this
        // reading's extent rather than a total (`../../source/types.ts` · SourceInfo.arrival)
        ...(source.source.arrival === 'growing' ? { arrival: 'growing' as const } : {}),
      };
      // the FIRST extent, and what the second reading is judged against (the def door
      // has already made `key` present on a growing table — `../validate.ts`)
      if (source.source.arrival === 'growing') growingPrefixes.set(table, prefixOf(snap.rows, source.key!));
      continue;
    }
    const engine = resolveEngine(source.engine, () => statsOf(source), available, table, notes);
    engines[table] = engine;
    providers.set(table, buildProvider(engine, table, source, wasm));
  }
  // THE DOOR THAT CAN AWAIT, DOES: every wasm table's bytes land here, so a caller
  // who asked for this door is handed an engine that has already answered its first
  // question. A landing that failed is a NOTE and a refused read — never a throw
  // past this door, which would lose the tables that did land.
  for (const outcome of await wasm.settle()) {
    if ('failed' in outcome && !wasm.startupFailure) notes.push(wasmFailedNote(outcome.table, outcome.failed));
  }
  // …and with every table landed, what each engine holds is learned ONCE, here
  // (`learnLanded`): one `columns()` call per table, beside the version its
  // source vouched for. Sequential on purpose — the wasm tables share one
  // connection, and a build is not the place to find out how it likes concurrent
  // describes; a table whose landing failed answers a refusal and writes nothing.
  const landedColumns = new LandedColumns();
  for (const [table, provider] of providers) await learnLanded(landedColumns, table, provider, versionOf(sources, table));
  const adapters = options.sources ?? [];
  // Which table-store slots hold TRACE-derived columns (src/data/README.md).
  // Dashboard-scoped because the stores are: two sessions write into one
  // provider. A refresh replaces a table's ROWS, so it drops that table's slots.
  const derived = new DerivedColumnStore();
  // …and the tables an aggregate cut from them, on the same reasoning one level out.
  const derivedTables = derivedTableSlots(providers);
  // …and the DECLARED tables an act fills, on the same reasoning at the other door (../actFilled.ts).
  const filled = filledTableSlots(providers);
  const landing = { def, store, providers, engines, sources, journal, derived, derivedTables, filled, landedColumns };
  const refresh = createRefresh({ ...landing, adapters, refusedLanding, growingPrefixes });
  const dashboard = assemble({ ...landing, revision, options, calculations, notes, wasm, refresh });
  namedBytes.verify(def);
  return dashboard;
}
