import type { DashboardDef } from '../types.js';
import type { BuildDashboardOptions, Dashboard } from './contract.js';
import { validateForBuild, DashboardDefError } from '../validate.js';
import { judgeProviders, judgeAvailableEngines, buildProvider, learnLanded, versionOf } from './providers.js';
import { sealDefinition } from '../seal.js';
import { DEFAULT_AVAILABLE, hostProviderNote, resolveEngine, statsOf, wasmLazyNote } from './engines.js';
import { type SourceInfo, inlineResource, decodeRows, inlineVersion } from '../../source/index.js';
import type { RefreshRecord } from '../refresh.js';
import { wasmBackend } from '../wasmBackend.js';
import { type DataProvider, type Engine, memoryProvider, LandedColumns, DerivedColumnStore } from '../../data/index.js';
import { resourceStore, landResource } from './resources.js';
import { unlandedProvider } from '../declaredTable.js';
import { unfilledTableRefusal } from '../actFilled.js';
import { startupProvider } from '../wasmStartup.js';
import { assemble } from './assemble.js';
import { derivedTableSlots, filledTableSlots } from './derived.js';

/**
 * Validate a def and resolve it into a live {@link Dashboard}. Throws
 * {@link DashboardDefError} on a malformed def (the R12 gate) — nothing is
 * built, no engine is touched, no analysis is promoted.
 */
