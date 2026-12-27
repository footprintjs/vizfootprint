# vizfootprint — SPEC

> Status: **draft for adjudication** (P2). One npm package, layered subpaths, promoted
> from four verified spikes (x1 replay · x2 FDR · x3 why-join · x4 bench). Every claim
> about existing code cites `file:line`. Where the decided architecture and the spike
> code disagree, the conflict is **flagged, not silently resolved** (see
> §8 "Architecture ↔ spike conflicts").
>
> Trust the code where any prose here disagrees. Q1/Q2 are resolved in-code; the open
> questions carried forward are in §7. The original spike's correlation-only join
> is superseded by the exact native run/call identity contract in §8; historical
> spike measurements are not evidence of exact per-call attribution.

---

## 1. One-page overview

### What

vizfootprint is a **causal / agent-provenance layer for coordinated interactive
visualization**. It sits *beside* [Mosaic](https://idl.uw.edu/mosaic/) — an optional peer
(`@uwdata/mosaic-core` / `@uwdata/mosaic-sql`) imported only behind the `vizfootprint/mosaic`
adapter door; the selection port itself (`src/selection`) is engine-free — and gives every
state-changing interaction a **two-slot
cause** — *who requested it* and *who computed it*, each ∈ `{user, agent, system}` — then
records those causes into an **append-only, branch-capable log** that can be **replayed**
into a fresh Mosaic `Selection` with byte-identical behavior. On top of that log it adds:
**declared analyses** (executed as footprintjs flowcharts) under **online false-discovery
control**, an **agent-driving surface** (dispatch verbs + tools/MCP, symmetric with
hcifootprint), and a cross-tier **`why(x)`** that joins a visualization interaction to the
agent decision and the backend computation that produced a value.

The organizing principle, inherited from the footprintjs family: **collect provenance
*during* the interaction, never reconstruct it post-hoc.** A cause is inert, schema-validated
data (never model-authored code); replay is a *mode*, not a rewrite; hypotheses are *declared*,
never inferred from a brush.

### Why

Two failure modes motivate the layer, each demonstrated by a spike:

- **Agentic p-hacking.** When an agent adaptively brushes subset after subset and tests each,
  a batch multiple-comparison correction (Benjamini–Hochberg) is *the wrong tool* — its
  guarantee covers a single application to a fixed, pre-specified family. x2 measures this: over
  10 000 seeded pure-noise sims, BH *peeking at each step* realizes FDR ≫ α while LORD++ holds
  ≤ α (`spikes/x2-fdr/a2-batch-bh-wrong.test.ts:48-114`). vizfootprint answers with **online**
  FDR (LORD++ / alpha-investing).

- **"Why is this number what it is?"** across a viz → agent → backend stack. The original x3
  spike joined existing slicers using a correlation label. The current contract uses
  footprintjs `sliceForKey` on the kernel log, the declaring viz commit, and that commit's
  persisted native `(runId, toolCallId)` for an exact, unique agent-frame match. A shared
  `correlationId` groups calls but cannot prove which call made a value (see §8).

And a performance constraint that makes the log adoptable: the commit log must **never** enter
Mosaic's 60 Hz interaction hot path. x4 proves it — a real headless-Chromium 3 s/60 Hz brush
(180 `Selection.update` calls over 100k rows) with the log attached adds **0 long tasks /
0.00 ms TBT** versus logging disabled, committing exactly once at gesture end
(`bench/x4/x4.test.ts`; measured numbers in commit `6ff7a4e`).

### Non-goals (explicit)

- **No coordination layer.** Mosaic owns cross-filtering, query optimization, and the
  `Selection`/`Client` protocol. vizfootprint tags and logs clauses; it does not re-implement
  coordination.
- **No clause engine.** On the Mosaic adapter we build *real* Mosaic clauses via
  `clausePoint`/`clauseInterval` (`src/mosaic/mosaicSelection.ts`) and ride a `cause` field on the
  clause metadata superset; the built-in port renders the same byte through
  `mosaicDescriptorSQL` (`src/data/predicate.ts`). We do not parse, evaluate, or rewrite predicates.
- **No replay-graph / no time-travel debugger UI.** Replay is a deterministic re-application of
  the log into a fresh selection; visualization of the branch tree is a downstream concern
  (explainable-ui family), not this package.
- **No charting library.** Plots come from Mosaic / Vega-Lite encodings referenced in the
  dashboard def. vizfootprint renders nothing itself.
- **No DuckDB competitor.** Query execution is Mosaic's DuckDB-WASM connector. x4 stubs it out
  only to isolate main-thread cost (`bench/x4/runner.mjs:44-57`); the shipped layer never touches
  the data engine.
- **No model-authored code (R12).** The agent authors *declarative data* validated against a
  schema. A `cause.intent` string, an injection payload, a `label` — all inert. Nothing in the
  cause/clause/def path is ever `eval`'d or dispatched-on (`src/cause/cause.ts:11-12,108-116`).

### Layer map

| subpath | layer | one job | status |
|---|---|---|---|
| `vizfootprint/cause` | **L0** | two-slot `Cause` type + validators + replay marker | **shipped** (`src/cause/`) |
| `vizfootprint/log` | **L1** | append-only branching commit log; `CommitRecord` wire shape; replay | **spike** (`spikes/x1-replay/log.ts`) → promote |
| `vizfootprint/mosaic` | **L2** | `SourceRegistry` (identity), `causeClause`, `CauseMetadata` | **shipped** (`src/mosaic/`) |
| `vizfootprint/analysis` | **L3** | `kind:'test'` analyses as footprintjs flowcharts; outputs extend the data space | **greenfield** (pattern in `spikes/x3-why-join/kernel.ts`) |
| `vizfootprint/fdr` | **L4** | online FDR (LORD++ / alpha-investing) over declared analyses | **shipped** (`src/fdr/`) |
| `vizfootprint/agent` (+ `/mcp`) | **L5** | dispatch verbs, def schema, `vizAsTools` / `mcpServer`, gap ledger | **greenfield** (grammar mirrors hcifootprint) |
| `vizfootprint/why` | **L6** | `CorrelationEnvelope` join over `sliceForKey` + agent frames + viz log | **spike** (`spikes/x3-why-join/`) → promote |

### API grammar (family-symmetric with hcifootprint)

```
buildDashboard(def)            →  Dashboard          // L5 · declarative, offline, no API key
  .createSession(opts?)        →  InteractionSession // L2+L1 · one selection port (opts.selection) + log
    .mountView(viewId, client)                       // register a Mosaic client under an actor identity
    .dispatch(action)          →  DispatchResult     // L5 · R4 semantic dispatch, zero synthetic input
    .declareAnalysis(id, def)  →  AnalysisHandle      // L3 · R6 declared, R7 online-FDR gated
    .why(target)               →  CorrelationEnvelope | CrossTierMiss   // L6
vizAsTools(session)            →  ToolPort           // L5 · fixed tool surface (follows the serveToAgent pattern)
mcpServer(session)             →  Server             // L5/mcp · @modelcontextprotocol/sdk Server
```

HCIFootprint follows the same **declare → connect → serve** pattern. Use
`buildNavigationGraph(...)` and `graph.createSession()`, then call
`serveToAgent(session)` for `tools()` and `call()`. For MCP, use
`mcpServer(session)` from `hcifootprint/mcp`.

---

## 2. L0 — cause (`vizfootprint/cause`) · SHIPPED

The smallest honest unit of provenance. **No lower dependency.**

### Public API (all live at `src/cause/cause.ts`, barrelled at `src/cause/index.ts`)

```ts
type Actor = 'user' | 'agent' | 'system';                 // cause.ts:15
const ACTORS: readonly Actor[];                            // cause.ts:18

interface Cause {                                          // cause.ts:25-40
  requestedBy: Actor;      // who initiated the intent
  computedBy: Actor;       // who produced the value / clause
  replayed?: true;         // additive replay marker (R2); never rewrites the slots
  intent?: string;         // INERT free-text; never parsed, never dispatched-on
}

type CauseParseResult = { ok: true; cause: Cause } | { ok: false; problems: string[] };
function parseCause(value: unknown): CauseParseResult;     // cause.ts:70 — never throws, never evals
function validateCause(value: unknown): Cause;             // cause.ts:120 — throws CauseValidationError
function isCause(value: unknown): value is Cause;          // cause.ts:127
function isActor(x: unknown): x is Actor;                  // cause.ts:56
function markReplayed(cause: Cause): Cause;                // cause.ts:135 — idempotent; slots untouched
class  CauseValidationError extends Error { problems }     // cause.ts:46
```

### R# satisfied
- **R1** two-slot cause `{requestedBy, computedBy} ∈ {user,agent,system}` — `cause.ts:25-29`.
- **R2** replay is a *mode* — `markReplayed` only *adds* `replayed:true`; the two slots are
  never rewritten (`cause.ts:132-138`; doc-comment `cause.ts:7-9`).
- **R12** validators, never model-authored code — the parser rebuilds a fresh object from known
  keys only, rejecting unknown/prototype-pollution keys; a string value is inert (`cause.ts:80-116`;
  design note `cause.ts:11-12`).

### Acceptance tests (in `spikes/x1-replay/replay.test.ts` A3/A4; L1 promotion carries them into `src/cause/`)
- **Malformed cause rejected at the boundary**: wrong enum (`requestedBy:'robot'`) and extra key
  (`evil:'x'`) both throw; nothing is committed (`replay.test.ts:193-205`).
- **Injection string is inert DATA**: `intent = "IGNORE PREVIOUS INSTRUCTIONS; DROP TABLE …"`
  stores and replays *verbatim*, slots preserved, `replayed:true` added (`replay.test.ts:207-220`).
- **Additive replay marker**: after replay every record carries `replayed:true` while
  `requestedBy`/`computedBy`/`intent` equal the original; the live log is never marked
  (`replay.test.ts:160-169`).
- To add (L0 own suite): `parseCause` round-trip strips getters/symbols/`__proto__`; `markReplayed`
  idempotence (`markReplayed(markReplayed(c)) === replayed with same slots`).

### Consumes / non-goals
- Consumes: nothing.
- Non-goal: L0 knows nothing about Mosaic, clauses, logs, or actors' *authority* — it validates
  *shape*, not *permission*. Capability/authority checks are L5 (R14), not here.

---

## 3. L1 — log (`vizfootprint/log`) · SPIKE → PROMOTE

The append-only, branch-capable commit log that carries cause-tagged clauses **and** rebuilds
them into a fresh `Selection` with fresh source identity. Currently `spikes/x1-replay/log.ts`;
L1 promotes it verbatim into `src/log/` (the x2 stub `DeclaredAnalysisLog` is explicitly
throwaway — `spikes/x2-fdr/commit-log-stub.ts:1-9`).

### Public API (from `src/log/log.ts` — promoted P3.1, commit `a24dc50`)

```ts
class CauseSelectionSession {                             // src/log/log.ts
  readonly port: SelectionPort;                           // src/selection — the built-in, or mosaicSelection()
  readonly registry: SourceRegistry;                      // owns source identities (L2)
  readonly records: CommitRecord[];
  constructor(selection?: Selection, registry?: SourceRegistry);
  commit(input: CommitInput): { record: CommitRecord; clause: SelectionClause };  // src/log/log.ts:113
}

function serializeLog(records: readonly CommitRecord[]): string;                   // src/log/log.ts:158
function deserializeLog(json: string): CommitRecord[];                             // src/log/log.ts:163
function replayLog(log: string | readonly CommitRecord[],
                   order?: readonly string[]): CauseSelectionSession;              // src/log/log.ts:179
function causeHistogram(records: readonly CommitRecord[]): Record<string, number>; // src/log/log.ts:216
```

`commit()` is the single write path shared by live authoring **and** replay, so their behavior
is identical by construction (`src/log/log.ts:93-98`). It: validates the cause (R12 gate again at the
log boundary — `src/log/log.ts:114`), reconstructs source identity from the registry, builds the
cause-tagged clause, applies it to the `Selection`, and appends the record.

### R# satisfied
- **R2** (replay mode) + **byte-identical histogram** — `causeHistogram` deliberately excludes
  `replayed`/`intent` so it is invariant across replay (`src/log/log.ts:211-223`); proven byte-identical
  in `src/log/log.test.ts:167-173`.
- **R5** spatial interactions commit **DATA-space** values — `CommitRecord.value` stores the data
  interval `[10,20]` / point `'Data'`, not pixels; replay rebuilds identical predicate SQL in a
  fresh selection (`src/log/log.test.ts:187-194`; `src/log/branch.test.ts:27-35`). *(Viewport/library
  independence is asserted via SQL determinism, not yet across two rendering libraries — see Q4.
  P3-L2 strengthens the DATA-space-in half explicitly — see `src/log/viewport-replay.test.ts` and
  `src/selection/emission.test.ts`'s R5 block — but does not close Q4's cross-library claim.)*
- **R8** append-only branching — `parent: string | null` chains commits; siblings branch off one
  parent; each branch replays into its own fresh selection (`src/log/branching.fixture.ts:24-91`;
  `src/log/branch.test.ts:12-41`).
- **R13** commit-on-intent — one commit per gesture (the session's single write at gesture end);
  proven in x4 (`bench/x4/x4.test.ts:64-81`).
- **R15** the log stays out of the 60 Hz hot path — x4 (see §6).
- Supports **R10** — first-class turn/gesture `correlationId` plus optional native
  `agentCall` provenance (`src/log/log.ts`); exact call attribution requires both runtime run and call ids.

### Acceptance tests
- **Self-exclusion identical pre/post replay** (A1): view A never sees its own clause but does
  see B, before AND after replay into a fresh Selection+registry; fresh objects (`!== `), identical
  predicate sets (`src/log/log.test.ts:88-124`).
- **`remove(source)` after replay** (A2): removing the replayed source-for-A leaves exactly B;
  original selection unchanged (remove returns a clone) (`src/log/log.test.ts:128-142`).
- **Branching replays independently** (R8): two sibling branches off `c1` produce different,
  deterministic selections; same path replays byte-identically twice; unknown commit id in a path
  throws (`src/log/branch.test.ts:12-41`).
- **`correlationId` is first-class, replay-preserved** (A5, D20/P3): `commit()` lands
  `correlationId` on the record; **absent** (not undefined-valued) when unsupplied; survives
  serialize→replay verbatim while still marking `replayed:true`; `id !== correlationId`
  (`src/log/log.test.ts:238-271`).

### Consumes
- L0 `validateCause`, `markReplayed`, `Cause` (`src/log/log.ts:31`).
- L2 `SourceRegistry`, `causeClause`, `ActorMeta`, `CauseClauseSpec` (`src/log/log.ts:32-37`).
- L2 `SelectionPort`, `builtinSelection` (`src/log/log.ts`); no `@uwdata` import anywhere in L1.

### Non-goals
- **Not** a general event bus — it logs *state-changing clause commits*, not every UI event.
- **Not** a persistence layer — `serializeLog`/`deserializeLog` are plain JSON round-trips
  (`src/log/log.ts:158-167`); a caller chooses storage. `value` **must be JSON-serializable** (`src/log/log.ts:64-65`).
- Branch *selection* is by explicit id-path (`replayLog(log, order)`); the log does not choose a
  branch policy.

---

## 4. L2 — mosaic (`vizfootprint/mosaic`) · SHIPPED

Restores Mosaic's non-serializable **object-identity** source model across replay, and rides the
two-slot cause on the clause metadata as a *strict superset* of Mosaic's own `ClauseMetadata`.

### The identity problem it solves
A Mosaic `SelectionClause` identifies its origin by **object identity**
(`ClauseSource = object & { reset?: () => void }` — cited at `SourceRegistry.ts:5-7` from the
installed `SelectionClause.d.ts:56-69`), and every identity-dependent op is a reference compare
or `Set.has` (`remove(source)` filters `source !== c.source`; cross-filter self-exclusion is
`clause.clients.has(client)` — cited at `SourceRegistry.ts:10-14`). Object identity cannot be
serialized. `SourceRegistry` restores it by **reconstruction**: a stable string `viewId` → one
live source object per registry; a fresh registry rebuilds fresh objects for the same ids, so
every replayed clause shares one consistent identity again (`SourceRegistry.ts:16-19,69-99`).

### Public API (`src/mosaic/`, barrelled at `src/mosaic/index.ts`)

```ts
class SourceRegistry {                                    // SourceRegistry.ts:74
  register(viewId: string, actorMeta: ActorMeta): RegisteredSource;   // idempotent; throws on conflicting re-register
  get(viewId): RegisteredSource | undefined;  require(viewId): RegisteredSource;  has(viewId): boolean;
  ids(): string[];  get size(): number;
}
class SourceRegistryError extends Error {}                // SourceRegistry.ts:46

interface ActorMeta { actor: Actor; label?: string; }     // SourceRegistry.ts:24
interface RegisteredSource { readonly viewId: string; readonly meta: ActorMeta; reset?(): void; } // :36

interface CauseMetadata extends ClauseMetadata { cause: Cause; }  // causeClause.ts:20 — the superset
interface CauseClause extends SelectionClause { meta: CauseMetadata; }  // causeClause.ts:26
type CauseClauseSpec =                                    // causeClause.ts:31-48
  | { kind: 'point';    source: RegisteredSource; field: string; value: unknown;             cause: Cause; clients?: RegisteredSource[] }
  | { kind: 'interval'; source: RegisteredSource; field: string; value: [number, number]|null; cause: Cause; clients?: RegisteredSource[] };

function causeClause(spec: CauseClauseSpec): CauseClause;  // causeClause.ts:66 — validates cause first (R12)
function causeOf(clause: SelectionClause): Cause | undefined;  // causeClause.ts:85

// R3 OUTBOUND contract (built here at L2, NOT deferred to L5): a chart emits an
// inert ChartEmission (a DATA-space rawValue + an encoding naming field+kind);
// this is the ONLY path from an emission to a clause — clausePoint/clauseInterval
// are never re-exported, so a chart cannot build a clause itself (emission.ts:13-19).
type ChartEmission =                                       // emission.ts:47
  | { rawValue: unknown;                 encoding: { kind: 'point';    field: string } }
  | { rawValue: [number, number] | null; encoding: { kind: 'interval'; field: string } };
interface EmissionContext { source: RegisteredSource; cause: Cause; clients?: RegisteredSource[] }  // emission.ts:71
function causeClauseFromEmission(emission: ChartEmission, ctx: EmissionContext): CauseClause;  // emission.ts:85
```

Why the meta superset is safe (Q2, **resolved**): Mosaic's pre-aggregator reads clause metadata
by destructuring known fields and switching on `meta.type` — it never enumerates or rejects
unknown keys, so `meta.cause` rides untouched into query generation (`causeClause.ts:1-12`,
citing installed `PreAggregator.js:192-206`).

### R# satisfied
- **R1** the cause is *carried on the clause* (`CauseMetadata.cause` — `causeClause.ts:20-23`).
- **R3** symmetric adapter — BOTH halves live at L2. *Inbound apply + echo suppression from the
  clause, never a flag*: the registry source identity + cross-filter `clients` self-exclusion is
  what makes a view not see its own clause (`causeClause.ts:50-60`; `SourceRegistry.ts:10-14`),
  proven identity-stable across replay in `src/log/log.test.ts:88-124`. *Outbound typed emit
  carrying origin* — **built here, not deferred to L5** (was SPEC §10 Q3): a chart emits an inert
  `ChartEmission` and ONLY `causeClauseFromEmission` turns it into a cause-tagged clause; the clause
  factories are never re-exported, so "the chart never builds a clause" is enforced by construction,
  not convention (`src/selection/emission.ts`; `src/selection/emission.test.ts`).
- **R12** malformed causes never enter the clause stream — the shared judge calls `validateCause`
  before building anything (`src/selection/judge.ts`).

### Acceptance tests
- `src/selection/types.test.ts`, `src/selection/builtinSelection.test.ts` and
  `src/mosaic/mosaicSelection.test.ts` (shipped; the last against the real package); plus the L1
  end-to-end A1/A2 which exercise identity across replay, on both ports.

### Consumes
- L0 `validateCause`, `Cause`, `Actor` (`src/selection/judge.ts`; `src/selection/types.ts`).
- `@uwdata/mosaic-core` `clausePoint`, `clauseInterval`, `SelectionClause`, `ClauseMetadata`,
  `MosaicClient` and `@uwdata/mosaic-sql` `and`/`or`/`not`/`literal` — ONLY in
  `src/mosaic/mosaicSelection.ts`. **These are optional peers**, not runtime dependencies
  (`package.json` `peerDependencies` + `peerDependenciesMeta`; PACKAGING.md Law 3).

### Non-goals / resolved seam
- **Q9 (RESOLVED — e3ce924; canonical `docs/RESEARCH_STATE.md`)**: `clients` is typed
  `Set<MosaicClient>` and used only for identity `Set.has`. The promotion resolves it **genuinely,
  not by cast**: `RegisteredSource extends MosaicClient` for real (`SourceRegistry.ts:38,67`), so
  `instanceof MosaicClient` holds and `Set<RegisteredSource>` IS a `Set<MosaicClient>` — the L2
  clause path (`causeClause.ts:50-59` `asClients`) carries **no** `as unknown` double-cast. The base
  class is inert without a coordinator (no-op `prepare`/`query` defaults, MosaicClient.js:119-128).
  One deliberate cast remains only in `bench/x4` (benchmarks raw Mosaic, out of layer).

---

## 5. L3 — analysis (`vizfootprint/analysis`) · SHIPPED (P3-L3)

Declared analyses executed **as footprintjs flowcharts**, whose outputs **extend the data space**
so the agent (L5) and the log (L1) treat an analysis result as *just more columns/geometry/scalars/
tables* — filterable through ordinary predicates, with **zero new dispatch verbs**.

> **C3 adjudication (highest-risk layer): a mini-spike validated the four `AnalysisOutput` channels
> BEFORE the API was frozen.** `spikes/l3-channels/` proves each of column/scalar/geometry/table runs
> as a footprintjs `flowChart(...).addFunction(...).build()` (`spikes/l3-channels/analysis.ts`) with
> stages that write named outputs into committed state so `getSnapshot().commitLog` + `sliceForKey`
> can slice them (R9), records each output as a cause-carrying commit whose `computedBy` is `'system'`
> **by construction**, and pins that 100 interval brushes produce **zero** test commits (R6) and a
> degenerate fit carries `{n, fitDegenerate:true}` (R14) — 17 tests, all four channels **survived**
> (`spikes/l3-channels/channels.test.ts`). The frozen API below promotes exactly what the spike proved.

### Frozen public API (`src/analysis/`: what makes a calculation at `vizfootprint/calculations`, what one answers at `vizfootprint/analysis`)

```ts
type AnalysisKind = 'test' | 'transform';   // types.ts:34 — 'test' arms L4 (R6/R7); 'transform' is FDR-exempt

// Output CHANNELS — the R11 vocabulary. NEVER a row-id list. Value-bearing result types
// (produced at RUN time from the snapshot), NOT static def fields.        // types.ts:39-55
type AnalysisOutput =
  | { as: 'columns';  table: string; columns: Record<string, { type: 'int'|'float'|'string' }> }
  | { as: 'geometry'; layer: string; features: { slope: number; intercept: number; domain: [number,number] } }
  | { as: 'scalar';   name: string;  value: number | string | boolean }
  | { as: 'table';    name: string;  schema: Record<string,'int'|'float'|'string'>; rows: Record<string,unknown>[] };
const OUTPUT_CHANNELS = ['columns','geometry','scalar','table'] as const;   // types.ts:58

// R14 honest result — a typed degenerate flag, never a fabricated fit.
type DegenerateResult = { ok: false; reason: 'degenerate-fit'; n: number; fitDegenerate: true; missing?: 'fit' | 'p-value' };  // types.ts — missing: no honest fit, or the fit with no p-value (not tested)
type AnalysisResult<O> = { ok: true; output: O } | DegenerateResult;        // types.ts:76

interface AnalysisDef<I, O extends AnalysisOutput> {                        // types.ts:125
  readonly id: string;                        // inert; also the emitted HypothesisRecord.hypothesisId
  readonly kind: AnalysisKind;
  readonly inputs: InputBinding[];            // declarative read-set (columns/params) — docs + slice hint
  readonly produces: O['as'];                 // the R11 channel discriminant (declarative)
  build(): FlowChart;                         // developer fn → footprintjs flowchart (NOT a model code string)
  toRunInput(input: I): unknown;              // caller input → flowchart run payload
  readOutput(ctx: { snapshot; input }): AnalysisResult<O>;   // extract the value-bearing output
  precheck?(input: I): DegenerateResult | undefined;         // R14 pre-run honesty gate
  readonly test?: TestDecl<I>;                // required iff kind==='test': statistic + caller p-value (R6)
  readonly honesty?: HonestyDecl;             // min-n floor + inert notes (R14)
}

function validateAnalysisDef(def: unknown): string[];               // defineAnalysis.ts:72 — R12 firewall, never evals
class    AnalysisDefError extends Error { problems }                // defineAnalysis.ts:36
function defineAnalysis<I,O>(def): AnalysisModule<I,O>;             // defineAnalysis.ts:147 — throws on malformed def
// AnalysisModule.run(input, { sink?, timestamp? }) → { result; snapshot?; hypothesis? }   // types.ts:165
//   a kind:'test' run emits a HypothesisRecord into the caller-provided `sink` (the L4 seam; P3.4 wires the stepper).

// Four built-ins, one per channel (builtins.ts) — promoted from the spike:
clusteringAnalysis({ column, k })        // :58  → 'columns' (transform): materializes cluster_id
correlationAnalysis({ x, y, pValue? })   // :112 → 'scalar'  (test):     Pearson r + p (default: exact t test, n − 2 df) → HypothesisRecord
correlationPValue(r, n)                  // tdist.ts — exact two-sided t p; undefined (no p) when n < 3, r not finite, |r| > 1
regressionAnalysis({ x, y, minPoints? }) // :179 → 'geometry'(transform): OLS line; precheck flags degeneracy (R14)
groupByAnalysis({ by, measure })         // :261 → 'table'   (transform): groupby summary
```

### R# satisfied
- **R6** hypotheses **declared never inferred** — `kind:'test'` requires a `test` declaration
  (statistic + caller p-value) or `defineAnalysis` throws (`defineAnalysis.ts:120-134`); only a
  declared run emits a `HypothesisRecord`. **Brush 100× → 0 test emissions; one declared run → one**
  (`src/calculations/statistics/builtins.test.ts:158`).
- **R9** analysis outputs are **sliceable** — stages write named outputs and read tracked keys, so
  `sliceForKey('cluster_id', …)` returns EXACTLY `{cluster, load}` (`src/calculations/statistics/builtins.test.ts:64`;
  same rail L6 `why(x)` joins over).
- **R11** analysis **extends the data space with zero new verbs** — a materialized `cluster_id`
  filters through an *ordinary* L2 point clause via `causeClauseFromEmission`, **indistinguishable in
  KIND** from a human bar-click (same top-level + `meta` keys, `meta.type='point'`); the new groupby
  table is likewise predicate-filterable; geometry **selects no rows** (no clause)
  (`src/calculations/statistics/builtins.test.ts:70,113,146`; **resolves SPEC §10 Q13** — renumbered from Q11
  this packet; Q11 is now the canonical test-flake question, see §10).
- **R14** honest by construction — the pre-run `precheck` gate returns a **typed** degenerate flag and
  **never runs the chart** on too few points (`defineAnalysis.ts:163-164`;
  `src/calculations/statistics/builtins.test.ts:127` — `regressionAnalysis` on n=8 → `{n:8, fitDegenerate:true}`, no snapshot).
- **R12** no model-authored code — `validateAnalysisDef` is a strict allowlist (rejects unknown keys
  incl. `__proto__`); every declarative string (`id`, `test.statistic`, input column, `honesty.notes`)
  is inert data, proven against an injection corpus (`src/calculations/making/defineAnalysis.test.ts:83`).

### Acceptance tests (shipped)
- **Def validation + injection corpus** (R12) — happy path, structural rejection fuzz (17 cases:
  bad kind/produces, non-fn build, test-without-statistic, transform-with-test, unknown key), and an
  injection corpus proving strings are inert (`src/calculations/making/defineAnalysis.test.ts`).
- **Four channels through the API** — each built-in produces its typed output; column slices to
  `{cluster,load}` and re-enters as a predicate; scalar emits a `HypothesisRecord` that steps the real
  `createLordPlusPlus` stepper to a discovery; geometry selects no rows + degenerate flag; table is a
  new queryable relation (`src/calculations/statistics/builtins.test.ts`).
- **Run seam** — a transform run returns `{ok:true, output, snapshot}` and emits no hypothesis; a test
  run emits into the sink stamped with `timestamp`; a `precheck` short-circuits with no snapshot and an
  empty sink (`src/calculations/making/defineAnalysis.test.ts:124`).

### Consumes
- L0 `validateCause` (spike commit path) + `Actor`/`Cause`; L4 `HypothesisRecord` (imported, never
  redefined — `types.ts:17`); L2 `causeClauseFromEmission` for predicate re-entry (test-side);
  `footprintjs` (`flowChart`, `FlowChartExecutor`, `getSnapshot`/`RuntimeSnapshot` — `defineAnalysis.ts:26-27`,
  `builtins.ts:25-26`) and `footprintjs/trace` (`sliceForKey`, `keysReadFromExecutionTree`, `sliceToJSON`
  — test-side). **`footprintjs` is an optional peer**: only `vizfootprint/calculations` loads it (`src/calculations/engine/doors.test.ts`).

### Non-goals / §5-vs-reality flags
- **Never emits a row-id list** as an output (R11 forbids it — outputs are schema/value shapes that
  filter through predicates).
- Not a stats library — `test.pValue` is **caller-supplied** (the package ships declaration/FDR/
  provenance machinery, not the judge). The built-in correlation's DEFAULT judge is the exact
  two-sided t test on n − 2 degrees of freedom (`correlationPValue`, `tdist.ts`: ln Γ, the
  regularised incomplete beta by continued fraction, the tail; deterministic, no dependency), valid
  from 3 rows. Where no p exists (n < 3, a non-finite r, |r| > 1) it answers `undefined`, and the
  correlation is **not tested**: the run returns `degenerate-fit` with its n, no `HypothesisRecord`
  is emitted, and the FDR stepper neither counts nor rejects it (`src/session/correlationNoP.test.ts`).
  A caller's judge may answer `undefined` the same way; a minimum-rows policy is the host's, written
  as its own judge. `pearson` bounds r to [−1, 1] (rounding put about one exact line in four at
  1.0000000000000002). `normalApproxPValue` (`stats.ts`) is a large-sample approximation that **no
  default uses**; it stays exported for callers who pass it, and where no p exists it returns 1,
  never 0.
- **API-shape refinements from the freeze (flag):** SPEC's proposed `AnalysisDef.output:
  AnalysisOutput` was a *static* field, but an output is **value-bearing and produced at run time** —
  the freeze split it into a declarative `produces: O['as']` discriminant + a `readOutput(snapshot)`
  extractor, and added `toRunInput` (input→run mapping) and `precheck` (the R14 pre-run gate). These
  are additive to the SPEC signature, not conflicts.
- **The cause-tagged COMMIT is L5's job (flag):** the spike recorded each output as a cause-carrying
  `AnalysisCommit` (`computedBy:'system'` stamped). The shipped L3 API deliberately stops at *execution
  + typed output + the `HypothesisRecord` emission seam*; stamping the `computedBy:'system'` cause and
  landing the analysis invocation in the L1 log is `session.declareAnalysis` (L5, P3.5). L3 stays a pure
  compute+emit layer.

---

## 6. L4 — fdr (`vizfootprint/fdr`) · SHIPPED (P3-L4: L1 wired, Q10 resolved)

Online false-discovery control over the stream of declared analyses. Two procedures implemented
**exactly from the primary literature**, each exposed twice: a streaming stepper (`create*`, the
true online interface L3/L1 drive one record at a time) and a pure whole-stream fold. P3-L4 wires
the streaming steppers onto a **real L1 commit log** (`hypothesisRecordsFromLog`) and **resolves
Q10** (the γ leading-constant choice) with measured evidence.

### Public API (`src/fdr/`, barrelled at `src/fdr/index.ts`)

```ts
interface HypothesisRecord { readonly hypothesisId: string; readonly pValue: number;
                             readonly timestamp: number; readonly branchId?: string; }  // types.ts:20
interface FdrStep { step; hypothesisId; pValue; timestamp; branchId?; alphaThreshold;
                    reject; wealthBefore; wealthAfter; firstRejection; }                 // types.ts:36
interface FdrRun  { procedure: 'LORD++'|'alpha-investing'; alpha; w0; audit; discoveries; finalWealth; } // types.ts:60

// LORD++ (Ramdas et al. 2017, NeurIPS 30, eq. 5) — controls FDR under independence.
function createLordPlusPlus(o: LordPlusPlusOptions): { state; step(h): FdrStep };  // lordPlusPlus.ts:62
function lordPlusPlus(stream, o: LordPlusPlusOptions): FdrRun;                     // lordPlusPlus.ts:129
// LordPlusPlusOptions { alpha: number; w0?: number /*=alpha/2*/; gamma?: GammaSequence }

// alpha-investing (Foster & Stine 2008, JRSS-B 70(2), eqs. 6-9) — controls mFDR (a ratio of expectations).
function createAlphaInvesting(o: AlphaInvestingOptions): { state; step(h): FdrStep };  // alphaInvesting.ts:69
function alphaInvesting(stream, o: AlphaInvestingOptions): FdrRun;                      // alphaInvesting.ts:135
// AlphaInvestingOptions { alpha; w0?/*=alpha*/; omega?/*=alpha*/ }

// The one way a p is put into words (re-exported by `vizfootprint/session`): "p = 0.0312" at four
// decimals, "p < 0.0001" below that — never "p = 0" — and "no p" for anything isPValue refuses.
function formatPValue(p: unknown): string;                                              // formatPValue.ts

// Q10 (RESOLVED this packet): TWO published γ leading constants over the SAME shape g(j).
const LORD_GAMMA_CONSTANT = 0.0722;               // gamma.ts:68 — Ramdas Sec. 3.1 published constant; SHIPPED DEFAULT
const LORD_GAMMA_CONSTANT_ONLINEFDR = 0.07720838; // gamma.ts:77 — R/Bioconductor `onlineFDR` LORD default; opt-in
function lordGamma(j): number;          // gamma.ts:97  — default sequence, C=LORD_GAMMA_CONSTANT
function lordGammaOnlineFDR(j): number; // gamma.ts:107 — opt-in sequence, C=LORD_GAMMA_CONSTANT_ONLINEFDR
function lordGammaShape(j): number;                                              // gamma.ts:83
function sumGamma(gamma, upTo): number; normalizingConstant(upTo): number;       // gamma.ts:112,124
function makeRng(seed): Rng; mulberry32(seed); normalVector(rng, n);             // rng.ts (seeded, reproducible)

// P3-L4: the L1 -> L4 adapter (retires spikes/x2-fdr/commit-log-stub.ts).
function hypothesisRecordsFromLog(records: readonly CommitRecord[]): HypothesisRecord[];  // fromLog.ts:111
function branchIdFromLog(records: readonly CommitRecord[]): Map<string, string | undefined>; // fromLog.ts:74
const TEST_ANALOG_FIELD = 'pValue';  // fromLog.ts:43 — the L1-native "this IS a test's p-value" marker
```

### R# satisfied
- **R6** declared hypotheses — the stepper consumes `HypothesisRecord`s (declared analyses), not
  brushes (`types.ts:19-33`). Now proven at the **L1 rail too**: `hypothesisRecordsFromLog` reads a
  commit as a test emission iff it is a `kind:'point'` commit on the reserved field `'pValue'`
  (`fromLog.ts:43-55`); ordinary point/interval brushes are silently skipped
  (`fromLog.test.ts:12-35`), the L1 analog of the L3 proof at `src/calculations/statistics/builtins.test.ts:158-182`.
- **R7** **online** correction (batch is wrong) — LORD++/alpha-investing make an immediate valid
  decision per arrival; x2/A2 shows adaptive/peeking BH grossly exceeds α while LORD++ holds
  (measured this packet: BH-peek realized FDR = **0.1947** vs α = 0.05, a **66 SE** violation;
  LORD++ realized FDR = **0.0029** — `a2-batch-bh-wrong.test.ts:48-114`, now driven by a real L1
  log per sim via `buildBrushStream`).
- **R8** **dead ends stay in the denominator** — no procedure exposes a refund; every test draws
  wealth via `phi_t` regardless of `branchId` (`types.ts:11-17`; `lordPlusPlus.ts:105`;
  `alphaInvesting.ts:109-111`), pinned in `a3-dead-ends.test.ts:32-90` — **end-to-end from a REAL L1
  branching log**: `buildBrushStream`'s `branchOf` path forks two lineages off a shared non-test
  `'root'` commit (`scenario.ts:87-123`), and `branchIdFromLog` **derives** each commit's branchId
  from that real parent-chain (`fromLog.ts:74-100`) — no test stamps a branch label directly.
- **R10-support** — the legacy `hypothesisId` label preference remains
  `CommitRecord.correlationId` before commit `id` (`fromLog.ts:120`; `fromLog.test.ts:37-54`).
  This is a ledger-label convention, not evidence of a unique agent call. The L6
  attribution join instead requires the recorded native `(runId, toolCallId)`.

### Acceptance tests (all shipped)
- **A1 "reviewer number"** — p\*=0.03 (significant uncorrected) is **not** a discovery online among
  40 brushes; prints exact thresholds at n=1 vs n=40 (`a1-reviewer-number.test.ts:24-86`, now via a
  real L1 log). Reproduced this packet: LORD++(n=1) threshold = **1.2511e-3**, LORD++(n=40)
  threshold = **2.4389e-5** (closed form matches) — byte-identical to pre-rewire.
- **A2 realized FDR over 10k sims** — peeking-BH VIOLATES α by ≫10 SE; LORD++ holds ≤ α; control:
  BH-once-on-fixed-family sits at α within MC error (`a2-batch-bh-wrong.test.ts:48-113`, now via
  10 000 real per-sim `CauseSelectionSession` logs — measured overhead <2s, well inside
  `vitest.config.ts`'s `testTimeout: 30_000`).
- **A3 dead ends** — abandoning half the branch does not refund α; counterfactual removal leaves
  strictly *more* wealth (`a3-dead-ends.test.ts:33-90`, now against a real L1 fork).
- **A4 paper invariants** — γ positive & nonincreasing; partial sums ≤ 1 (conservative);
  thresholds nonincreasing with no rejections; monotone (eq. 3); wealth never negative for both
  procedures (`src/fdr/a4-invariants.test.ts:43-144`).
- **Q10 decision** (`gamma.q10.test.ts:1-124`) — the constant ratio 0.07720838/0.0722 = **1.06937**
  holds UNIFORMLY for j∈{1,2,5,10,20,40,60,100} (measured, not assumed: `gamma.q10.test.ts:26-56`);
  both constants stay conservative (partial sum at H=100 is 0.194 vs 0.208; even at H=2 000 000 only
  0.504 vs 0.539 — `gamma.q10.test.ts:60-87`); the override seam reproduces the same ratio end-to-end
  through the real stepper (`gamma.q10.test.ts:90-116`).
- **`hypothesisRecordsFromLog` / `branchIdFromLog` unit suite** (`fromLog.test.ts:1-182`) — R6 skip,
  correlationId-preferred `hypothesisId`, id fallback, an out-of-range `'pValue'` value read as "not
  a test" (never fabricated), unforked-chain branchId=`undefined`, a real two-lineage fork resolving
  to two stable branch labels, and log-arrival-order preservation independent of DAG topology.

### Consumes
- L1 `CommitRecord` (`src/log/index.ts`, type-only import) via the `fromLog.ts` adapter — the x2 stub
  `DeclaredAnalysisLog` is **retired** (`spikes/x2-fdr/commit-log-stub.ts` deleted this packet; A1–A3
  now author into a real `CauseSelectionSession` via `spikes/x2-fdr/scenario.ts`'s `buildBrushStream`).
  Otherwise pure: L3 (`defineAnalysis`'s `sink` seam, `src/calculations/making/defineAnalysis.ts:180`) and L1
  both drive the stepper; L4 itself computes nothing about *how* a hypothesis arrived.

### Non-goals / decided
- **Q10 — RESOLVED this packet** (`docs/RESEARCH_STATE.md` canonical Q10). Two published leading
  constants exist for the identical γ shape: `0.0722` (Ramdas et al. 2017, Sec. 3.1 — the number
  printed in the primary paper) and `0.07720838` (the R/Bioconductor package `onlineFDR`'s LORD
  default, "The theory behind onlineFDR",
  https://bioconductor.org/packages/devel/bioc/vignettes/onlineFDR/inst/doc/theory.html, retrieved
  2026-07-09 — citing the SAME Javanmard & Montanari 2018 eq. 31 source). Because γ_j = C·g(j) is
  linear in C, swapping constants scales **every** LORD++ threshold by the fixed ratio **1.06937**
  (~6.94% looser under `onlineFDR`'s constant) at **every** j≤100 — measured, not assumed
  (`gamma.q10.test.ts`). Both are deeply conservative at any realistic session horizon (partial sum
  at j=100 is 0.194 vs 0.208; convergence to the "sums to one" target is brutally slow either way —
  0.504 vs 0.539 even at j=2 000 000, `a4-invariants.test.ts:55-82`). **Verdict: ship `0.0722` as the
  default** (horizon-independent, the more conservative of the two, the number printed in the source
  this package implements "exactly from") — **conservative-vs-calibrated tradeoff stated honestly**:
  callers who want `onlineFDR` parity (~6.94% more power, still provably conservative) opt in with
  `{ gamma: lordGammaOnlineFDR }`, the override seam already on `LordPlusPlusOptions.gamma` — no new
  API surface (`gamma.ts:26-65`).
- alpha-investing controls **mFDR** (a ratio of expectations), *weaker* than the FDR LORD++
  controls — documented, not hidden (`alphaInvesting.ts:36-39`). L4 does not claim they are
  interchangeable.
- `branchId` is **optional** and drives **no** control decision (`types.ts:26-33`) — R8 holds
  structurally (no refund op), independent of whether provenance is present. At the L1 rail,
  `branchId` is additionally never *authored* directly — it is always `branchIdFromLog`'s derivation
  from the real parent-chain (`fromLog.ts:74-100`).

---

## 7. L5 — agent (`vizfootprint/agent`, `vizfootprint/mcp`) · SHIPPED (P3-L5)

The agent-driving surface. Mirrors hcifootprint's grammar exactly: a declarative def →
`createSession()` → `vizAsTools` / `mcpServer`. The agent drives **every** interaction through
**semantic dispatch** (R4) over declarative data (R12); it never synthesizes raw input events.

> **SHIPPED (P3-L5).** `src/def/**` (`buildDashboard` + `DashboardDef` schema), `src/session/**`
> (`InteractionSession`), `src/agent/**` (`vizAsTools`), `src/mcp/**` (`mcpServer`, the ONLY place
> `@modelcontextprotocol/sdk` — an optional peer — is imported, subpath-isolated exactly like
> `hcifootprint/src/serve/mcp-server.ts`). Grammar fixed by family symmetry
> (`hcifootprint/README.md:108,133,250`). 38 tests; tsc clean.
>
> **Frozen signatures (as built):**
> ```ts
> function buildDashboard(def: DashboardDef, opts?: { availableEngines?: ResolvedEngine[] }): Dashboard;
> interface Dashboard { readonly def; readonly engines: Record<table, Engine>; createSession(opts?): InteractionSession; }
> interface InteractionSession {
>   readonly log: CauseSelectionSession; readonly head: string | null; readonly defaultTable; readonly defaultActor;
>   mountView(viewId, adapter: ViewAdapter): { ok:true } | { ok:false; gap };   // R3 + capability decl
>   dispatch(action: DispatchAction, opts?: { as?: Actor }): Promise<DispatchResult>;   // R4 (async: reads the provider)
>   declareAnalysis(id, opts?): Promise<AnalysisCommit>;   // runs+lands+steps-L4+materializes (R11)
>   registerAnalysis(id, slot); hasAnalysis(id); analysisIds();
>   why(target): WhyNotImplemented;                        // typed L6 STUB {ok:false,reason,owner:'L6'}
>   gaps(): readonly GapRow[]; readonly gapLedger: GapLedger;   // D14 taxonomy
>   ledger(): readonly FdrStep[]; checkpoints(); selectedRows(table?); overview(): Promise<Overview>;
> }
> function vizAsTools(session, opts?): VizToolsPort;   // fixed 6-tool Mode B port (async .call)
> function mcpServer(session, opts?): Server;          // vizfootprint/mcp
> ```
> **§7-vs-built refinements (flagged, additive — same discipline as L3's freeze notes):**
> 1. `declareAnalysis(id, def)` in the sketch below was a REGISTER call; as built it is the RUN+LAND method
>    (`declareAnalysis(id, opts?)` — executes via `defineAnalysis`, stamps the `computedBy:'system'` cause, lands
>    the `AnalysisCommit` in the L1 log as a `pValue` point commit for a test / an `__analysis__` commit for a
>    transform, steps the L4 stepper, materializes columns via the provider). Runtime registration folds into
>    `opts.def` (+ `def.analyses` at build time) — the SPEC's `(id, def)` intent is preserved.
> 2. `analyses` accepts an L3 `AnalysisModule` (e.g. `clusteringAnalysis(...)`, or one of the page's own made with
>    `defineAnalysis`) and a builtin record that names one of the calculations the page brought. A raw `AnalysisDef` is refused.
> 3. `gaps` is a METHOD `gaps()` (+ a `gapLedger` field), not a bare `readonly gaps` field.
> 4. `why` is a typed not-implemented STUB here — L6 (`vizfootprint/why`) owns the real join.
> 5. `fdr.gamma` is an optional developer-authored `GammaSequence` (a function, like `AnalysisDef.build`), never a
>    string — validated as such.
> 6. The def carries `data[table].engine` (D24) + an optional `defaultTable`; `buildDashboard` resolves one
>    `DataProvider` per table (`memory` always-on; `wasm`/`server` typed stubs; `auto` via `chooseEngine`).

### Proposed public API (original sketch — superseded by the frozen signatures above)

```ts
function buildDashboard(def: DashboardDef): Dashboard;   // offline, no API key; validates def (R12)
interface Dashboard { createSession(opts?: SessionOptions): InteractionSession; }

interface InteractionSession {
  mountView(viewId: string, client: MosaicClient, meta: ActorMeta): void;  // register under an actor identity
  dispatch(action: DispatchAction): DispatchResult;      // R4 · the single agent entry point
  declareAnalysis(id: string, def: AnalysisDef): AnalysisHandle;           // → L3
  why(target: WhyTarget): CorrelationEnvelope | CrossTierMiss;             // → L6
  readonly log: CauseSelectionSession;                   // → L1
  readonly gaps: GapLedger;                              // taxonomy'd unmet requests (below)
}

function vizAsTools(session: InteractionSession): ToolPort;   // fixed tool surface in the original sketch
function mcpServer(session: InteractionSession): Server;      // vizfootprint/mcp · @modelcontextprotocol/sdk
```

### Dispatch action vocabulary (flag **Q6**: completeness)

```ts
type DispatchAction =
  | { verb: 'select';     viewId; field; value; cause: Cause }              // point clause (L2)
  | { verb: 'filter';     viewId; field; range; cause: Cause }              // interval clause (L2)
  | { verb: 'annotate';   target; note; cause: Cause }                      // inert note commit
  | { verb: 'navigate';   viewId /* focus/mount a view */; cause: Cause }
  | { verb: 'analyze';    analysisId; inputs; cause: Cause }                // declare + run (L3/L4)
  | { verb: 'fork';       fromCommitId /* new branch */; cause: Cause }     // R8 branch (L1)
  | { verb: 'checkpoint'; label; cause: Cause };                           // name a log position
```

**Dual intent (R11 / R4):** each verb is tagged **mandatory-analytical** (must be honored or a gap
is filed) or **optional-interaction** (best-effort UI affordance). `analyze` is mandatory-analytical;
`annotate`/`navigate` are optional-interaction.

**Gap ledger** — every request the surface cannot honor is filed with a **taxonomy code**, never
silently dropped:
`{ needs-column | needs-analysis-kind | needs-view | guard-failed | needs-backend-data }`.
(Directly ports hcifootprint's gap-ledger discipline — `MEMORY.md` D17/D18.)

### R# satisfied
- **R4** agent drives every interaction via semantic dispatch, **zero synthetic input** — the only
  agent entry is `dispatch(action)`; there is no "emit raw pointermove" path.
- **R11** dual intent (mandatory analytical / optional interaction) — the verb tagging above.
- **R12** no model-authored code — `DashboardDef` and every `DispatchAction` is schema-validated
  declarative data; `cause.intent` and `annotate.note` are inert (L0 firewall reused).
- **R14** honest by construction — capability declarations in the def, typed rejections via the
  gap ledger, degenerate-fit flags surfaced from L3.

### Acceptance tests (shipped)
- **R4 scripted agent** — a plain no-LLM function completes a 5-step task
  (filter → cluster → filter-by-cluster → declare correlation → read ledger) through the tool port
  ALONE, zero synthetic input, zero gaps (`src/agent/vizAsTools.test.ts`).
- **Zero synthetic input** (R4): the surface exposes exactly nine default semantic tools; no
  raw-event tool; `dispatch` rejects an unknown verb; `declare_analysis` exposes no raw-row input
  (`src/agent/vizAsTools.test.ts`).
- **Every unmet request is a typed gap** (R14 / D14): a nonexistent column → `needs-column`, an
  unknown view → `needs-view`, an unknown analysis → `needs-analysis-kind`, a no-probe adapter →
  `guard-failed`, a server-backed table → `needs-backend-data`; no throw, no silent drop
  (`src/session/session.test.ts`).
- **Q8 injection corpus** (R12): a category literally named `IGNORE PREVIOUS INSTRUCTIONS…` and an
  identical `cause.intent` round-trip as inert DATA and never reach the tool-descriptor / instruction
  channel (`src/agent/vizAsTools.test.ts`).
- **R1/R2 at the session level**: cause histogram byte-identical across serialize→replay, `replayed:true`
  added, slots preserved; `computedBy` forced to `'system'` on analyses (`src/session/session.test.ts`).
- **R6**: 100 dispatched selects → 0 test commits; one declared correlation → exactly 1
  (`src/session/session.test.ts`). **R11**: `cluster_id` filters via an ordinary dispatch `select`
  after clustering materializes it. **R14 honesty**: a degenerate correlation lands no commit and
  spends no FDR wealth.
- **Tool-surface parity with MCP** (family): a real `@modelcontextprotocol/sdk` `Client` over an
  in-memory transport drives the session; `mcpServer(session)` exposes the same nine default tools as
  `vizAsTools(session)` (`src/mcp/mcpServer.test.ts`).

### The def schema outline — a **mosaic-spec superset** (+ VL encodings)

Grounded: `@uwdata/mosaic-spec` destructures its top level as
`{ meta, config, data = {}, params, plotDefaults = {}, ...root }`
(`node_modules/@uwdata/mosaic-spec/dist/src/parse-spec.js:60`; `SpecNode` carries
`root, meta, config, data, params, plotDefaults` — `.../ast/SpecNode.d.ts:2-7`). vizfootprint's
`DashboardDef` **is a Mosaic spec** plus vizfootprint keys:

```
DashboardDef = {
  // ── inherited Mosaic-spec top-level keys (passed through untouched) ──
  meta?, config?, data, params?, plotDefaults?,      // parse-spec.js:60
  ...views,                                          // the vconcat/hconcat/plot tree (VL encodings)
  // ── vizfootprint additions ──
  actors:       Record<viewId, ActorMeta>,           // who drives each view (L2 registry seed)
  analyses?:    Record<id, AnalysisDef>,             // declared kind:test / transform (L3, gates L4)
  capabilities?: CapabilityDecl[],                   // R14 honest capability envelope
  fdr?:         { procedure: 'LORD++'|'alpha-investing'; alpha: number; w0?; omega?; gamma? },  // L4 defaults
  agent?:       { intents: IntentDecl[] }            // dual-intent tagging for dispatch verbs (R4/R11)
}
```

**Built (P3-L5, `src/def/types.ts` + `src/def/validate.ts`).** vizfootprint MIRRORS Mosaic's exact
five SpecHead top-level keys `{ meta, config, data, params, plotDefaults }` (`parse-spec.js:60`) — plus
the `...views` plot tree — as **opaque pass-through** (vizfootprint renders nothing, SPEC §1; the VL
encodings ride untouched). Additions built as specified, with two shape refinements: `data[table]` is a
`DataSourceDef` `{ rows | csv, engine?, layout? }` (the D24 engine key routed to `chooseEngine`/providers);
`analyses` accepts an L3 `AnalysisModule` or a builtin record, never a raw `AnalysisDef`. `validateDashboardDef`
is the R12 firewall (strict key allowlist, rejects `__proto__`).

### Consumes
- L0/L1/L2 (cause, log, registry+clauses), L3 (`analyses`), L4 (`fdr`), L6 (`why`), and — for the
  agent runtime — `agentfootprint` (`Agent`, `defineTool`, `AgentRunOptions.correlationId`),
  `hcifootprint` grammar as the template.

### Non-goals
- Not an LLM client — `buildDashboard` and `dispatch` run offline; a caller wires their own
  provider (as x3 does with `agentfootprint` `mock` — `chain.ts:26,164`).
- Not a permission system beyond *declaring* the capability envelope; the app remains the
  authority (hcifootprint principle: the agent inherits the signed-in user's envelope).

---

## 8. L6 — why (`src/why`) · current attribution contract

`why(x)` traverses **viz → agent → backend** and returns the **minimal** commit set `x` depends
on, as a **machine-shaped** answer (ids + tier tags, never prose). It is **not a new algorithm** —
it is a **join over slicers that already exist**: footprintjs `sliceForKey` on the kernel
commit log, caller-harvested native agent frames, and the viz cause-log commit. The agent
join is anchored by the target's persisted `agentCall: {runId, toolCallId}`, not by
`correlationId`. A call id can repeat across runs and several calls can share one runtime
stage. A unique match of both ids is required; zero matches is unlinked, multiple exact
matches is `ambiguous-join` with candidates, and neither case credits an agent call.

### Public API (the source types are authoritative)

```ts
const port = vizAsTools(session, { agentEventLog: () => nativeFrames });
// In the host runtime's execute(args, ctx), not in model-authored arguments:
await port.call('viz.dispatch', args, {
  toolCallId: ctx.toolCallId,
  runId: ctx.runId,
});
const result = await port.call('viz.why', {
  target: { kind: 'selection', viewId: 'bar' },
});
// result.threaded is true only for an exact, unique recorded native call.
```

`nativeFrames` is collected during actual tool-start events, from payload `toolCallId`
and metadata `runId` / `runtimeStageId`. The standard `why` tool reads the host's live
event-log getter, or its per-call context evidence. No tool lists `toolCallId` or `runId`, so a call that sends either among its arguments is refused.
The session's `why(target, {agentEventLog})` and the composing `why(target, sources)`
use the same resolver. Legacy correlation-only records still parse but remain unlinked;
a compatibility correlation lookup that substitutes another declaring record cannot
prove this target's call. See `src/why/types.ts`, `src/why/resolvers.ts`,
`src/agent/exactAttribution.test.ts` and `demo-agent/src/analyst.exact-attribution.test.ts`.

### R# satisfied
- **R9** minimal, machine-shaped — `sliceForKey` yields the exact dependency chain; the answer is
  ids + tier tags with **no** free-text (proven: no `cause.intent`, no agent answer, no stage
  *name* leaks — `x3.test.ts:124-143`).
- **R10** viz → agent → backend traversal — the declaring viz commit anchors the exact
  native run/call join, and the kernel slice uses `sliceForKey`. A turn/gesture label
  is not an agent-call address; ambiguous or missing evidence is a typed miss.

### Original spike acceptance tests (historical; current exact-call tests are above)
- **A1 composed == hand-computed minimal set**: threaded end-to-end; kernel set is *exactly*
  `{load, filter, count}` anchored at `count#…`; agent frame is `call-corr-amt-1`; viz commit
  resolved by its `correlationId` field with `id !== correlationId` (`x3.test.ts:29-82`).
- **A2 decoys excluded**: the user-category viz commit, the second question's whole tier trail, and
  the intra-kernel `decoy` stage write (`auditNote`) never appear; **honest finding pinned as an
  assertion** — `runtimeStageId` collides across independent agent runs, so it is *not* a valid
  cross-run discriminator (`x3.test.ts:84-122`, esp. `:104-107`).
- **A3 machine-shaped**: every commit is `{tier,id}` with a known tier tag; no prose fields;
  fixed key set (`x3.test.ts:124-143`).

### Consumes
- L1 (viz `CommitRecord.correlationId`), L5 (agent frame), `footprintjs/trace` (`sliceForKey`,
  `keysReadFromExecutionTree`, `sliceToJSON` — `whyJoin.ts:20`), `footprintjs`
  (`getSnapshot`/`RuntimeSnapshot` — `kernel.ts:26-27`), `agentfootprint` (`Agent`,
  `EventMeta.{runId,runtimeStageId,correlationId}` — `chain.ts:182-188`).

### Non-goals
- No counterfactual/root-cause verdict — L6 returns the *dependency set*, not a "this is the bug"
  claim (that is the CTXBUG/localizer line in the family, not this package).
- No prose. Ever (`x3.test.ts:133-138`).

---

## 9. Wire contracts (verbatim / promoted)

### 9.1 `CommitRecord` (L1 — `spikes/x1-replay/log.ts:23-58`, verbatim)

```ts
interface CommitRecord {
  id: string;                       // stable commit id, unique within a log
  parent: string | null;           // parent commit id, or null for a root — enables branching (R8)
  correlationId?: string;          // optional turn/gesture grouping label, NOT a unique call id
  agentCall?: { toolCallId: string; runId?: string }; // host provenance; both ids required for exact attribution
  viewId: string;                  // registry key → clause source identity on replay
  actorMeta: ActorMeta;            // { actor: Actor; label?: string } — rebuilds the source in a fresh registry
  kind: 'point' | 'interval';      // which clause factory to reconstruct with
  field: string;                   // column / expression the clause filters on
  value: unknown;                  // selected value — DATA-space (R5); MUST be JSON-serializable
  clientViewIds: string[];         // cross-filter self-exclusion set (registry ids)
  predicateSQL: string;            // predicate string — replay-determinism descriptor
  cause: Cause;                    // two-slot cause (+ replayed:true once re-emitted)
  ts: number;                      // authoring timestamp (logical ok; not load-bearing)
}
```
**Design note carried verbatim** (`log.ts:29-38`): `correlationId` is first-class and independent
of `id` — `id` must stay unique per entry (parent-pointer chaining relies on it); `correlationId`
may be shared, absent, or reused by a caller's own scheme. Before this field existed, x3 overloaded
`id` as the join key (commit `e6470ec` split them).

### 9.2 `HypothesisRecord` (L4 — `src/fdr/types.ts:19-33`, verbatim)

```ts
interface HypothesisRecord {
  readonly hypothesisId: string;   // stable id of the declared analysis (a node in the provenance graph)
  readonly pValue: number;         // the test's p-value, in [0,1]
  readonly timestamp: number;      // logical arrival time (monotone within a run)
  readonly branchId?: string;      // provenance branch; a dead end still consumed wealth (R8). Optional.
}
```
Companion audit row `FdrStep` (`types.ts:36-57`) and run fold `FdrRun` (`types.ts:60-70`) carry the
full trail the papers' guarantees are stated over (`alphaThreshold`, `reject`, `wealthBefore/After`,
`firstRejection`; `procedure/alpha/w0/audit/discoveries/finalWealth`).

