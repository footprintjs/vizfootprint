import type { DashboardDef } from '../types.js';
import type { BuildDashboardOptions } from './contract.js';
import { RESOLVED_ENGINES, DEFAULT_AVAILABLE, rowsInputOf } from './engines.js';
import {
  type ResolvedEngine,
  LandedColumns,
  type DataProvider,
  isRejection,
  memoryProvider,
  serverProvider,
} from '../../data/index.js';
import type { SourceInfo } from '../../source/index.js';
import { type WasmBackend, wasmBytesOf } from '../wasmBackend.js';

/** The port's four methods — a provider that misses one cannot answer a query. */
const PROVIDER_METHODS = ['tables', 'columns', 'evaluate', 'materializeColumn'] as const;

/**
 * Judge {@link BuildDashboardOptions.providers} against the def, before a
 * single table is built. Returns the sentences, in the order the keys were
 * given — never throws, so both builders raise them the one way they raise
 * every other def problem.
 */
export function judgeProviders(def: DashboardDef, supplied: BuildDashboardOptions['providers']): string[] {
  if (supplied === undefined) return [];
  const problems: string[] = [];
  const declared = Object.keys(def.data);
  for (const [table, provider] of Object.entries(supplied)) {
    if (!Object.prototype.hasOwnProperty.call(def.data, table)) {
      problems.push(`providers["${table}"] names no declared table — the tables are ${declared.join(', ')}`);
      continue;
    }
    if (provider === null || typeof provider !== 'object') {
      problems.push(`providers["${table}"] is not a DataProvider — it must be an object with ${PROVIDER_METHODS.join(', ')}`);
      continue;
    }
    const missing = PROVIDER_METHODS.filter((m) => typeof (provider as unknown as Record<string, unknown>)[m] !== 'function');
    if (missing.length > 0) {
      problems.push(`providers["${table}"] does not answer the DataProvider port — it is missing ${missing.join(', ')}`);
      continue;
    }
    // `engine` is not decoration: it is what `dashboard.engines` reports for
    // this table, so a provider that will not name itself leaves the audit
    // saying something nobody wrote.
    if (!RESOLVED_ENGINES.includes(provider.engine)) {
      problems.push(`providers["${table}"].engine is "${String(provider.engine)}" — a DataProvider names which engine it is, one of ${RESOLVED_ENGINES.join(', ')}`);
      continue;
    }
    // the port's sixth member, judged on the same WHY as `engine`: the session
    // reads `capabilities.canSort` before every sorted window, so a provider
    // that will not declare them leaves it dereferencing nothing at first query
    const caps = (provider as unknown as Record<string, unknown>).capabilities;
    if (caps === null || typeof caps !== 'object') {
      problems.push(`providers["${table}"] declares no capabilities — a DataProvider says what it can do (canEvaluateSQL, canMaterialize, canSort), and the session reads it before every sorted window`);
      continue;
    }
    if (def.data[table]!.source !== undefined) {
      problems.push(`providers["${table}"] brings its own rows, and data["${table}"] declares a source — a table's rows come from one place; drop one of them`);
    } else if (def.data[table]!.filledBy !== undefined) {
      // the same law one door along (`../actFilled.ts`): the act computes these rows, so a
      // provider that brings its own is a second answer to "where do this table's rows come from"
      problems.push(`providers["${table}"] brings its own rows, and data["${table}"] is filled by the act "${def.data[table]!.filledBy}" — a table's rows come from one place; drop one of them`);
    }
  }
  return problems;
}

/**
 * …and the host option that can be EMPTY. `[]` is not `undefined`: it survives
 * the default, reaches `chooseEngine` with nothing at or above the picked tier,
 * and aborts the whole build with a `RangeError` from a module the caller never
 * named — for a guess that is only quoted in a note. Judged here instead, in the
 * same sentence shape every other bad option gets.
 */
export function judgeAvailableEngines(available: readonly ResolvedEngine[] | undefined): string[] {
  return available !== undefined && available.length === 0
    ? [`availableEngines is [] — name at least one engine (${RESOLVED_ENGINES.join(', ')}), or omit it to mean ${DEFAULT_AVAILABLE.join(', ')}`]
    : [];
}

/**
 * LEARN WHAT LANDED — the ONE `columns()` call per table a build makes, at the
 * moment the table's rows are in its engine, recorded beside the version the
 * source vouched for (`../../data/landedColumns.ts`, the law: learned once at build
 * and again at each re-land, read by every judge that must answer synchronously).
 *
 * A provider that refuses to describe its table (a stub engine; a wasm landing
 * that failed and answers `no-backend-connection`) writes NOTHING, and so does
 * one that throws: the entry stays absent and every synchronous judge answers
 * from the definition alone, exactly as it did before the registry existed —
 * omit, never invent. WHY a throw is swallowed here and not raised past the
 * door: the build's own law is that a landing that failed is a note and a
 * refused read, never a throw that loses the tables that did land
 * (`../wasmBackend.ts`, law 3) — and a host provider whose `columns()` throws
 * will throw again on its first read, where the read reports it in the
 * engine's own words. The sync door cannot await this at all, so it SCHEDULES
 * it (see `buildDashboard`), and a rejected promise there would be an unhandled
 * rejection with no reader to hear it.
 */
export async function learnLanded(landedColumns: LandedColumns, table: string, provider: DataProvider, version: string | undefined): Promise<void> {
  try {
    const cols = await provider.columns(table);
    if (!isRejection(cols)) landedColumns.set(table, version, cols);
  } catch {
    // the engine could not describe what it holds: nothing landed as far as a judge may claim
  }
}

/** The version a table's source vouched for at this landing — absent for a table nothing versions (own keys only: `toString` is not a table). */
export const versionOf = (sources: Readonly<Record<string, SourceInfo>>, table: string): string | undefined =>
  Object.prototype.hasOwnProperty.call(sources, table) ? sources[table]!.version : undefined;

export function buildProvider(
  engine: ResolvedEngine,
  table: string,
  source: { rows?: readonly unknown[]; csv?: string; layout?: 'row' | 'column' },
  wasm: WasmBackend,
): DataProvider {
  switch (engine) {
    case 'memory':
      return memoryProvider(rowsInputOf(source), {
        tableName: table,
        ...(source.layout ? { layout: source.layout } : {}),
      });
    case 'wasm':
      // The declared bytes, and this build's ONE connection. Still inert: nothing
      // opens and nothing lands until a read needs an answer (`../wasmBackend.ts`).
      return wasm.provider(table, wasmBytesOf(source), source.layout);
    case 'server':
      return serverProvider({ tables: [table] });
  }
}