export function buildDashboard(def: DashboardDef, options: BuildDashboardOptions = {}): Dashboard {
  const problems = validateForBuild(def);
  if (problems.length) throw new DashboardDefError(problems);
  // the host's own options — the providers it brought and the engines it says it has — judged with the def, before a table is built
  const hostProblems = [...judgeProviders(def, options.providers), ...judgeAvailableEngines(options.availableEngines)];
  if (hostProblems.length) throw new DashboardDefError(hostProblems);
  // ONCE, over the validated def, frozen first, before a table is built or an engine opened: a def with no canonical text is refused here
  const revision = sealDefinition(def);
  // What this door cannot do for a source table, one sentence per table: its bytes
  // must be FETCHED (an await), or LANDED in a SQL backend (also an await).
  const asyncOnly: string[] = [];
  for (const [table, src] of Object.entries(def.data)) {
    if (src.source === undefined) continue;
    if (src.source.via !== 'inline') asyncOnly.push(`data["${table}"] declares a source via ${src.source.via} — build it with buildDashboardAsync`);
    else if (src.engine === 'wasm') asyncOnly.push(`data["${table}"] declares a source with engine "wasm" — a source's rows are landed in the SQL backend by an await; build it with buildDashboardAsync`);
  }
  // …and the same for a declared RESOURCE: the inline one is already here (the payload
  // is the def's own, so there is nothing to await), every other has to be fetched
  for (const [name, decl] of Object.entries(def.resources ?? {})) {
    if (decl.via !== 'inline') asyncOnly.push(`resources["${name}"] declares a resource via ${decl.via} — build it with buildDashboardAsync`);
  }
  if (asyncOnly.length) throw new DashboardDefError(asyncOnly);

  const available = options.availableEngines ?? DEFAULT_AVAILABLE;
  const notes: string[] = [];
  const sources: Record<string, SourceInfo> = {};
  const journal: RefreshRecord[] = []; // the data journal — refreshes, oldest first
  const wasm = wasmBackend(options.openSqlConnection, undefined, options.wasmLimits);

  // ── resolve data → one provider per table (D24) ──
  const providers = new Map<string, DataProvider>();
  const engines: Record<string, Engine> = {};
  // The declared RESOURCES, landed before a table: they need no engine and no
  // connection, so a refused one throws before anything is opened. `resources`
  // is the FACTS every reader gets; `bodies` is the payload, which only
  // `Dashboard.resource` hands out (`../../source/README.md`, the law).
  const store = resourceStore();
  for (const [name, decl] of Object.entries(def.resources ?? {})) {
    const landed = inlineResource(decl); // the same landing the carrier wraps (`../../source/inline.ts`)
    if ('rejected' in landed) throw new DashboardDefError([`resources["${name}"]: ${landed.rejected}`]);
    landResource(store, name, decl, landed);
  }
  const lazy = new Set<string>(); // the wasm tables this door could not land: nothing to learn until a read pays for the landing
  for (const [table, source] of Object.entries(def.data)) {
    const host = options.providers?.[table];
    if (host !== undefined) {
      // the host brought this table's engine, so the audit reports the engine
      // the PROVIDER says it is (judged above) and the note says the def's own
      // routing was never built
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
      // an inline source: decoded here, the same rows `rows:` would have carried
      const rows = decodeRows(source.source.format, source.source.at, source.source.options);
      if ('rejected' in rows) throw new DashboardDefError([`data["${table}"].source: ${rows.rejected}`]);
      engines[table] = 'memory';
      providers.set(table, memoryProvider(rows, { tableName: table, ...(source.layout ? { layout: source.layout } : {}) }));
      sources[table] = { format: source.source.format, via: 'inline', version: inlineVersion(source.source.at), retrievedAt: new Date().toISOString(), rows: rows.length, ...(source.source.arrival === 'growing' ? { arrival: 'growing' as const } : {}) };
      continue;
    }
    const engine = resolveEngine(source.engine, () => statsOf(source), available, table, notes);
    engines[table] = engine;
    providers.set(table, buildProvider(engine, table, source, wasm));
    // the one thing this door cannot do for the engine that runs: land the bytes
    if (engine === 'wasm') {
      notes.push(wasmLazyNote(table));
      lazy.add(table);
    }
  }
  // What the engine landed, learned at the door (`learnLanded`). This door cannot
  // await, so the learning is SCHEDULED: the memory engine answers on the next
  // microtask — before any dispatch, which is an await, could commit a clause for
  // `why()` to judge — and in that window a judge answers from the definition
  // alone: absent, never invented. A LAZY wasm table is not ASKED here: nothing
  // has landed yet (`wasmLazyNote` — the first read pays for the landing), and
  // asking would make THIS build that read, opening the connection the note
  // says it does not open. But a lazy landing is still a landing — this door
  // WAITS to be TOLD of it (`WasmBackend.whenLanded`, a deferred that never
  // forces one), and learns it exactly as an eager table the moment something
  // else pays: the entry stays absent until then, and every synchronous judge
  // answers def-only in that window, exactly as it did before this registry
  // existed.
  const landedColumns = new LandedColumns();
  for (const [table, provider] of providers) {
    if (!lazy.has(table)) void learnLanded(landedColumns, table, provider, versionOf(sources, table));
  }
  if (lazy.size > 0 && wasm.boundedConcurrency) {
    // Only public reads wait on this barrier. The registry uses the original providers
    // so its own DESCRIBEs cannot wait on themselves or race the opening query.
    const originals = new Map([...lazy].map(table => [table, providers.get(table)!]));
    let learned: Promise<void> | undefined;
    const prepare = () => learned ??= wasm.settle().then(async outcomes => {
      for (const outcome of outcomes) {
        if ('loaded' in outcome) await learnLanded(landedColumns, outcome.table, originals.get(outcome.table)!, versionOf(sources, outcome.table));
      }
    });
    for (const [table, provider] of originals) providers.set(table, startupProvider(provider, undefined, prepare));
  } else if (lazy.size > 0) {
    void wasm.whenLanded().then((outcomes) => {
      for (const outcome of outcomes) {
        if ('loaded' in outcome) void learnLanded(landedColumns, outcome.table, providers.get(outcome.table)!, versionOf(sources, outcome.table));
      }
    });
  }
  return assemble({
    def, revision, options, providers, engines, sources, store, notes, journal, landedColumns, wasm,
    derived: new DerivedColumnStore(),
    derivedTables: derivedTableSlots(providers),
    filled: filledTableSlots(providers),
  });
}