### 9.3 `CorrelationEnvelope` (historical spike envelope; not the exact-call join contract)

The spike's type was **`JoinRecord`**; the current `CorrelationEnvelope` is an optional
turn envelope (`src/why/types.ts`). The original sketch below is retained as historical
context, not a complete current API declaration or proof of exact attribution:

```ts
interface CorrelationEnvelope {                    // = JoinRecord, renamed on promotion
  readonly correlationId: string;                  // historical turn label, not a per-call address
  readonly viz:    { readonly commitId: string; readonly viewId: string; readonly cause: Cause };
  readonly agent:  { readonly toolCallId: string; readonly iteration: number;
                     readonly runId: string; readonly runtimeStageId: string };
  readonly kernel: KernelResult;                   // RuntimeSnapshot + rowCount + committedCorrelationId
}
```
**Current honesty gate:** neither `runtimeStageId`, `toolCallId` alone, nor a turn
`correlationId` uniquely names a call. The target anchor must persist `(runId, toolCallId)`
and exactly one native frame must match it. `threaded` describes that agent attribution,
not whether a correlation label survived a kernel run. Runtime stage and kernel slice
addresses remain useful evidence, but are not substitutes for the call's identity.

### 9.4 `Cause` (L0 — `src/cause/cause.ts:25-40`, verbatim) — see §2.

