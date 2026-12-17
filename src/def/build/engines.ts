import {
  type ResolvedEngine,
  STUB_ENGINES,
  type Engine,
  type StubEngine,
  stubEngineRefusal,
  type RowsInput,
  type DatasetStats,
  chooseEngine,
  isStubEngine,
} from '../../data/index.js';

/**
 * …and the one data field the audit reads back: which engine the host's provider IS.
 * The two that ANSWER, then the `src/data/stubEngines.ts` names — that second half is
 * never hand-typed, so the day an engine starts answering it leaves this list by
 * leaving that one (`wasm` did exactly that in D24 build step 2).
 */
export const RESOLVED_ENGINES: readonly ResolvedEngine[] = ['memory', 'wasm', ...STUB_ENGINES];

/** The note a host-supplied table owes the audit: the def routed it somewhere nothing was built. */
export const hostProviderNote = (table: string, host: ResolvedEngine, declared: Engine): string =>
  `data["${table}"]: the host supplied its own "${host}" provider — the declared engine "${declared}" was not built`;

/** …and the note a table routed to an engine THIS VERSION DOES NOT RUN owes it: the read-time refusal, word for word, heard at the door instead. */
const stubEngineNote = (table: string, engine: StubEngine): string => `data["${table}"]: ${stubEngineRefusal(engine, table)}`;

/**
 * …and the note the engine that DOES run owes THIS door: landing bytes in a SQL
 * backend is an await, and this door has none to spend. The table is built lazy —
 * the connection opens and the bytes land on the first read that needs an answer
 * (`../wasmBackend.ts`) — and the author hears at BUILD which read will pay for it.
 */
export const wasmLazyNote = (table: string): string =>
  `data["${table}"]: the "wasm" engine holds this table lazily — a sync build cannot await a load, so the SQL connection opens and its bytes land on the first read; build with buildDashboardAsync to have them landed before the dashboard is returned`;

/** …and the note a table owes when its bytes DID NOT land: the read-time refusal, word for word, heard at the door instead. */
export const wasmFailedNote = (table: string, failed: string): string => `data["${table}"]: ${failed}`;

export const DEFAULT_AVAILABLE: readonly ResolvedEngine[] = ['memory'];

export function rowsInputOf(source: { rows?: readonly unknown[]; csv?: string }): RowsInput {
  return source.csv !== undefined ? source.csv : ((/* v8 ignore next -- rows is guaranteed defined here by the R12 firewall (rows XOR csv); unreachable via buildDashboard's public entry */ source.rows ?? []) as RowsInput);
}

/**
 * A dataset's stats WITH the one field this door always knows.
 *
 * WHY the intersection: `statsOf` counts rows on every path it has, so the note
 * below can print the count without a fallback — and a `?? 0` for a case that
 * cannot happen is a branch no test can ever take.
 */
type CountedStats = DatasetStats & { readonly rowCountEstimate: number };

export function statsOf(source: { rows?: readonly unknown[]; csv?: string }): CountedStats {
  if (source.rows !== undefined) return { rowCountEstimate: source.rows.length };
  /* v8 ignore else -- the "neither rows nor csv" fall-through is unreachable: the R12 firewall (validateDashboardDef) rejects a data table declaring neither before buildDashboard ever calls statsOf */
  if (typeof source.csv === 'string') {
    // Cheap estimate for `auto` routing: data lines = non-empty lines minus the header.
    const lines = source.csv.split('\n').filter((l) => l.trim().length > 0).length;
    return { rowCountEstimate: Math.max(0, lines - 1) };
  }
  /* v8 ignore next -- neither rows nor csv: unreachable, the R12 firewall (validateDashboardDef) rejects a data table declaring neither before buildDashboard ever calls statsOf */
  return { rowCountEstimate: 0 };
}

/**
 * The engine a table runs on, and the NOTES it owes — one when `auto` was
 * declared, one when the declaration routed somewhere this version does not run.
 *
 * WHY a declared `server` is honoured and NOT refused at the def door: it names
 * a real seam, it is legal in the def's grammar, and the very same def RUNS when
 * a host answers that table through `options.providers` — which the validator
 * never sees. What is missing is an engine in this VERSION, not a rule the def
 * broke; so the build says it, loudly, in the words the engine itself will use
 * at the first read (`src/data/stubEngines.ts`).
 *
 * `wasm` is no longer one of those: it RUNS (`../wasmBackend.ts` lands a def's
 * bytes in a SQL connection), so the note it owes is about WHEN — and only the
 * sync door owes one at all, which is why it is minted there and not here.
 */
export function resolveEngine(
  declared: Engine | undefined,
  // a THUNK: only `auto` reads the stats, and counting a 50MB CSV's lines for a
  // table that declared its engine is a whole extra pass over the bytes
  stats: () => CountedStats,
  available: readonly ResolvedEngine[],
  table: string,
  notes: string[],
): ResolvedEngine {
  const engine = declared ?? 'memory';
  if (engine === 'auto') {
    // `auto` FOLLOWS `chooseEngine` now. It used to resolve to memory whatever the
    // stats said, because the thresholds behind it were an unmeasured placeholder
    // (Q12) and a round number must not spawn a WASM database for a table this
    // process can answer in JS. `bench/step0-wasm` measured the row axis — at
    // 300,000 rows the memory engine answers every steady-state read inside an
    // interaction budget (its FIRST sorted ask, which builds the permutation,
    // is 125 ms); at 1,000,000 it does not: the sorted window is 97.5 ms and
    // the first sorted ask 517 ms, against DuckDB's 14.8 ms — so above that
    // threshold the router now says so.
    // It still NAMES the engine it picked and the rows it picked it on: a table
    // that opens a database should never do it silently.
    // read ONCE: the thunk exists because counting a 50 MB CSV's lines is a whole
    // pass over the bytes, and asking twice would be two of them
    const seen = stats();
    const picked = chooseEngine(seen, { availableEngines: available });
    const rows = seen.rowCountEstimate;
    notes.push(
      `data["${table}"]: engine "auto" resolved to ${picked} (${rows.toLocaleString('en-US')} rows, against the measured row threshold in chooseEngine — declare an engine to choose otherwise)${clampNote(seen, picked, available)}`,
    );
    return picked;
  }
  // the same law one step over: if a round number may not route to a stub silently,
  // neither may a declaration — the author hears at BUILD what the table says at READ
  if (isStubEngine(engine)) notes.push(stubEngineNote(table, engine));
  return engine;
}

/**
 * The other half of the `auto` note: what the MEASUREMENT said, when the
 * availability clamp walked it back.
 *
 * WHY it has to be said out loud: `availableEngines` defaults to `['memory']`,
 * so a 400,000-row table crosses the measured threshold, `chooseEngine` picks
 * wasm on the numbers, the clamp answers memory because nobody told this build
 * wasm was there — and the note alone would read as if the bench had chosen
 * memory. It names the remedy, because "the threshold said wasm" without one is
 * a fact an author cannot act on.
 */
function clampNote(seen: CountedStats, picked: ResolvedEngine, available: readonly ResolvedEngine[]): string {
  const measured = chooseEngine(seen, { availableEngines: RESOLVED_ENGINES });
  if (measured === picked) return '';
  return `; the measured threshold said ${measured}, which this build was not told is available — pass availableEngines: ${JSON.stringify([...available, measured])} to allow it`;
}