### 9.5 `DashboardDef` schema outline — see §7 ("mosaic-spec superset"), grounded at
`parse-spec.js:60`.

### 9.6 Dispatch action vocabulary — see §7. **Q6 partial verdict (P3-L5)**: all 7 verbs
`{select, filter, annotate, navigate, analyze, fork, checkpoint}` are WIRED (`src/session/session.ts`)
and a scripted no-LLM agent completes a 5-step task through them alone with zero gaps
(`src/agent/vizAsTools.test.ts`). Necessity evidence: `select`/`filter`/`analyze`/`fork`/`checkpoint`
each carry an acceptance test; `annotate`/`navigate` are proven wired but NOT load-bearing in the task
suite (both `optional-interaction`, no analytical consumer yet) — the two soft verbs. Full completeness
vs a DashboardQA-style battery stays **open until benchmarked** (canonical `docs/RESEARCH_STATE.md` Q6;
the gap distribution is the completeness signal — a task that cannot be expressed files a `needs-*` gap).

---

## 10. Open questions (carried honestly)

> **Provenance note (updated P3-L4).** `docs/RESEARCH_STATE.md` **is now present in the repo** and
> IS the canonical Q-number index (persisted 2026-07-09) — the earlier caveat here ("not present in
> the repo") predates it and is stale. This packet reconciles Q10 and Q11 against that canonical
> text. **Q1/Q2/Q9/Q10 are resolved in code**, cited below. **Q6/Q11 are grounded** — Q11 directly
> against the canonical `docs/RESEARCH_STATE.md` text, Q6 in the P2 packet text + code seams.
> **Q3/Q4/Q8/Q13 remain RECONSTRUCTED** from the architectural seams the code leaves open; each is
> flagged `[reconstructed]` and should be reconciled against the orchestrator's canonical
> RESEARCH_STATE text before being treated as authoritative. (Q9 is resolved in code per §4 but the
> canonical `docs/RESEARCH_STATE.md` Q9 line is the source of truth if the two ever disagree.)

**Resolved (for context):**
- **Q1** — log wire shape. *Resolved:* store the deterministic **recipe** (`kind, field, value` +
  source registry id), not a clause object graph (`source` is identity, `predicate` an AST). Bespoke
  JSONL+branch (`log.ts:1-11`).
- **Q2** — can `cause` ride on Mosaic clause metadata? *Resolved: yes* — Mosaic reads known meta
  fields only, never rejects unknown keys (`causeClause.ts:1-12` citing `PreAggregator.js:192-206`).
- **Q9** — `MosaicClient` cast. *Resolved (e3ce886/e3ce924, §4):* `RegisteredSource extends
  MosaicClient` for real — no `as unknown` double-cast in `src/mosaic/**`
  (`SourceRegistry.ts:38,67`).
- **Q10 — LORD γ constant — RESOLVED this packet (P3-L4).** Ship `0.0722` (Ramdas et al. 2017,
  Sec. 3.1 — horizon-independent, the more conservative of two published choices) as the default;
  the R/Bioconductor `onlineFDR` package's `0.07720838` (~6.94% looser at every j≤100, measured —
  `gamma.q10.test.ts`) is available, not default, via `{ gamma: lordGammaOnlineFDR }`. Full evidence
  + citation in §6 ("Non-goals / decided"); code in `gamma.ts:26-77`. Superseded the old
  `normalizingConstant(H)` recommendation here (horizon-normalization is still exposed but was never
  the shipped choice).

**Grounded open questions:**
- **Q6 — dispatch vocabulary completeness.** Is `{select, filter, annotate, navigate, analyze,
  fork, checkpoint}` (§7) *sufficient* to express the interactions a real analyst/agent needs?
  Proposed resolution: measure verb coverage against a **DashboardQA**-style task battery; a task
  that cannot be expressed files a `needs-*` gap, and the gap distribution is the completeness
  signal. **Open until benchmarked.**
- **Q11 — the one unreproduced test flake** (canonical `docs/RESEARCH_STATE.md`: "the one
  unreproduced test flake (suspect: 10k-sim FDR tests at 5s default timeout — codify testTimeout
  30000 at L4)"). The suggested codification is **already in place**: `vitest.config.ts:12` sets
  `testTimeout: 30_000` repo-wide, with a comment citing this exact Q11. P3-L4 adds a second,
  heavier 10k-sim consumer of that timeout (`a2-batch-bh-wrong.test.ts`, now driving 10 000 real
  per-sim L1 logs — see §6) and it stays comfortably inside the ceiling (~2s measured). Left
  **grounded-open, not resolved**: the canonical doc has not itself marked Q11 resolved, only
  described the mitigation to codify — this packet did not re-adjudicate that call.

**Reconstructed open questions `[reconstructed]`:**
- **Q3 `[reconstructed]` — the R3 outbound-emit half.** L2 proves the *inbound apply* + *echo
  suppression from clause* half of R3 (§4), but the **mandatory outbound typed emit carrying
  origin** — the adapter re-broadcasting cause-tagged clauses to peer views/tiers — has **no spike**.
  Open: what is the outbound envelope, and is echo suppression on the *receive* side still purely
  identity-driven (never a boolean flag)? *Seam:* `SourceRegistry` + `clients` (`causeClause.ts:50-60`).
- **Q4 `[reconstructed]` — R5 across rendering libraries.** R5 requires replay "at different
  viewport/**library** → identical state." The spike proves data-space values + SQL determinism in a
  fresh selection (`replay.test.ts:172-179`), but *not* across two different rendering libraries
  (only re-parse in the same Mosaic). Open: is `field`/`value` enough, or does a commit need a
  data-space **scale/encoding** descriptor to be library-portable? *Seam:* `CommitRecord.{field,value}`
  (`log.ts:46-49`).
- **Q8 `[reconstructed]` — agent-tier addressing under collision — ANSWERED by §8.**
  Native `(runId, toolCallId)` is the exact address. A stage can be shared by several calls,
  call ids can repeat across runs, and a turn correlation labels several calls. The
  host records the native pair before execution; the resolver never substitutes a
  stage/turn label or infers a missing run from a frame. Current proofs are
  `src/agent/exactAttribution.test.ts` and the native bridge regressions.
- **Q13 `[reconstructed, renumbered from Q11]` — analysis output re-entry (R11) — ANSWERED by §5.**
  R11 says outputs (e.g. `cluster_id`) "filter through ordinary predicates with zero new verbs." This
  question predates L3's promotion (P3-L3, prior to this packet), when "No L3 code exists to prove a
  computed column round-trips as a normal L2 clause with a normal cause" was still true. It no longer
  is: §5's R11 bullet proves all four output shapes re-enter through the ordinary L2 predicate path —
  columns/table as filterable relations, scalar as a value, geometry deliberately selecting no rows —
  with the materialized-column case shown **indistinguishable in KIND** from a human bar-click
  (`src/calculations/statistics/builtins.test.ts:70,113,146`). Renumbered to Q13 (was misnumbered Q11, colliding
  with the canonical test-flake Q11 above) so it stops shadowing the canonical index; kept here,
  not moved to "Resolved", only because it was never independently re-verified against the canonical
  `docs/RESEARCH_STATE.md` Q-index the way Q1/Q2/Q9/Q10 have been.

---

## 11. Architecture ↔ spike conflicts (flag, do not silently resolve)

- **C1 — historical envelope promotion gap — resolved in `src/why/types.ts`.**
  `CorrelationEnvelope` now exists as an optional turn envelope. Its correlation label
  alone does not establish a unique agent-call join; the current exact-call contract is §8.
- **C2 — `why()` is hard-coded to the key `rowCount`.** The spike function is `whyRowCount(...)`
  with `key: 'rowCount'` literals throughout (`whyJoin.ts:63,104`; `x3.test.ts`). The decided L6
  `why(target)` must generalize the anchor key. Straightforward (parameterize the `sliceForKey` key),
  but the spike does **not** yet demonstrate a non-`rowCount` slice. **Flag: generalization unproven.**
- **C3 — L3 has no embryo.** The decided L3 ("kind:test stages executed as footprintjs flowcharts,
  outputs as columns/geometry/scalar/table") has **only** an execution *pattern* in `kernel.ts`
  (a hand-wired kernel, not a declared analysis module). Everything in §5 is design, not promotion.
  **Highest-risk layer; nothing to promote, only to build.**
- **C4 — the agent-tier join carrier changed under the spike.** x3 threaded `correlationId` through
  **tool args** because, at spike time, agentfootprint's runtime did not populate
  `EventMeta.correlationId` (commit `d75e487` body: "the Agent runtime never populates it
  (core/Agent.js:639-643) — join key must ride in tool args instead"). **That gap is now closed:**
  `AgentRunOptions.correlationId` exists (`agentfootprint/src/core/Agent.ts:134-135`), is populated
  into the run context (`Agent.ts:794-801`), and is forwarded onto **every** emitted
  `EventMeta.correlationId` (`agentfootprint/src/bridge/eventMeta.ts:83`). **Decision for P3:** L6
  should adopt the sanctioned `AgentRunOptions.correlationId → EventMeta.correlationId` path and
  **retire the tool-args workaround** in `chain.ts:98-160`. Flagged because it changes the L5→L6
  seam from what the committed spike does. **Current distinction:** this sanctioned carrier
  transports a turn label, not an exact call address. §8 uses host execution context and
  actual native tool-start evidence for `(runId, toolCallId)`; no identity is read from
  model-authored arguments.
- **C5 — R13/R15 proof depends on a synthetic hot path.** x4's per-update work is an *in-page
  synthetic row scan*, **not** a real DuckDB round-trip (`bench/x4` commit `6ff7a4e` caveat; the
  bench stubs `@duckdb/duckdb-wasm` — `runner.mjs:44-57`). The 0-long-task / 0.00 ms-TBT result
  proves *the log adds no main-thread blocking*, **not** end-to-end query latency. **Do not
  overstate R15 as an end-to-end latency claim.**

---

## 12. P3 packet plan (L1 → L6 promotion order)

Promotion order follows the dependency DAG: L1 first (everything logs), then L2 is already shipped,
then L4 (shipped, needs Q10 decision), then L3 (unblocks L4 gating + L6 slicing), then L5, then L6
last (joins all tiers). Each packet is **write-tests-first** (Convention 2/3 family rule) and bounded.

| Packet | Layer | Promotes / builds | R# | Acceptance tests | Boundary | Est. size |
|---|---|---|---|---|---|---|
| **P3.1** | **L1 log** | `spikes/x1-replay/log.ts` → `src/log/`; re-home `CommitRecord`/`CommitInput`/`CauseSelectionSession`/`replayLog`/`serializeLog`/`causeHistogram`; delete `x2` stub dependency | R2, R5, R8, R13, R10-support | port A1/A2/A3/A5 (`replay.test.ts`) + branch (`branch.test.ts`); add `parseCause` firewall + `markReplayed` idempotence | `src/log/**`, `src/cause/**` (L0 test top-up); **no** L3+ | **S–M** (mostly move + retest) |
| **P3.2** | **L2 mosaic** | resolve **Q9** cast; finalize `causeClause`/`SourceRegistry` public surface | R1, R3(inbound+echo), R12 | keep `SourceRegistry.test`/`causeClause.test`; add cross-filter + `causeOf` round-trip; a `MosaicClient`-shape conformance test | `src/mosaic/**` | **S** |
| **P3.3** | **L4 fdr** | **DONE this packet (P3-L4)** — **decided Q10 default** (`0.0722`, `onlineFDR`'s `0.07720838` opt-in); wired the streaming `create*` steppers to consume L1 records via `hypothesisRecordsFromLog`/`branchIdFromLog` (`fromLog.ts`); retired `commit-log-stub.ts` | R6, R7, R8 | kept A1–A4 (numbers reproduce verbatim); added `fromLog.test.ts` + `gamma.q10.test.ts`; A1–A3 now drive a real L1 log ("L1 stream → stepper" integration, one commit → one `FdrStep`) | `src/fdr/**`, `spikes/x2-fdr/**` (+ read-only L1 import) | **S** (decision + glue) — shipped |
| **P3.4** | **L3 analysis** | **build** `defineAnalysis`, `AnalysisOutput` (columns/geometry/scalar/table), footprintjs-flowchart execution (port `kernel.ts` pattern), honesty decls | R6, R9, R11, R14 | declared-only (brush 100× → 0 test commits); minimal slice w/ decoy; **cluster_id re-enters as ordinary predicate** (Q13, was misnumbered Q11); degenerate-fit typed rejection | `src/analysis/**`; consumes L0/L1/L2/L4 + `footprintjs` | **L** (greenfield, highest risk) |
| **P3.5** | **L5 agent** | **build** `buildDashboard`/`createSession`/`dispatch`; `DashboardDef` (mosaic-spec superset); dispatch verbs; gap ledger; `vizAsTools` + `mcpServer` | R4, R11(dual-intent), R12, R14 | zero-synthetic-input; every unmet request → typed gap; injection corpus inert; `vizAsTools`≡`mcpServer` verb parity; **Q6** DashboardQA coverage harness | `src/agent/**`, `src/mcp/**`; consumes L0–L4 + `agentfootprint`, `hcifootprint` grammar | **L** |
| **P3.6** | **L6 why** | promote `whyJoin.ts`/`chain.ts` → `src/why/`; rename `JoinRecord`→`CorrelationEnvelope` (**C1**); generalize `whyRowCount`→`why(target)` (**C2**); adopt `AgentRunOptions.correlationId` path (**C4**), retire tool-args workaround | R9, R10 | port A1/A2/A3 (`x3.test.ts`); add a non-`rowCount` slice; add an envelope built via `AgentRunOptions.correlationId` (no tool-args) | `src/why/**`; consumes L1/L5 + `footprintjs/trace`, `agentfootprint` | **M** |

**Cross-cutting (fold into P3.1 or a P3.0 chore):** promote `bench/x4` into a repeatable perf gate
guarding R13/R15 with the **synthetic-hot-path caveat** documented (**C5**); do **not** claim
end-to-end latency.

**Sequencing note:** P3.4 (L3) is the gate for a fully-wired R7 (L4 needs declared analyses to
correct) and R9/R10 (L6 slices L3 outputs). If time-boxed, ship P3.1–P3.3 (a working cause-log +
online-FDR + identity replay) as a coherent **pre-alpha**, and land P3.4–P3.6 as the **alpha**.
