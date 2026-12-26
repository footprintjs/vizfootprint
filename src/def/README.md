# def — the declarative dashboard

`buildDashboard(def)` takes a `DashboardDef` — a Mosaic-spec superset — validates it against a strict allowlist, resolves each table's engine, promotes each declared analysis, and hands back a `Dashboard`. Everything the def states is inert data: a hostile string in a label or an analysis id is stored and echoed verbatim, never interpreted.

## Where each rule lives

[Declarations](declarations/README.md) → [validation](validation/README.md) → [dashboard assembly](build/README.md).
The same [layer rules](layer/README.md) and [built-in analysis specifications](builtin/README.md) serve both builders.

## An analysis can be named, not written

Read key by key, a `DashboardDef` is **data** — except two keys. `fdr.gamma` is an optional developer-authored sequence, and `analyses` used to be code in both of its forms: `AnalysisDef` requires `build` / `toRunInput` / `readOutput` functions, and `AnalysisModule` is *detected* by its `run` function. The built-in analyses are factories over plain options, but nothing resolved a NAME to one — so a definition could not name an analysis without someone writing TypeScript, and `JSON.parse(text)` could never produce one.

An analysis slot now takes a third form: a **record naming a builtin and its options**.

```ts
analyses: {
  byDisease: { builtin: 'groupBy',     by: 'disease', measure: 'cases' },
  linked:    { builtin: 'correlation', x: 'cases', y: 'ytd' },
  trend:     { builtin: 'regression',  x: 'cases', y: 'ytd', minPoints: 12 },
  bins:      { builtin: 'clustering',  table: 'cells', column: 'cases', k: 4 },
  rate:      { builtin: 'formula',     table: 'cells', expression: 'cases / population * 1000', name: 'rate' },
  map:       { builtin: 'layout',      algo: 'stress', table: 'nodes', edges: 'edges' },
  ends:      { builtin: 'bringOver',   table: 'edges', from: 'nodes', columns: ['x', 'y'] },
  incoming:  { builtin: 'rollup',      table: 'nodes', from: 'edges', by: 'target', measures: [{ as: 'in', expr: { op: 'count', args: [{ col: 'target' }] } }] },
  per100k:   { builtin: 'derive',      table: 'cells', name: 'per100k',
               column: { ops: 1, kind: 'row', expr: { op: 'div', args: [{ col: 'cases' }, { col: 'population' }] } } },
  totals:    { builtin: 'aggregate',   table: 'cells', name: 'by_disease', ops: 1, groupBy: ['disease'],
               measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } }] },
  score:     { builtin: 'keyedColumn', table: 'cells', name: 'score', values: [['a', 0.9], ['b', 0.4]],
               receipt: { formula: 'zscore', parameters: { of: 'cases' }, inputs: { cells: 'sha256:9f2c…' } } },
}
```

The record's keys **are** the factory's own options, so there is one vocabulary and no second one to keep in step. One option has no spelling: `correlationAnalysis`'s `pValue` judge is a function, so a declared correlation takes the built-in judge, the exact t test on n − 2 degrees of freedom (`correlationPValue`, valid from 3 rows; below that the correlation is not tested and lands nothing) — a caller who wants their own is writing code, and passes the module.

A page can also bring a **kind of its own** beside these, `buildDashboard(def, { analyses: [runningMean] })`, and then name it in a record like any other. That is experimental. [`builtin/brought/README.md`](builtin/brought/README.md) says how one is written and what it is held to.

| the builtin | what it is | what it must be given |
|---|---|---|
| `groupBy` | a summary as a new queryable table | `by`, `measure` |
| `correlation` | Pearson's r as a scalar, with its p-value (t test, n − 2 degrees of freedom) | `x`, `y` |
| `regression` | an OLS line as a geometry layer | `x`, `y` |
| `clustering` | quantile bins as a new int column | `column`, `k` |
| `formula` | **an arithmetic expression over this table's number columns, as a new column** | `expression`, `name` |
| `layout` | **a network laid out as `x` and `y` columns on the nodes table: `stress` by distance, `layered` from top to bottom, `grid` in rows and columns** | `algo` |
| `bringOver` | **a related table's columns, fetched across the declared relations** | `table`, `from`, `columns` |
| `rollup` | **measures over the related table's rows that point at each row here, as new columns** | `table`, `from`, `measures` |
| `derive` | **a declared column: the closed op grammar, as a new column** | `name`, `column` |
| `rank` | a bounded ranking receipt over existing numeric observations | `schema`, `plan`, `operationId`, `resultRef` |
| `aggregate` | **a derived TABLE: one row per group, its measures the derive reducers** | `name`, `ops`, `groupBy`, `measures` |
| `keyedColumn` | **values a host computed, one per key, as a new column joined on the table's declared key** | `name`, `values`, `table` |

`formula` is the one whose content is a sentence a PERSON typed rather than options a developer chose, so it is the one this door judges twice: the grammar reads `expression` here, at validation, and refuses a token it has no rule for by naming it and its position (`analyses["rate"].expression is not a formula: the formula has no rule for "%" at position 7`); the SESSION then judges the columns it names against the table it will read, before the act exists. The grammar, the five functions it knows and every refusal either judge makes are in [`../analysis/README.md`](../analysis/README.md).

`derive` is the same act said as a TREE rather than as a sentence, which is what lets it hold comparisons, conditionals, strings, dates and a calendar — none of which arithmetic text can spell. This door judges the declaration's SHAPE (`column must be a derived-column declaration — { ops, kind, expr }`); the session judges the tree against the table's own columns, and refuses in the derive taxonomy rather than the general one. Like `bringOver`, it names one thing it may not: its table's absence vocabulary is the def's (`data[<table>].absence`) and rides beside the record as context, because a record that could name its own would name one nobody declared. The absence vocabulary itself must be able to say `present` (and `unknown`): a table may use its own words for the silences, but the derived-column arithmetic reads exactly that one word to know a row reported a value, so `validateAbsence` refuses a vocabulary without it — `states: ['not catalogued', 'unknown']` would read as absent in every cell of every row. The grammar, its 51 ops, its pinned answers and every refusal are in [`../derive/README.md`](../derive/README.md).

`keyedColumn` lands values the grammar cannot compute from the row — a score, a rank or a cluster a host computed over the whole table — as a real column, `(key → value)` pairs on the record, joined on the table's DECLARED key (`data[<table>].key`) in one walk: a `Map` of the pairs and one lookup per row, so the cost is linear in rows plus pairs (the keyed `case` a host had to write before was one comparison per row and branch). This door judges the pairs as data: a non-empty list of `[key, value]`, each key text or a finite number and no key twice (`analyses["score"].values[1] repeats the key "a" — one key has one value`), every value a finite number, text or true/false and all of one kind (a key left out is a missing cell; `null` is refused rather than read as one). The record names its `table` (required: a key is declared per table, so a record that left the table to whichever session reads it could join on another table's key), and an act that reads a different table is refused. Like `bringOver`, the record names no join column: the key is the def's, and rides beside the record as context (`BuiltinAnalysisContext.keys`, `keysByTable`); a table that declares none is refused at the session's door, in the derive taxonomy. Keys match by value and kind (`1` is not `'1'`) and nothing is coerced. The answer carries the join's counts (`output.join`: rows, matched, missing, values, unmatched, and the first 20 unmatched keys, `UNMATCHED_NAMED`), so a value whose key is not in the table is counted and named, never dropped silently. The pairs ride the commit, so a replay lands the same column from the log alone, and the column's type is read off the record's own values, so it survives the replay too. A rank or window operator in the grammar is a different thing and is not this record. The act is in [`../derive/README.md`](../derive/README.md), law 14.

**A receipt** may ride a `derive` or a `keyedColumn` record: a small free-form record of how the values were made (formula name, parameters, digests of the inputs). It is stored with the declaration, so the commit carries it and it is served back unchanged (`AnalysisAct.def.receipt`); the library never reads a key of it. This door judges only that it is data a log can carry — text, finite numbers, true/false, null, lists and records, no cycle, no getter, no hole — and that it is small: at most `RECEIPT_MAX_BYTES` (4,096) bytes as JSON and `RECEIPT_MAX_DEPTH` (16) levels deep. Past a bound it is refused in words and nothing lands (`analyses["score"].receipt is 5012 bytes as JSON, past the 4096 bytes a receipt may take — keep digests of large inputs, not the inputs`). No other builtin takes one (`receipt.ts`, `judgeReceipt`).

### What a column IS — and who may say it

`data[<table>].columns` is what the caller STATES about the table's own columns, one entry per field: a **role** (`identifier | dimension | measure`), a **scale** (`discrete | continuous`), a **label**, a **unit**, and a **type** where the provider's reading is not the truth (`ColumnDecl`, `../encoding/types.ts`). Declared or absent, never guessed — a rule that needs a role simply does not match a column that never declared one. The one exception is the SCALE, which falls back to the type (`number`/`date` → continuous, `string`/`boolean` → discrete) when nothing said otherwise, and the table's declared state columns, whose role `absence` is derived from `absence` rather than stated.

The words minus the type are `ColumnMeaning` (`../data/types.ts`), and they are one vocabulary with **two speakers**. The other is an ACT: an analysis on the `columns` channel says what it lands in the same words (`OutputColumn`, [`../analysis/README.md`](../analysis/README.md), "The `columns` channel: an act declares what it LANDS"), which is how a landed RANK says it is a place rather than a magnitude without the definition having to say it on the act's behalf.

**One column, one owner, and the act owns the one it lands.** When an act declares any of the vocabulary words, its declaration is the whole declaration for that column and this map is not read for it. When the act says nothing — every act written before an act could speak — this map applies exactly as it always did. A def entry for a column a speaking act lands is not merged and not silently overridden: it is refused by name where the act lands, and the repair is to delete one of the two. The sentence is in the analysis README beside the rule.

What a MINTED table's columns can declare is still nothing but a type (law 5a below, and `mintedTables`): an aggregate computes the names and types of the table it will mint, and carries no role, no scale, no label and no unit. That is unchanged here — the vocabulary now exists in a place a minted column could one day borrow it from, and no second path was built to do so.

### The absence vocabulary — and which of its words carry a number

One key of that vocabulary is not about the arithmetic at all. `carries` names which of the declared states hold a number ANYWAY, and EIA's hourly grid is the case it exists for: an `estimated` figure is EIA's own number for an hour nobody filed, and a `replaced` one is the number EIA published beside the number the authority filed. Both are figures. It is read by ONE thing — the contradiction check ([`../data/README.md`](../data/README.md)), which refuses a table whose silent row holds a number — so a state named there is not silent and its number is not a table saying two things at once. Default NONE: a def written before the key existed is judged byte for byte as it was. The walker is untouched and still reads exactly `present` unless the same entry says `arithmetic: 'carried'`, because "the source put a number here" and "the arithmetic may add it" are two different questions, and only the source can answer the first.

```ts
data: {
  hourly: {
    rows,
    absence: { field: 'demand_state', states: ['present', 'estimated', 'replaced', 'unavailable', 'unknown'], carries: ['estimated', 'replaced'] },
    columns: { demand: { role: 'measure' } },
  },
}
// { demand_state: 'replaced', demand: 24000 } is kept — the declaration says a replaced row carries its figure
// { demand_state: 'unavailable', demand: 24000 } is refused, in the data door's own sentence:
//   'data["hourly"].rows[0]: demand_state says "unavailable" — no value — and demand holds 24000; a table cannot
//    say both, so carry null in demand where the row reports nothing'
```

The door refuses a `carries` that names a word the vocabulary never declared (a typo would silence-proof a column), `present` (not a silence to begin with), or `unknown`:

```
data["hourly"].absence.carries may not name "unknown" — a source that could not tell which silence it saw did not carry the value either
```

### The two anchors are the definition's — `present` and `unknown` name its OWN words

> **The vocabulary is the definition's, both anchors included; the library's words are the default, never the requirement.**

Everything above reads two anchor words — the one that means *reported* and the one that means *could not tell* — and until this packet those two were the library's: a source whose own word is `final`, `measured`, `reported` or `presente` had to be rewritten in ETL to say `present`, which is the library putting its word in the data's mouth. Now a declaration names them (`present`, `unknown`), and every law that reads an anchor reads the definition's word: `states` must include them, `carries` may name neither, `arithmetic: 'present-only'` reads exactly the definition's `present`, and the contradiction check judges a row against it. The library's words (`ABSENCE_PRESENT` = `present`, `ABSENCE_UNKNOWN` = `unknown`) are what a definition means when it names neither — and such a definition is byte-identical to one written before the keys existed, every sentence included.

```ts
data: {
  hourly: {
    rows,
    absence: { field: 'demand_state', present: 'final', unknown: 'unclear', states: ['final', 'estimated', 'unclear'], carries: ['estimated'] },
    columns: { demand: { role: 'measure' } },
  },
}
// { demand_state: 'final',     demand: 24000 } reads 24000 — the source's own word for "reported"
// { demand_state: 'estimated', demand: 24000 } is a figure (carries), absent from the sum unless arithmetic: 'carried'
// { demand_state: 'unclear',   demand: 24000 } is refused: 'data["hourly"].rows[2]: demand_state says "unclear" — no value — and demand holds 24000; …'
// { demand_state: 'present',   demand: 24000 } is refused too — in THIS vocabulary `present` is a word nobody declared
```

The sentences quote the definition's words. Each anchor, if declared, is a non-empty string; the two may not be one word:

```
data["hourly"].absence.states must include "final" — the word a row uses to say the source reported a value; without it every cell of this table reads as absent
data["hourly"].absence.states must include "unclear" — a source that cannot tell which silence it saw needs a word for that
data["hourly"].absence.carries may not name "final" — that is the word for a row that reported its value, not for a silence that carries one
data["hourly"].absence.carries may not name "unclear" — a source that could not tell which silence it saw did not carry the value either
data["hourly"].absence.present, if declared, must be a non-empty string — this definition's own word for a row that reported a value ("present" when unstated)
data["hourly"].absence.present and data["hourly"].absence.unknown may not be the same word ("final") — a row that reported a value and a silence the source could not tell apart cannot share one
```

The port carries the words (`ColumnSilence.present` / `.unknown`, [`../data/README.md`](../data/README.md)); the adapter defaults them; every reader reads the port and none compares to the constants. The Sources tab and the feature card list `states` as declared and name no anchor of their own.

### Silence belongs to a COLUMN — `governs`, and one column one owner

> **`absence` is one entry, or a LIST of them. An entry with no `governs` speaks for every OTHER column of the table — what a bare declaration has always meant. In a list every entry names its own, because two entries each claiming "every other column" are two answers to one question.**

The exoplanet demo found this. A `measurements` row carries a radius, a mass and a period, each with its own silence — measured, a published bound, or never taken — and 43 planets have a mass and no radius. Read row-wise that table contradicts itself, and this door correctly refused it; the demo had to fall back to `role: 'absence'` per column plus a `where` on every act, which is honest but carries none of the fact into the declaration, so nothing downstream could enforce it. Now it does:

```ts
data: {
  measurements: {
    rows,
    absence: [
      { field: 'radius_state', states: ['present', 'upper-bound', 'not-measured', 'unknown'], carries: ['upper-bound'], governs: ['pl_rade'] },
      { field: 'mass_state',   states: ['present', 'not-measured', 'unknown'],                                          governs: ['pl_masse'] },
      { field: 'period_state', states: ['present', 'not-measured', 'unknown'],                                          governs: ['pl_orbper'] },
    ],
    columns: { pl_rade: { role: 'measure' }, pl_masse: { role: 'measure' }, pl_orbper: { role: 'measure' } },
  },
}
// { radius_state: 'not-measured', pl_rade: null, mass_state: 'present', pl_masse: 6.4, period_state: 'present', pl_orbper: 88 }
// is ACCEPTED — the radius says nothing about the period, and each cell is judged by the column that governs it
```

Every state column earns role `absence` with the words IT speaks, so none may bind to a magnitude channel and each keeps its own vocabulary in the encoding plane. The list's rules are all the same rule — **one column, one owner** — and each is a sentence:

```
data["measurements"].absence[1].governs must name the value columns this state column speaks for — in a list every entry names its own, because two entries each speaking for "every other column" are two answers to one question
data["measurements"].absence: "pl_rade" is governed by both entry 0 ("radius_state") and entry 1 ("mass_state") — one column, one owner: a column whose silence has two answers has none
data["measurements"].absence[0].governs may not name "radius_state" — that is this entry's own state column, and a state column speaks for itself
data["measurements"].absence[0].governs names "pl_radee", which this table does not declare in columns — a state column can only speak for a column the table declares
data["measurements"].absence, if it is a list, must declare at least one entry — an empty list is a table saying it has an absence vocabulary and then naming none
```

### `arithmetic` — a carried number is not a default

> **The arithmetic reads exactly the definition's `present` word. A definition may opt ONE column in with `arithmetic: 'carried'` (default `'present-only'`), and nothing else moves.**

```ts
// present-only (the default): the published bound is a figure, and it is NOT in the sum
{ field: 'radius_state', states: [...], carries: ['upper-bound'], governs: ['pl_rade'] }
// carried: the same rows, and the bound is in the sum
{ field: 'radius_state', states: [...], carries: ['upper-bound'], governs: ['pl_rade'], arithmetic: 'carried' }
```

WHY it is per entry and never a global switch: a switch would silently move every total this library has ever computed, and nobody would see it move. The house law is **declare what must be explained ⇒ data** — a dashboard that wants published estimates inside its sums says so in the declaration, where a reader can see it, rather than inheriting a default nobody chose. The door refuses a third word:

```
data["hourly"].absence.arithmetic, if present, must be one of present-only|carried — "present-only" reads exactly "present" (the default, and every total this library has computed), "carried" also reads the states named in carries
```

The reading every consumer asks — which column governs which, what each speaks, and what the arithmetic does with it — is one port: `silenceOfDecl` / `TableSilence` ([`../data/README.md`](../data/README.md)).

`aggregate` is `derive`'s twin, and lands a TABLE beside the parent rather than a column on it: one row per group, cut from the rows visible at the cursor when the act was declared, its measures written in the same op grammar — `{ as, expr }`, each `expr` a reducer tree (`sum`, `mean`, `countDistinct`, …). This door judges the record's SHAPE: `groupBy` a list of distinct names, where `[]` is the whole table as one row, said out loud; `measures` a non-empty list under distinct names; `where`, if present, a node. The session judges every tree against the parent's own columns, in the derive taxonomy. Like `derive` it names no absence vocabulary, and like `bringOver` it names no relation: the group column becomes the derived table's key, and the relation back to the parent is MINTED from that by the session, never typed on the record ([`../data/README.md`](../data/README.md)). The rows never ride the record — a replay recomputes them from these bytes. The act, its three outcomes and its refusals are law 13 of [`../derive/README.md`](../derive/README.md).

```
analyses["totals"].groupBy must be an array of distinct, non-empty column names — [] means the whole table (the "aggregate" analysis needs it)
analyses["totals"].measures must be a non-empty array of measures — { as, expr }, each under its own name (the "aggregate" analysis needs it)
```

**And because a record is data, it can ride on the trace.** `registerAnalysisSlot` keeps the record it built beside the module (`RegisteredAnalysis.record`, absent for the other two forms), and a `declareAnalysis` commit carries it in its value slot — so a log holding record-declared analyses is enough to perform those acts again with nothing registered on the replaying session first. A module cannot ride, which is not a policy but a fact about functions. See [`../session/README.md`](../session/README.md), law 6.

**With this, a definition holding only builtin records is fully JSON-serialisable.** Every other key already was, so `JSON.parse(JSON.stringify(def))` round-trips such a def intact (`fdr.gamma`, if you declare one, is the remaining exception — and it is optional).

### Three forms, told apart by shape

| the slot has | it is | validated by |
|---|---|---|
| `run` | an `AnalysisModule` — already built | its own construction |
| `build` | a raw `AnalysisDef` | L3's `validateAnalysisDef`, re-run here |
| `builtin` | a builtin record | `validateBuiltinAnalysis` |
| none of those | refused | L3's refusal, which names every missing piece |

Shape, never a guess — and the def door and the registry route on the **same predicate** (`isBuiltinRecord`), so the shape that validates is the shape that gets constructed. A record is resolved to its factory in `register.ts`, at registration; nothing is constructed until it has been judged.

The **key is judged before the slot is**, and for every form alike: `analyses[""]: an analysis id must be a non-empty string`. The empty string is not a name, whoever wrote the slot — and refusing it at the door is what keeps the key-as-id rule below from ever injecting one.

### A record's name is the key it was declared under

```ts
analyses: { byDisease: { builtin: 'groupBy', by: 'disease', measure: 'cases' } }
// def.id === 'byDisease'  — not 'groupby:disease:cases'
```

The two forms differ in **who wrote them**, and that is what decides identity. A module carries its own id because a developer wrote it and may register it under any key. A record has no identity except the name a person declared it under — and that name is the one they will look for in `why`, in the FDR ledger and in a citation. A factory spelling like `groupby:disease:cases` leaking into provenance would be an implementation detail wearing a person's name badge, so a record with no `id` takes its key, and the hypothesis a declared `correlation` emits wears the declared name too.

An explicit `id` on a record still wins, and hand-written modules are untouched: `registerAnalysisSlot('slot', groupByAnalysis({…}))` still keeps `groupby:disease:cases`, exactly as before.

Every refusal is a sentence naming the analysis and the problem:

```
analyses["bins"].k must be a whole number of at least 1 (the "clustering" analysis needs it)
analyses["a"].pValue is not an option of the "correlation" analysis — it takes x, y, id, branchId
analyses["a"].builtin "kmeans" is not a builtin analysis — one of groupBy | correlation | regression | clustering | formula | layout | bringOver | derive | aggregate | rank | keyedColumn | rollup
analyses["rate"].expression is not a formula: the formula has no rule for "%" at position 7
analyses["map"].algo must name a layout algorithm — "stress" | "layered" | "grid" (the "layout" analysis needs it)
analyses["map"].seed is an option of the layout "stress", and the layout "layered" takes width, height
analyses["ends"].columns must be a non-empty array of distinct, non-empty column names (the "bringOver" analysis needs it)
```

`k: 0` is the one worth pointing at: `quantileBins` throws on it. Refusing it at declaration is the difference between a sentence and a stack trace.

`layout`, `bringOver` and `rollup` are the three that read a SECOND table. `layout` is `algo` and nothing else that it must be given — the table names, the key and endpoint columns, the two columns written and the options of each layout all have defaults (`nodes` / `edges`, `id` / `source` / `target`, `x` / `y`; for `stress` seed 1 and 30 passes; for `layered` and `grid` a box of 128 by 48). When the relations declare which end is the source (law 8), they supply `from` and `to`. `algo` is required, because the act has to say what it did rather than leave a reader to infer it from whichever version of the library happened to run. The permission to read the edges is law 6 below: a declared relation between the two tables, or the act does not happen. What each layout computes, with an example of each, and why a position is data at all, is in [`../analysis/README.md`](../analysis/README.md).

`bringOver` is the one whose OUTPUT the relations decide. The record names the two tables and WHAT to fetch; which columns it produces is read off the declared relations pointing from `table` at `from` — `edges.source → nodes.id` and `edges.target → nodes.id` give `source_x`, `source_y`, `target_x`, `target_y`. There is deliberately no `joins` option: a record that could name its own join could name one nobody declared, and the relation would stop being the permission. Declare none and the act does not happen (`analysis "ends" brings x, y over from "nodes", but no declared relation points from "edges" at "nodes" — declare the relation first`). It is a general door, not a network feature: a sales table brings its customer's `region` over the same way. The counters it keeps, and the rest of its refusals, are in [`../analysis/README.md`](../analysis/README.md).

`rollup` is its mirror: the relation pointing from `from` at `table` is the join, and what lands is an aggregate's measures over the rows tied to each row of `table`, each under its own name. It has no `joins` option either, for the same reason. Where several relations point there, `by` names the column to follow, and it can only pick a declared one. Where one does, `by` may be left out, and the record on the commit carries it all the same. An example, the counters and every refusal are in [`../analysis/README.md`](../analysis/README.md#roll-another-tables-rows-up-onto-each-row).

## The parse door

`validateDashboardDef(value)` does the judging and returns the sentences — but it hands back a `string[]` and leaves the caller holding an `unknown`. A caller that parsed JSON then asserted the type by hand, which is the exact moment the firewall stops meaning anything.

```ts
const parsed = parseDashboardDef(JSON.parse(text));
if (!parsed.ok) return refuse(parsed.problems);   // sentences
buildDashboard(parsed.def);                       // a DashboardDef, narrowed
```

It **calls** the validator; it never restates it, so the two cannot disagree. `buildDashboard(JSON.parse(text))` is still the direct path — this is for a caller that wants to hold a typed definition before building one.

## Parse, build, open — or say why not (`openSession`)

A host that wants a SESSION from a definition — a Node test, a worker, a
server, an agent harness — asks one door, with no screen code:

```ts
const opened = openSession(textOrData, { build: options, session: { as: 'user' } });
if (!opened.ok) return refuse(opened.refusals);   // sentences, never a throw
opened.session.dispatch(...);                     // opened.dashboard, opened.def beside it
```

- **Data or text.** A string is read as JSON first; text that is not JSON is one
  sentence naming the definition as a whole (`the definition is not JSON text: …`).
  JSON that is not an object goes on to the parse, which says so itself.
- **The parse's sentences, then the build's.** What the parse refuses is
  `parseDashboardDef`'s `problems`, word for word; what only the real columns can
  prove is what `buildDashboard` threw, as sentences (`buildRefusals`: a
  `DashboardDefError`'s own list, anything else in its own words). Each names
  the path it is about. The door adds no sentence of its own beyond the JSON one
  and the one below.
- **It never throws.** A definition whose reading throws (a getter, a Proxy
  whose traps throw) is refused in one sentence, `the definition could not be
  read: reading it threw "…"`, quoting what was thrown, escaped and cut; a
  thrown value with no readable message is said as such. The host's own options
  are passed to `buildDashboard` and `createSession` as given, and what either
  throws is said through `buildRefusals`.
- **No screen.** Nothing it imports, at any depth, names React, a component file,
  `window` or `document` (`openSession.test.ts` reads the import graph with the
  TypeScript parser and runs the door with both globals undefined).

A screen adds its own parts on top of this door rather than copying its steps:
the studio's `openDesk` (`studio/src/make/open.ts`) opens through it and adds
only the view store and the cells' plan.

## The engine a table runs on — and the one this version does not run

`data[t].engine` routes a table to a D24 engine: `memory` (in-JS predicates, always on), `wasm` (a real SQL engine — DuckDB-WASM behind the `SqlConnection` port, with this table's bytes landed in it), `server` (a typed stub — the port's shape with nothing behind it), or `auto`. **`auto` follows `chooseEngine`**, whose row threshold is MEASURED (`bench/step0-wasm`: 300,000 rows is the largest size at which the memory engine answered every read inside an interaction budget; at 1,000,000 its sorted window is 97.5 ms and its first sorted ask 517 ms against DuckDB's 14.8 ms). It used to resolve to memory whatever the stats said, because those thresholds were an unmeasured placeholder and a round number must not spawn a database for a table this process can answer in JS. It still NAMES what it picked and the count it picked on — `engine "auto" resolved to wasm (300,001 rows, against the measured row threshold in chooseEngine — declare an engine to choose otherwise)` — because a table that opens a database should never do it silently, and `availableEngines` still bounds the answer — and when that bound is what decided it, the note says THAT too (`; the measured threshold said wasm, which this build was not told is available — pass availableEngines: ["memory","wasm"] to allow it`), because `availableEngines` defaults to `['memory']` and the sentence would otherwise read as if the measurement had chosen memory. Declaring the engine is how a table overrides it.

### The wasm engine runs — and WHICH DOOR you called decides when its bytes land

The engine needs two things a def cannot carry: a connection, and the bytes in it. The connection comes from `openSqlConnection` (default: `duckdbConnection()`, imported dynamically — see [`../../PACKAGING.md`](../../PACKAGING.md)); the bytes are the table's own `rows` or `csv`, landed by [`./wasmBackend.ts`](./wasmBackend.ts). What differs between the doors is WHEN:

```ts
const def = { data: { cases: { rows, engine: 'wasm' } }, actors: { … } };

// the door that CAN await, does: the bytes are in the backend before the dashboard is returned
const live = await buildDashboardAsync(def);
live.engines;   // { cases: 'wasm' }
live.notes;     // [] — the engine ran, and its table is in it

// the sync door cannot await a load, so it says which read will pay for it
buildDashboard(def).notes;
// [ 'data["cases"]: the "wasm" engine holds this table lazily — a sync build cannot await a load,
//    so the SQL connection opens and its bytes land on the first read; build with
//    buildDashboardAsync to have them landed before the dashboard is returned' ]
```

All WASM tables in a dashboard share one connection. If DuckDB-WASM cannot start, the dashboard checks their combined input size before it creates any memory provider. Read `dashboard.engines` and `dashboard.notes` after the async build or after the first backend read on a synchronous dashboard. A startup error produces one note describing the fallback or refusal. See the [browser policy and bundle requirements](../data/README.md#browser-content-security-policy).

#### WASM limits

Pass `wasmLimits` in the options to either builder. The host can set each field independently.

```ts
import { buildDashboardAsync, type WasmLimits } from 'vizfootprint/def';

const wasmLimits: WasmLimits = {
  maxFallbackBytes: 8 * 1024 * 1024,
  startupTimeoutMs: 10_000,
  operationTimeoutMs: 5_000,
  maxConcurrentOperations: 4,
};
const dashboard = await buildDashboardAsync(def, { wasmLimits });
try {
  const session = dashboard.createSession();
  await session.overview();
} finally {
  await dashboard.close();
}
```

| Option | Default | Effect |
| --- | --- | --- |
| `maxFallbackBytes` | 64 MiB | Counts UTF-8 bytes of CSV text and JSON row arrays across all tables sharing the failed startup. Zero disables fallback. |
| `startupTimeoutMs` | 20,000 | Bounds the time to open the owned database, including the optional import, worker setup and connection. |
| `operationTimeoutMs` | No deadline | Applies separately to each load and SQL statement. |
| `maxConcurrentOperations` | No cap | Refuses excess simultaneous operations before dispatch. The next request can use a freed slot. |

The fallback budget measures input size. Rows are detached before use. Big integers count as quoted decimal text and keep their original type. Undefined values count as null so their property names still count. Non-JSON containers such as maps and named properties on arrays are refused. JavaScript heap use, parsed rows, query results and later refreshes have separate costs. If one input cannot be measured or the total exceeds the limit, every affected table refuses reads. Other tables remain available. If DuckDB cannot start, including when the owned startup deadline expires, pending and later reads use the same admitted snapshots. The engine and notes report the switch. Explicit close, ordinary host errors, load failures and query timeouts never trigger a switch.

The SQL connection owns its lifetime and refuses excess operations immediately. A query can hold state in that connection, so the chart queue cannot replace it with a newer job or retry it on another worker. When all slots are occupied, the provider reports `reason: 'backend-busy'`. Both `viewQuery()` and `findInView()` surface `reason: 'engine'` and `engineReason: 'backend-busy'`. Request a fresh read after another operation finishes. A missing connection or driver error still reports `no-backend-connection`. Keep `detail` for display only.

An expired dashboard deadline retires the entire owned connection and rejects its pending work. Open a fresh dashboard to retry. In browsers the worker can be terminated. Blocking Node calls can only reject a late result once control returns to JavaScript. A host providing `openSqlConnection` manages its own deadlines, concurrency and shutdown. The fallback budget still applies if that host supplies the library's DuckDB opener.

A landing that FAILS is a build note *and* a `no-backend-connection` refusal on the first read of that table, never a throw past the door: a def with two wasm tables must not lose the one that landed because the other did not.

### Whoever opened it closes it

A wasm build holds something no other dashboard does: a database, with a worker or a WASM instance behind it. `Dashboard.close()` releases the one THIS BUILD opened, and nothing else — a connection a host handed over through `openSqlConnection` stays the host's, because the host may be reading it through five other things this build has never heard of. Close it when the last session that reads it is done; a read after it is refused by the engine's own words, never answered from a cache.

```ts
const mine = await buildDashboardAsync(def);            // the default opener: this build owns the database
await mine.close();                                     // …so this closes it — twice is a no-op, and it never throws

const theirs = await buildDashboardAsync(def, { openSqlConnection: () => myPool.connect() });
await theirs.close();                                   // opens nothing, closes nothing: not ours to release
```

Closing a lazy dashboard before its first WASM read prevents the library from opening a database later. Closing during startup cancels that attempt and releases any connection that arrives late. If an async build fails after opening its database, the builder closes it before reporting the original error. Normal `refresh()` loads new rows in the same database.

### A source table and the wasm engine

**A source table may declare `engine: 'wasm'`, and `buildDashboardAsync` is the door that honours it.** The old rule ("a source table is materialised in memory") was written when no other engine could answer; now the async door already holds the carrier's decoded rows, so it lands them in the SQL backend instead of an array. What it may NOT declare is an engine that cannot RECEIVE bytes — `server` (nothing behind it) or `auto` (a real fetch whose engine is not known until the bytes have been counted) — because that would fetch bytes nothing loads:

```ts
const def = { data: { cases: { source: { format: 'csv', via: 'http', at: url }, engine: 'wasm' } }, actors: { … } };

const dash = await buildDashboardAsync(def, { sources: [httpSource()] });
dash.engines;          // { cases: 'wasm' } — the rows the carrier decoded, landed in the backend
dash.sources['cases']; // …and the provenance it vouched for, kept as for any source table

buildDashboard(def);
// DashboardDefError: data["cases"] declares a source via http — build it with buildDashboardAsync
validateDashboardDef({ ...def, data: { cases: { source, engine: 'server' } } });
// [ 'data["cases"] sets engine "server" with a source; a source's rows are loaded into the engine
//    that reads them, so a source table declares "memory" (materialised in this process) or "wasm"
//    (landed in the SQL backend by buildDashboardAsync) — or no engine at all' ]
```

Two consequences, both said out loud rather than papered over. The SYNC door refuses an inline source beside `engine: 'wasm'` in a sentence (landing bytes is an await, whichever via carried them). And `refresh()` walks ONE path for every engine — open the source, take the snapshot, hand the rows to the engine that holds the table and let IT compute the delta (`DataProvider.replaceRows`; [`../data/README.md`](../data/README.md), "A refresh is computed where the rows live"). A memory table diffs its arrays in this process; a wasm table is re-landed IN its SQL backend and the delta is asked of SQL, so no row comes out of DuckDB to be diffed in JavaScript. The provider stays the same object, `dashboard.engines` stays true, and a session opened before the refresh reads the new rows on its next query.

```ts
const dash = await buildDashboardAsync({ ...def, data: { cases: { source, engine: 'wasm', key: 'week' } } }, { sources: [http] });
(await dash.refresh(['cases'])).tables['cases'];
// { changed: true, from: 'v1', to: 'v2', retrievedAt, rows: 3,
//   delta: { keyed: true, key: 'week', added: 1, updated: 1, removed: 1, sample: { added: ['4'], updated: ['2'], removed: ['3'] }, unkeyed: 0 },
//   derivedLost: ['by_disease'] }   // a table an aggregate cut from the v1 rows — the SESSION's bookkeeping, kept at the door
```

What stays at the door is the session's own bookkeeping, not the engine's: the derived-column registry is cleared and reported as `materialisedLost` by the names a person knows (on the wasm engine nothing was ever materialised — `canMaterialize: false` — so that list names only columns the new bytes themselves dropped), and the derived TABLES cut from the old version are dropped and reported as `derivedLost`. A refusal keeps its word `not-reloadable`, now for two facts the message tells apart: the table's engine has no `replaceRows` at all (a stub — *runs on the E engine, which cannot re-land rows — close() this dashboard and build again*, the remedy naming both acts because a second build over an unclosed one leaves the first database open), or its backend refused the act, quoted in the engine's own words with the old rows left exactly where they were. Never, on refresh, is a wasm table rebuilt as a memory one — that would silently change which engine answers.

**A declared engine is honoured, and never silent.** A table routed to the engine this version does NOT run still builds, every read of it is refused, and the BUILD says at the door exactly what the read will say — the same sentence, minted once by its owner ([`../data/stubEngines.ts`](../data/stubEngines.ts)) and quoted by both doors:

```ts
buildDashboard({ data: { cases: { rows, engine: 'server' } }, actors: { … } }).notes;
// [ 'data["cases"]: the "server" engine answers no query in this version — it is a typed stub:
//    it names its declared tables and answers nothing else. Declare engine "memory" to run
//    "cases" in this process, or bring the engine yourself: pass
//    { providers: { "cases": yourProvider } } to the builder you already call' ]
```

**Why a note and not a `parseDashboardDef` refusal.** Three reasons, and they are all the same reason: the def is not what is wrong.

1. `server` is a legal declaration of a real seam. What is missing is an engine in this VERSION — a fact about the build, not about the grammar, and the grammar door is where a def's own shape is judged.
2. **The same def RUNS when a host brings that engine.** `buildDashboard(def, { providers: { cases: yourProvider } })` answers the table from the host's own `DataProvider`; the validator never sees the options, so a refusal there would refuse a def that works. (That table then owes the *host* note — the def's routing was not built — and never the stub's.)
3. A stub engine is the one reachable way to exercise what a session does when an engine cannot serve: the typed `needs-backend-data` gap, with the act still standing ([`../session/README.md`](../session/README.md), law 1, rule 3). Refuse the declaration at the grammar door and that behaviour loses its only test path.

What refuses out loud instead, in the same words: `dashboard.notes` at build, `lint()` and `lintProse()` **throw** them (nothing to judge is not "nothing wrong"), and `lintData()` reports them per key and per relation. `lintFrames()` is the fourth and the only SYNCHRONOUS one — it reads the DEFINITION (how many layers a view stacks), never a column, and answers in ADVICE rather than refusals: `{ viewId, sentence }` rows off `frameLint`, because "five layers on one frame" is a judgement about what a reader can tell apart, not an error. It is a row of its own kind on purpose: an `EncodingProblem` names a channel, a field and a severity of refused/coerced, and a frame note has none of the three. `availableEngines` bounds one thing only — what `auto` may resolve to — and says so; it has never gated an explicit engine. Naming **no** engine (`[]`) is refused at the door in a sentence, because `[]` is not "unset": it reaches `chooseEngine` with nothing to pick and would abort the whole build with a `RangeError` for a guess that only appears in a note.

A ref's claim in the def's prose is judged against the declared tables: one that names a table the def does not declare, or none on a def that declares more than one, is refused at build in words, and so is a claim on a bookmark ref (a claim is made about a commit), and listed by `lintProse()` ([`../prose/README.md`](../prose/README.md), "Claims").

**A host provider is judged on the whole port.** `judgeProviders` reads back the two DATA members as well as the four methods: `engine` (what `dashboard.engines` reports) and `capabilities` (what the session reads before every sorted window — a provider that declares none leaves it dereferencing nothing at first query):

```ts
buildDashboard(def, { providers: { data: { engine: 'memory', tables, columns, evaluate, materializeColumn } } });
// DashboardDefError: providers["data"] declares no capabilities — a DataProvider says what it can do
//                    (canEvaluateSQL, canMaterialize, canSort), and the session reads it before every sorted window
```

And what a host provider ANSWERS is public too: a rejection may carry no `detail` (it is optional), so every lint door falls back to the typed `reason` rather than printing `undefined` where a sentence belongs.

### A landing is judged against the declaration — a document is never a table by accident

**A def that names columns for a table has said what that table is. Bytes that arrive carrying NONE of them are not a missing column — they are not this table**, and the door that landed them says so instead of building a dashboard over them (`./declaredTable.ts` · `notTheDeclaredTable`). The measured defect: a `csv` source pointed at a protein structure file built a 2,090-row table whose one column was named after the file's `HEADER` line, and nothing anywhere refused it. The carrier's half of the law — what the server SAID about the bytes — is in [`../source/README.md`](../source/README.md); this is the half the declaration can answer, and it is the only real evidence there is, because a decoder cannot tell a one-column CSV from a text file.

It follows the landing law this file already keeps ([`./wasmBackend.ts`](./wasmBackend.ts), law 3): **a failure is a sentence and a refused read, never a throw that loses the tables that did land.**

```ts
const def = { data: { cells: { source: { format: 'csv', via: 'http', at: url }, columns: { state: …, cases: …, /* nine of them */ } } }, actors: { … } };
const dash = await buildDashboardAsync(def, { sources: [httpSource()] });

dash.notes;
// [ 'data["cells"]: the csv source landed 2,090 rows and none of the columns this table declares —
//    declared "state", "disease", …, arrived "HEADER    COMPLEX (ENZYME/INHIBITOR)              14-NOV-97   1AY7              ".
//    A document is never a table by accident, so nothing vouches for these bytes: every read of "cells" is
//    refused in these words. Point the source at this table's own data, or declare the columns these bytes carry.' ]
dash.sources['cells'];                      // undefined — nothing vouches for bytes that are not the declared table
dash.engines['cells'];                      // 'memory' — the def's own routing is still reported
await session.viewQuery({ table: 'cells' }); // { ok: false, reason: 'engine', engineReason: 'unknown-table', rejected: <that sentence> }
(await dash.refresh(['cells'])).tables['cells'];
// { refused: true, reason: 'not-the-declared-table', message: 'data["cells"]: <that sentence>' }
```

The refusal is judged BEFORE the rows reach an engine, so no backend is opened for them and a refresh that meets a route which started answering another table leaves yesterday's rows exactly where they are. The read refuses through `unlandedProvider` — a provider this folder owns, because no engine could produce this verdict.

**Four things it deliberately does not judge**, each the same reason — refuse a contradiction, never ignorance:

| what arrives | the verdict | why |
|---|---|---|
| SOME of the declared columns | accepted, byte-identical | today's law: the read door narrows a clause over a column the table lacks (`../session/clausesReaching.ts` · `narrowedByDef`) and `learnLanded` records what actually arrived |
| a def that declares NO columns | accepted, byte-identical | nothing was said, so nothing is contradicted; the landed registry learns whatever came (`../data/landedColumns.ts`) |
| no columns at all (no rows) | accepted | a header-only CSV IS this table with nothing in it; "no columns" is this library not seeing them |
| an INLINE source | never judged | the payload is the def's own text, judged with the rest of the def — and `buildDashboard` refuses every non-inline source, so a rule that fired on inline bytes would make the two doors answer one def differently |

The arrived names are the engine's own rule for them and never a second copy (`../data/memoryProvider.ts` · `columnNamesOf`): a refusal that quoted names the engine disagrees with would be a refusal about a table nobody has.

## What fits, before a build

`whatFits` (the encoding plane's door, re-exported here beside `fitsFor`) answers "which column may sit on which channel" without building anything. `whatFits.def.test.ts` pins it against this door's own lint, column by column and channel by channel. See [`../encoding/README.md`](../encoding/README.md).

## Relations — the edges between tables

A def declares its tables as `data: Record<string, DataSourceDef>`, and each table may name its row identity (`key`). `relations` is the one place two tables are joined: an edge from a column of one table to the **key** of another. Relations are data on the MAP — the overview echoes them (`overview().relations`, the `relations` part of `whats_here`), and three things in the session act on them: an analysis may read across a declared edge and no other way (law 6), the `neighbourhood` selection kind walks a pair of them (law 7) rather than inferring a join from the rows, and a clause reaching a view whose table lacks its column TRAVELS the edge — a semi-join for a point, interval, match or cell clause; a walk by its recorded ids — the map writes the relation on the link edge (`../links/README.md`, `LinkEdge.via`) and the session folds it (`../session/README.md`, "A clause travels a relation").

```ts
data: {
  nodes: { source: …, key: 'disease', columns: { disease: { role: 'identifier' }, cases_total: { role: 'measure' } } },
  edges: { source: …, columns: { source: { role: 'dimension' }, target: { role: 'dimension' }, weight: { role: 'measure' } } },
},
relations: [
  { from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'disease' } },
  { from: { table: 'edges', column: 'target' }, to: { table: 'nodes', column: 'disease' }, label: 'the other end' },
],
```

Eight laws. The door does not judge them in this order: per end it first asks that the table is declared (law 3) and only then judges the column on it (law 2) or the key it points at (law 1); self-join and repeat (law 3) and `kind` / `label` (law 4) come last, and the direction of an edge (law 8) is judged once every relation stands on its own; law 5 is a runtime fact, not a door law.

1. **A relation points at an identity.** `to.column` must be the declared `data[to.table].key`. A table with no key has no identity to point at, and the sentence says what to declare first:
   ```
   relations[0].to "cells.disease" — declare data["cells"].key first; a relation points at an identity
   relations[0].to.column "cases_total" is not the key of "nodes" — the key is "disease"; a relation points at an identity
   ```
2. **The source column is judged where it can be.** When `data[from.table].columns` is declared, `from.column` must be one of them — the same conditional as `key`. A table that declares no columns is judged post-build by `dashboard.lintData()`, against the columns the engine lists, exactly as a key is:
   ```
   relations[0].from.column "ghost" is not a declared column of "edges"          ← the door
   relations[1].from.column "ghost" names no column of "cells" — the columns are disease, jurisdiction, cases   ← lintData
   ```
3. **Both tables are declared; no self-join in this version; an edge is declared once.** The edge is spelled `from.table.column → to.table.column` (`relationEdgeId`):
   ```
   relations[0].from.table "ghost" is not a declared data table — the tables are cells, nodes, edges
   relations[0] joins "nodes" to itself — not in this version
   relations[1] repeats the edge edges.source → nodes.disease
   ```
4. **`kind` is declared, never inferred, and defaults to `many-to-one`**; `label` is prose, inert. The runtime writes the default out (the materialized-links precedent) and types the result as `RelationEdge` (`kind` required), so a reader never re-derives it:
   ```ts
   (await session.overview()).relations[0].kind;   // 'many-to-one' — the def left it out
   ```
   ```
   relations[0].kind must be one of many-to-one|one-to-one
   relations[0].label must be a string
   ```
5. **Relations are data on the map.** `DashboardRuntime.relations` is frozen at build (`[]` when none); the overview and `whats_here` echo that object; the revision moves when an edge is added, because an edge is part of the declaration.
6. **A relation is a PERMISSION to read across.** An analysis may name tables it reads BESIDE the one it runs over (`AnalysisDef.reads`) — a layout on `nodes` needs `edges` — and `declareAnalysis` grants it only where a declared relation joins the two, in either direction. There is no other way to reach a second table, and the refusal is a sentence, filed as an ordinary `guard-failed` gap with nothing landed:
   ```ts
   defineAnalysis({ id: 'layout', kind: 'transform', produces: 'columns', inputs: [], reads: ['edges'], /* … */ });
   await session.declareAnalysis('layout', { table: 'nodes' });   // permitted by `edges.source → nodes.disease`
   ```
   ```
   analysis "layout" reads table "edges", which no declared relation joins to "nodes" — declare the relation first
   analysis "layout" reads table "ghost", which is not a declared data table — the tables are cells, nodes, edges
   analysis "layout" reads table "nodes", which is the table it already runs over — `reads` names the tables BESIDE it
   analysis "layout" runs over table "ndoes", which is not a declared data table — the tables are cells, nodes, edges
   ```
   The last two are the pair's own halves. A read of the analysis's OWN table gets its own sentence, because no relation may ever join a table to itself (law 3) and "declare the relation first" would be advice this door refuses; and the table the analysis RUNS OVER is judged first and alone, because a pair whose left side is not a table has no relation to declare, and blaming the read would quote a table that is perfectly good.
   The judge is `judgeAnalysisReads` (`./relations.ts`) — the pair is not known until the act names its table, which is why this law is enforced at the session door and not at this one. What the analysis then SEES is the session's to say: the related rows are read at the cursor, under that table's own clauses (`../session/README.md`).

7. **Two relations at ONE identity are an EDGE — and that is what a neighbourhood is walked over.** `neighbourhoodEndpoints(relations, table, column)` answers the pair of endpoint columns for the end a gesture named, in DECLARATION order, so a walk from either end lands the same bytes. An edges table pointing twice at one key is two relations, which is legal (neither joins a table to itself); anything else is refused in a sentence that quotes what is known:
   ```ts
   neighbourhoodEndpoints(relations, 'edges', 'target');   // { fields: ['source', 'target'] } — the order they were declared in
   ```
   ```
   table "cells" declares no relation, so "disease" is not an endpoint — a neighbourhood is walked over an edge, and an edge is two columns naming one identity
   "edges.weight" is not an endpoint — the endpoints of "edges" are source, target
   "edges" names "nodes.disease" through one column (source) — a neighbourhood walks an edge with exactly two ends
   "edges" names "nodes.disease" through 3 columns (source, target, via) — a neighbourhood walks an edge with exactly two ends
   ```
   The reader is directional the way law 6's `joinsTables` is not: a permission to READ across an edge runs both ways, but the two ENDS of one edge are columns of the same table, and only relations pointing at the same `(table, key)` are the same edge. What the walk then does with the pair — read the rows at the cursor, land ONE commit carrying the question and its answer — is the session's to say (`../session/README.md`, "One gesture on a node").

8. **An edge may declare which way it points: both of its ends, or neither.** `end: 'source'` goes on the relation of the column the edge starts from, `end: 'target'` on the other. Declared nowhere, the edge has no direction, and every definition written before `end` existed keeps its bytes. The overview and `whats_here` show `end` beside the label.
   ```ts
   relations: [
     { from: { table: 'steps', column: 'uses' },  to: { table: 'items', column: 'item' }, end: 'source' },
     { from: { table: 'steps', column: 'makes' }, to: { table: 'items', column: 'item' }, end: 'target' },
   ],
   neighbourhoodEndpoints(relations, 'steps', 'makes');   // { fields: ['uses', 'makes'], directed: ['uses', 'makes'] }
   ```
   `fields` keeps the order of declaration, so no recorded pair moves. `directed` always names the source column first. An edge is the relations of one table that point at one key (law 7), so a table that holds two edges, at two node tables, is judged one edge at a time. The same two columns may be the ends at more than one node table. They then declare the same ends at each, or none, because a gesture names a column and no column could say which of the two edges it means. Every other shape is refused, and the sentence names the fix:
   ```
   relations[0].end must be one of source|target
   relations[1] declares no end, and relations[0] declares end "source" for the same edge; declare end: "target" on relations[1], or remove the end on relations[0]
   relations[0] and relations[1] both declare end "source", and an edge has one source and one target; declare end: "target" on one of them
   relations[0].end "source": no other relation points from "steps" at "items.item", and an edge has two ends; declare the column at its other end with end: "target", or remove this end
   relations[1].end "source": "steps" points at "items.item" through 3 columns (also, uses, makes), and an edge has two ends; keep the two relations that are its ends, or remove every end
   relations[2] declares end "source", and relations[1] declares end "target" for the same column "steps.makes"; the same two columns point one way at every table they name, so swap the ends of relations[2] and relations[3]
   relations[2] declares no end, and relations[1] declares end "target" for the same column "steps.makes"; the same two columns point one way at every table they name, so declare end: "target" on relations[2] and end: "source" on relations[3], or remove the ends on relations[0], relations[1]
   ```
   One column at both ends is one relation declared twice, which law 3 refuses. What reads the direction is the two directed walks (`../session/README.md`, "Upstream and downstream") and a layout, which takes its `from` and `to` from the two ends and refuses an analysis that names them the other way round (`../analysis/README.md`, "The layout"). The network chart draws its arrows by it (`../../ui/src/charts/VizNetwork/README.md`). `declaredEnds(relations, 'steps', 'items')` answers the two columns to whoever knows both tables: `{ source: 'uses', target: 'makes' }`, with `labels` where a relation has one. Reading across a relation (law 6) and a clause that travels one still run both ways. A version before this one refuses the key `end` by name.

The shape sentences, for completeness: `relations, if present, must be an array of { from, to }` · `relations[i] must be an object { from, to, kind?, label? }` · `relations[i]: unknown key "x"` · `relations[i].from must be { table, column } with non-empty strings` · `relations[i].from: unknown key "x"` (an end is exactly those two keys, and an extra one is named, the way a relation's is). A table refused on its own line (`data["bad"] must be an object …`) is not refused again through a relation at either end; the empty table map is refused on its own line and no relation is judged against it.

## Levels: what a row is inside of

**Experimental.** A table with a `key` may say which columns tell what a row is inside of, outermost first. An assistant reads it in `whats_here.tables`, beside the key, and opens a box with an ordinary select. The network chart draws the boxes and opens them with a press (`../../ui/src/charts/VizNetwork/README.md`, "Going inside a box").

```ts
data: { places: { rows: PLACES, key: 'place', levels: ['area', 'dept'], boxRows: true } }
```

| place | area | dept | with `boxRows: true` |
|---|---|---|---|
| back | back | | the box `back` |
| bakery | back | bakery | the box `bakery`, inside `back` |
| oven | back | bakery | a row inside the box `bakery` |

- **A box is made from the values.** No row has to stand for it. `boxRows: true` is for a table that does have a row for each box: a row whose key is its last level value describes that box. The other charts over the table count those rows too.
- **Blanks at the end are fine**, so boxes may be nested unevenly. A row with a blank before a value has no place, and is left out of every map and counted.
- **Give each box its own value.** One value in two places on one level makes two boxes with one name, and one pick can open neither. A text that names a date, such as `2026-05-01`, does not open either when its level also holds that date as a `Date`.
- **To go inside is to select.** `dept = bakery` opens the Bakery, and linked charts narrow to it as for any selection. Nothing else is recorded. How the map is read from it: [`../network/README.md`](../network/README.md#boxes-inside-boxes-one-map-at-a-time).

Judged when the dashboard is built, beside the key:

```
data["places"].levels must be a list of at least one column name, outermost first, such as ["area", "dept"]; without levels, leave it out
data["places"].levels needs data["places"].key: levels say what each row is inside of, so name the column that identifies a row
data["places"].levels names "area" more than once; name each column once, outermost first
data["places"].levels names the key "place", and a row is not inside itself; take it out of levels, and set boxRows to true if the table has a row for each box
data["places"].levels names only the key "place", and a row is not inside itself; name the columns that say what a row is inside of, or leave out both levels and boxRows
data["places"].levels "team" is not a declared column; declare it under columns, or take it out of levels
data["places"].boxRows must be true or false
data["places"].boxRows needs data["places"].levels: a row can only stand for a box when the columns that make the boxes are named; name them, or leave boxRows out
```

A table that declares no `columns` is judged by `dashboard.lintData()`, as its key is. A definition without `levels` keeps its revision and its records. Version 11.2.0 takes a definition with `levels`, does not read them, and selects the same rows.

## A table filled by an act — two doors for a computed table

A `data` entry with no `rows`, no `csv` and no `source` used to be refused — right for a table that will never have rows, wrong for a table whose rows come from a computation. `filledBy` is the fourth way rows arrive, and the only one with no carrier:

```ts
data: {
  nodes: { rows: NODES, key: 'id', columns: { id: { role: 'identifier' }, size: { role: 'measure' }, group: { role: 'dimension' } } },
  edges: { filledBy: 'buildEdges', columns: { source: { role: 'dimension' }, target: { role: 'dimension' }, weight: { role: 'measure' } } },
},
analyses: { buildEdges: /* any declared analysis whose channel is `table` */ },
relations: [
  { from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' }, label: 'one end of the tie' },
  { from: { table: 'edges', column: 'target' }, to: { table: 'nodes', column: 'id' }, label: 'the other end' },
],
```

> **A table may be declared with no carrier and filled by an act. Its columns, its key, its absence vocabulary, its grain and its relations are declared exactly like any other table's; the only thing it gets from the computation is rows. Until the act lands them it is unlanded, and a read of it is refused in the words the library already has. Nothing about it is inferred from the rows that arrive.**

**Its `columns` are REQUIRED**, and they are the only thing this door asks for that a carrier table may leave out. Three questions are deferred from this door to a post-build one exactly WHEN a table declares no columns — its `key`, a relation's `from.column` (law 2 above) and a binding on it (`dashboard.lint()`) — and all three are then judged against the columns the ENGINE lists. A table with no carrier has no rows to ask, so that door can never answer: requiring the declaration is what makes this one their single owner, and what makes the arrived-columns guard below real evidence.

That def is the whole edge-table capability: `edges` is related to `nodes` **twice**, once per endpoint, which is law 7's pair — so a clause on the nodes view travels into the computed table as a semi-join, a `neighbourhood` walked over the computed edges travels back to the nodes by identity, `viewQuery` reads it, and a click on one of its rows means something. None of that is new code; all of it follows from the table being DECLARED.

**The two relations are not used the same way, and this is the one thing to know before you declare them.** A clause travels **the first declared relation whose far column the table has** (`../session/README.md` · the semi-join) — *one* of them, not both. So selecting a node narrows `edges` to the rows where that node sits at **that one end**, and a row where it sits at the other end is filtered OUT rather than kept: pick `cold`, and `{ source: 'warm', target: 'cold' }` does not survive. Swap the two relations in the declaration and the same click answers differently. A `neighbourhood` is the opposite — it travels the **pair** together, in declaration order, which is why a walk over the edges reaches the nodes at both ends.

Declare first, therefore, the endpoint you want a selection to MEAN. If what you want is "every edge this node touches", that is one clause over two columns and this door does not spell it — say so where the reader is, and treat it as a gap rather than assuming the semi-join covers it.

**Two doors, two questions.** A derived table has another door, and it answers something else:

| | the act's table is | its relation to the parent is | reach for it when |
|---|---|---|---|
| `analyses: { agg: { builtin: 'aggregate', name: 'by_disease', groupBy: ['disease'], measures: […] } }` | **minted** — the library names it, keys it by the one group column and mints `cells.disease → by_disease.disease` from the grouping | **minted** | the table is a fold of one parent and nobody needs to name it: a summary you group, read and throw away |
| `data: { edges: { filledBy: 'buildEdges', columns, key } }` | **declared** — you name it, its columns, its key and its absence vocabulary | **declared**, in `relations`, judged at this door like every other | the table has a shape a person has to be able to name — more than one relation, a key that is not a group column, an absence vocabulary, a grain, a layer drawing it |

The aggregate's own declaration states the objection this door has to answer: *a record that could name its own relation could name one nobody declared.* It is correct, and `filledBy` does not weaken it — it answers it. The relation is not on the record. It is in the def, beside every other relation, judged by the same validator. What arrives from the act is rows and nothing else.

**Unlanded is a state, not an error.** Before the act runs the table has a provider that refuses every read in one sentence, and the sentence names the act, because the act is the repair:

```
"edges" declares no carrier — the act "buildEdges" fills it, and it has not landed on this path: every read of
  "edges" is refused in these words. Perform "buildEdges" to fill it — it takes the act's rows only if they
  carry the columns this table declares; its columns, its key and its relations are declared, and do not
  wait for it.
```

The repair is stated as what it is and not as a promise: an act whose answer carries none of this table's columns is refused at the landing (below), so "perform it and the rows arrive" would be a sentence that can be wrong.

The same sentence answers a read at a cursor the act's commit is not on — "on this path" is doing real work. A fill gets a **slot per act** (`../data/filledTables.ts`), like a derived column and a derived table, so two branches that filled one name keep their own rows; the declared name resolves to the slot on the branch whose act landed it, and to the refusing provider everywhere else.

And a table whose rows **landed and were withdrawn** says that instead, because it is a different history with a different repair:

```
"edges" declares no carrier — the act "buildEdges" filled it, and the rows it landed were withdrawn when
  "nodes" was refreshed: every read of "edges" is refused in these words. They were computed from data that
  no longer exists, so nothing serves them; perform "buildEdges" again to fill it from the data as it stands.
```

The def door's seven refusals, each naming both sides:

```
data["edges"] must set only one of rows, csv, source, filledBy
data["edges"].filledBy must be the id of a declared analysis — it is "42"
data["edges"].filledBy "buildEdges" — declare data["edges"].columns first; a table with no carrier has nothing but its declaration, and its columns are what its key, its relations and every binding on it are judged against
data["edges"].filledBy "ghost" is not a declared analysis — the analyses are buildEdges, summary
data["edges"].filledBy "pull" produces the columns channel, not a table — only a table-channel act can fill a table
data["edges"].filledBy "agg" is an aggregate — an aggregate mints the table it lands, with its own key and its own relation to its parent, so it never fills a declared one
data["other"].filledBy "buildEdges" already fills data["edges"] — an analysis fills at most one table
data["edges"] is filled by the act "buildEdges", and the aggregate "agg" mints a table of the same name — one name, one owner
data["edges"] sets engine "wasm" with filledBy; an act's rows are computed in this process, so an act-filled table declares "memory" — or no engine at all
```

The channel is read before anything is built, off its kind for a builtin record (`./builtin/kind.ts` · `lands`, pinned to the factories by `builtinAnalyses.test.ts`) and off the def for a module or a raw `AnalysisDef` (`./actFilled.ts` · `channelOf`). A slot this door cannot read says nothing here — it is already refused on its own line, and a second sentence about the same slot would be noise.

And the rest of the law, in the three places it shows up:

- **What arrives is judged.** The rows the act lands are measured against the declaration by the guard that already answers this for a carrier (`./declaredTable.ts` · `notTheDeclaredTable`): zero overlap is *not the declared table*, the rows are not landed, and the act files the sentence as its own gap. A partial mismatch is today's law, unchanged. Only the ROWS are judged, never the answer's `schema`: a `schema` is optional on a table answer, so judging it would give two acts landing byte-identical rows two different verdicts. The answer's own `name` is ignored for the same reason the rest is — the def says which table this act fills, and nothing about the table is inferred from what arrives. (Which is also what lets an analysis written for nobody in particular fill a table it has never heard of.)
- **A refresh does not move it.** `dashboard.refresh()` moves carriers, and there is none: `{ refused: true, reason: 'no-source', message: 'data["edges"] declares no source — the act "buildEdges" fills it, and an act is performed, never refreshed' }`. A refresh of its PARENT is different: the rows were computed from bytes that no longer exist, so they are dropped and reported (`RefreshOutcome.filledLost`, the twin of `derivedLost`) and the table is unlanded again, saying so at every read. **Every generation goes, whichever registry it lives in** — a fill of a fill, a fill of an aggregate, an aggregate cut from a fill — because the two stores are cleared as a FIXPOINT and not level by level (`./buildDashboard.ts` · `dropComputedFrom`; the three shapes are pinned in `../session/actFilledTable.test.ts`).
- **A replay rebuilds the rows, which were never in the log.** The commit carries the act and the table it read; the rows are recomputed from the declaration over the parent as it stands (`landsOutsideTheLog`). A recomputation that produces another channel refuses in the replay's existing words.

The Sources rows (`overview().tables`) say what is true of it and claim no carrier — no `via`, no `version`, no locator — and say the three things that are: `source: { computed: 'act', by: 'buildEdges', landed: true, at: 's7' }`. `landed` moves with the cursor, for the reason a derived row appears and disappears: a fill belongs to the branch whose act made it. `at` is the COMMIT that filled it, present exactly when it has landed — the row's dating fact, without which a reader could not tell which run landed the rows they are reading (a carrier arm dates itself with a version, and the minted row with `derived.at`).

## Layers — a view over more than one table

A view has no table of its own: the session gates every act on its single default table. A node-link is two marks on one frame — edges under nodes — and each reads a **different** table. `layers` on a view's encoding declares that: each layer names its table, its own encoding surface, and an act on a layer lands under the address `viewId~layerId`. A view that declares no layers is byte-identical to a view built before layers existed — no key appears anywhere.

```ts
data: {
  nodes: { rows: …, key: 'id', columns: { id: { role: 'identifier' }, size: { role: 'measure' }, group: { role: 'dimension' } } },
  edges: { rows: …, columns: { source: { role: 'dimension' }, target: { role: 'dimension' }, weight: { role: 'measure' } } },
},
actors: { net: { actor: 'user', label: 'Disease network' } },
encodings: [{
  viewId: 'net', chartKind: 'network', channels: ['x', 'y'],
  layers: [
    { layerId: 'nodes', table: 'nodes', chartKind: 'point', channels: ['x', 'y', 'size', 'color'], initial: { size: 'size', color: 'group' }, label: 'Diseases' },
    { layerId: 'edges', table: 'edges', chartKind: 'line',  channels: ['x', 'y', 'size'], initial: { size: 'weight' } },
  ],
}],
defaultTable: 'nodes',
```

Six laws.

1. **The address is `viewId~layerId`, and `~` has one owner.** `layerAddress('net', 'edges')` → `'net~edges'`; `splitLayerAddress('net~edges')` → `{ viewId: 'net', layerId: 'edges' }`; a plain viewId splits to `{ viewId }` alone. The marker is spelled in `layerAddress.ts` and nowhere else — a test greps `src/` and `ui/src` for the literal and fails on any other file. The address reads as a viewId everywhere a viewId is accepted (the log, the fold, the tools); only the session's table guard and the overview split it.
2. **A marker in any id is refused.** The split is at the first marker, so a viewId, a layerId or a table name carrying one would name something it did not declare:
   ```
   actors["net~nodes"]: a view id "net~nodes" may not contain "~" — it is the layer marker
   data["a~b"]: a table name "a~b" may not contain "~" — it is the layer marker
   encodings[0].layers[0].layerId "a~b" may not contain "~" — it is the layer marker
   ```
3. **A layer names its table, and the table is DECLARED — as data, or as the act that mints it.** `table` is required (a layer exists to name one) and, unlike a view's default table, is never inferred. It may be a key of `data` **or** the `name` of a declared analysis that lands a table — an `aggregate` names the table it lands, the group columns that become its columns and the measures that follow them, so a minted table's name and whole column list are known at declaration time. A definition that declares the act has already declared the table; refusing the chart over it would be the door failing to read what the definition says. A table that is neither is refused in a sentence naming **both** sets:
   ```
   encodings[0].layers[0].table must be a non-empty string — a layer exists to name its table
   encodings[0].layers[0].table "ghost" is not a declared data table, and no declared analysis mints it — the tables are nodes, edges; the acts mint sizes_per_group
   encodings[0].layers[0].table "ghost" is not a declared data table, and no declared analysis mints it — the tables are nodes, edges; no act mints one
   ```
   ```ts
   analyses: { sizesPerGroup: { builtin: 'aggregate', table: 'nodes', name: 'sizes_per_group', ops: 1, groupBy: ['group'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'size' }] } }] } },
   encodings: [{ viewId: 'net', chartKind: 'bar', channels: ['x', 'y'], layers: [
     { layerId: 'bars', table: 'sizes_per_group', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'group', y: 'total' } },
   ] }],
   ```
   `mintedTables(def)` (`./builtinAnalyses.ts`) is the ONE owner of *which table names an act lands* — name → `{ analysisId, columns, key? }`, read off the declaration — so this law, the field law below and the probe door cannot disagree about the same definition. There is deliberately **no `{ computed: … }` source in `data`**: `DataSourceDef` is the carriers, a minted table has no carrier, and a table declared twice — once as a promise, once as the act that keeps it — would have two owners. The act is the owner. For the same reason a `relation` still names declared tables only: an aggregate MINTS its edge back to its parent from its key, and a declared one would be a second owner. `defaultTable` is also declared-only — it is the dashboard's ground, resolved to a provider at build, before any act can have landed.

   **When it exists is a different question, and the PROBE door answers it per cursor.** A minted table appears where its act landed, so a view drawing one is refused — while it is not here — as its own typed gap naming the act, in `viewQuery`'s voice:
   ```
   needs-act   view "bars~agg" draws "by_disease", which the act "byDisease" mints — it has not landed on this path
   ```
   That is the honest replacement for declaring such a view `canProbe: false`: the view keeps its voice, and the door says why it cannot speak yet. It is `needs-act` and not `guard-failed` because the repair is to perform the act, not to re-read the definition — and it comes back after a seek back past the act.
4. **A layerId is declared once within its view.** Two views may each have a `nodes` layer (`a~nodes`, `b~nodes` are different addresses); one view may not:
   ```
   encodings[0].layers[1].layerId "nodes" repeats within view "net"
   ```
5. **A layer's bindings are judged against ITS table.** The build door runs the encoding validator once per layer with the layer's table's declared columns — or, on a MINTED table, against the act's declared columns (`groupBy` in order, then the measures as they land), **typed** by law 5a below. `lint()` has no provider to ask for such a table and judges it when the act lands — a role declared on the nodes table refuses on the nodes layer and says nothing on the edges layer, where the def declares no such column; `dashboard.lint()` then judges each layer against the columns its own table's provider lists, under the layer address. The view-level `initial` is judged against the default table exactly as before:
   ```
   encodings[0].layers[0].initial.size: "id" is identifier — it cannot be the size of a point     ← the door
   { viewId: 'net~nodes', channel: 'size', field: 'weight', sentence: '"weight" is not a column of the table' }   ← lint()
   lint: the "edges" provider cannot list its columns — …                                          ← a layer's table that cannot answer
   ```
   The FACETS are the layer's table's; the PAGE is the whole dashboard. A `dashboard`-scope business rule (the default scope for `never-together`) means *anywhere on the page*, so it reads every view's bindings and every layer's, side by side — the boundary between a frame and its layers is not a hiding place. `boundElsewhere` compares field NAMES, so nothing about the two tables has to be unified for this to hold:
   ```ts
   encodingRules: { rules: [{ rule: 'never-together', columns: ['size', 'weight'] }] }
   // size on the nodes layer, weight on the edges layer of the SAME frame:
   encodings[0].layers[0].initial.size: "size" and "weight" never share the page
   encodings[0].layers[1].initial.size: "weight" and "size" never share the page
   ```
   It cuts both ways: an `only-with` companion bound on a SIBLING layer counts as present under `scope: 'dashboard'` and refuses nothing. A `scope: 'view'` rule still means this surface alone — a sibling layer is not "here".

5a. **A MINTED column has a TYPE, and the declaration already knows it.** `mintedTables(def)` (`./builtinAnalyses.ts` — the ONE owner) answers each minted column as `{ name, type }`, so the encoding door judges a minted column exactly as it judges a declared one and a channel that needs a number meets a minted string AT THE DOOR instead of when the act runs. Three rules, and nothing new is declared anywhere:

   - **A group column keeps the parent table's declared type.** `groupBy: ['disease']` over a `cells` table that declares `disease: { type: 'string' }` lands a minted `disease` that is a string — so a bar's magnitude bound to it earns `"disease" is string; the y channel of a bar needs a number`, the same sentence the declared column has always earned. **No new vocabulary:** a minted column's refusals ARE its type's refusals.
   - **A measure takes what its reducer yields.** `../derive/ops.ts` declares a `yields` per op. `count`, `countDistinct`, `sum` and `mean` yield a number, so `{ as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } }` lands a number **whatever it totals** — even over a column the parent never typed. `min` and `max` yield `'args'` — the type of what they reduce — so `min` over a declared `date` lands a date, and `max` over a declared number lands a number.
   - **Where the parent did not say, the answer is `unknown`.** A group column the parent never typed, a `min`/`max` over such a column, a measure over a column the parent DERIVES (its type is its own act's answer, and it is not in `DataSourceDef.columns`), or any tree the reader cannot settle without running it — `{ op: 'if', … }` whose two arms disagree, say — is `unknown`. `unknown` keeps its present meaning at every door: **not judged**. It is the pre-existing escape hatch, deliberately still reachable, because a guess here would be worse than the gap it fills:
   ```
   groupBy: ['disease'], measures: [{ as: 'oldest', expr: { op: 'min', args: [{ col: 'murk' }] } }]   // `murk` declared with no type
   → minted: [{ name: 'disease', type: 'string' }, { name: 'oldest', type: 'unknown' }]
   → a bar's y bound to `oldest` is ACCEPTED — refused on evidence, never on ignorance
   ```
   THREE laws read these types, and each keeps its own existing sentence: the per-layer encoding validator above; law 11's logarithm (`transform "log" needs a number — layer "agg" binds y to "disease", a string`); and law 10's shared scale, where a minted number and a declared string on one axis now disagree out loud (`... but y is a number on "agg" and a string on "raw"`) instead of meeting at render time. What a minted column still has **no way to declare** is FACETS: no role, no scale, no label, no unit, because it has no `ColumnDecl` — a rule that needs one simply does not match it. A reader that wants only the names says so with `mintedColumnNames(table)`, a function over the one list rather than a second copy of it.
6. **The resolved layers are data on the view.** `ViewDecl.layers` is the declared list, frozen at build, present only when the def declared it; the session's `tableFor(address)` reads the layer's table off it, and the overview projects `views[].layers`.

6a. **THE FRAME IS ITS LAYERS — a layered view's own address is a node of the link graph only when it reads rows there.** A node of the link graph is a place that reads rows. A layered view's own address reads the default table only when the view binds something at its own level — a non-empty view-level `initial` (law 5: judged against the default table exactly as before). Otherwise the frame is its layers: the map lists the view as a FRAME (`LinkView.frame`, the layer addresses that read for it, in declaration order — never beside `table`), the default rule mints no edge into or out of it (`../links/materialize.ts` — and records nothing under `declined`, since a frame is not a refused edge, it is not a node that reads), and a declared edge naming it is refused at this door with the layer addresses to use. Nothing is inferred at read time: `clausesFor`, `why()` and `narrowedFor` follow the map for free, and a gesture landed AT a frame is refused by the session in words naming its layers (`../session/README.md`, "A clause a table cannot judge"), and so is a window read at its bare address (`viewQuery`/`findInView`, refusal code `frame`, the same sentence with "a window is read under one of them"). ONE owner of the question, asked by both twins that write a view's node: `layers.ts` · `readsOwnTable` (through `ownRowsOf`). WHY the node is LISTED and not dropped: the map says what a view IS — a reader of the graph still finds the view under its own id, with its readers beside it; a view missing from `views` would read as undeclared, a different and false sentence. Found on the real exoplanet desk: a scatter whose one layer reads `planets` and whose own surface binds nothing was a node over the default table `measurements` — a table that address never draws — so the crossfilter minted edges into it, the read narrowed them, and the chip said the chart read a table it never read.
   ```ts
   data: { measurements: { rows: …, key: 'id', columns: { id: …, planet: …, radii: … } }, planets: { rows: …, key: 'planet', columns: { planet: …, mass: …, radius: … } } },
   actors: { mass_radius: { actor: 'user', label: 'Mass vs radius' }, sheet: { actor: 'user', label: 'Measurements' } },
   encodings: [{ viewId: 'mass_radius', chartKind: 'point', channels: ['x', 'y'],       // no view-level `initial`: the scatter binds nothing of its own
     layers: [{ layerId: 'planets', table: 'planets', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'mass', y: 'radius' } }] }],
   defaultTable: 'measurements',
   // overview().links.views → [{ viewId: 'mass_radius', voice: [...], frame: ['mass_radius~planets'], channels: ['x', 'y'] }, { viewId: 'sheet', voice: [...], table: 'measurements' }, { viewId: 'mass_radius~planets', voice: [...], table: 'planets' }]
   // overview().links.edges → sheet ↔ mass_radius~planets only; no edge into or out of mass_radius, and no `declined` entry for it
   links: [{ source: 'sheet', kind: 'point', target: 'mass_radius', response: 'highlight' }]
   // links[0].target "mass_radius" is a frame that reads only through its layers — name one: mass_radius~planets
   // (…and `.source` in the same words when the frame is the source; a `link` dispatch at run time meets the same sentence as `link sheet:point→mass_radius.target …`)
   encodings: [{ viewId: 'mass_radius', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'radii' }, layers: [ … ] }]
   // with a view-level `initial` the scatter reads `measurements` at its own address: `table: 'measurements'`, no `frame`, and the edges as before
   ```

6b. **A layer's declared bindings RIDE THE FOLD, under the layer's address.** The frame is its layers for the encoding plane too: the session's `reencode` fold is keyed by ADDRESS, and a layer's `initial` seeds it under `viewId~layerId` exactly as a view's does under the view's id — so the host that draws the layer reads its axes where every other binding is read, instead of carrying them as literals of its own. Nothing moves them afterwards (`reencode` at a layer is refused, and no commit is ever seeded for a declared binding), so a seek restores them by leaving them alone. Beside them the plane's verdicts are judged against the LAYER's table, and a frame carries none of its own — it draws no rows to be judged (`../session/README.md`, "The fold knows the layers' bindings").
   ```ts
   encodings: [{ viewId: 'net', chartKind: 'network', channels: ['x', 'y'],
     layers: [{ layerId: 'nodes', table: 'nodes', chartKind: 'point', channels: ['x', 'y', 'size', 'color'], initial: { size: 'size', color: 'group' } },
              { layerId: 'edges', table: 'edges', chartKind: 'line', channels: ['x', 'y', 'size'], initial: { size: 'weight' } }] }]
   // session.viewEncodings('net~edges')       → { size: 'weight' }        (and 'net' → {}: a frame binds nothing of its own)
   // overview().encodings                     → { net: {}, 'net~nodes': { size: 'size', color: 'group' }, 'net~edges': { size: 'weight' } }
   // overview().views[0].layers[1].fits.y     → [{ field: 'weight', ok: true }, { field: 'source', ok: false, because: '"source" is string; the y channel of a line needs a number' }, …]
   //                                            — the EDGES table's columns, judged on the edges layer's own channels; `views[0].fits` is absent (a frame)
   ```

6c. **A GRAIN IS DECLARED WHERE THE MARKS ARE — a frame declares none, and each of its layers declares its own at its address.** A grain is the group keys a node's MARKS stand for (`../links/README.md`, "Grain and fold"), so it belongs to the place that draws them: `grains[].viewId` may be a LAYER's address — an address is a viewId everywhere a viewId is accepted — one grain per address, and a view that binds at its own level draws marks of its own and keeps its view-level grain exactly as before. A FRAME draws nothing, so it declares nothing: a grain there is refused at this door with the addresses that DO draw, the same remedy law 6a gives an edge that named one. WHY not "a layer inherits its frame's grain": the network's `['disease']` describes the CIRCLES, and the ties layer's marks are ties — inheritance would invent a claim about the edges, and choosing one layer to hand it to would be arbitrary. Nothing is inferred at read time either: the grain rides the layer's own node of the link graph (`layers.ts` · `layerLinkViewOf`), `../links/grain.ts` · `crossesGrain` reads the nodes as it always did, and the feature card reads the same address (`features.ts` · `layerFeatureOf`). So a default edge from a map over jurisdictions into a nodes layer over diseases is written out with `fold: 'crossfilter'`, while one into the ties layer beside it — where nothing is declared — carries none (refuse on evidence, never on ignorance). Found on the real disease desk: the map used to state that crossing on `map:point→net`, and once law 6a made `net` a frame no edge touched it any more — so the crossing the picture really makes was stated nowhere.
   ```ts
   encodings: [{ viewId: 'net', chartKind: 'network', channels: ['x', 'y'],   // no view-level `initial`: `net` is a FRAME
     layers: [{ layerId: 'edges', table: 'edges', chartKind: 'network', channels: ['source', 'target'], … },
              { layerId: 'nodes', table: 'nodes', chartKind: 'network', channels: ['x', 'y', 'key'], … }] }],
   grains: [{ viewId: 'map', keys: ['jurisdiction'] },            // a bar per place — a view that draws its own marks, unchanged
            { viewId: 'net~edges', keys: ['source', 'target'] },  // one tie per pair of diseases
            { viewId: 'net~nodes', keys: ['disease'] }],          // one circle per disease
   // overview().links.views → { viewId: 'net', voice: [...], frame: ['net~edges', 'net~nodes'], channels: ['x', 'y'] }   — no `grain`: a frame declares none
   //                          { viewId: 'net~nodes', voice: [...], table: 'nodes', grain: ['disease'] }
   // overview().links.edges → `map:point→net~nodes` carries fold: 'crossfilter'; an edge from a view over ['disease'] into it carries none
   grains: [{ viewId: 'net', keys: ['disease'] }]
   // grains[0].viewId "net" is a frame that draws no marks of its own — declare the grain where the marks are: net~edges, net~nodes
   ```

### The frame — layers share their scales, and the frame owns them

A stack of layers is one picture only if it is read on one set of scales ("scales are common across layers" — Wickham). `frame` on the view's encoding says how, **per channel**, and says it in words: `{ mode: 'shared' | 'independent' }`, plus `domain: 'union'`, `basis: 'table' | 'rows'`, `guide: 'merged' | 'per-layer'` and `zero` on a shared one, and `transform: 'linear' | 'log'` and `zeroGuide` on either (laws 11 and 12 — neither a transform nor a zero guide is a resolution, and both are legal on a view with no layers at all). **No number can be typed into it.** The domains are folded from the rows by `frameDomains` (`vizfootprint/def` — the door that re-exports the encoding plane, PACKAGING.md, Law 1) at every update, so an axis can never disagree with the data under it, and a channel the frame does not name is `shared / union / table / merged` — the default that makes a stack one picture.

```ts
encodings: [{
  viewId: 'trend', chartKind: 'bar', channels: ['x', 'y'],
  layers: [
    { layerId: 'bars',  table: 'weekly', chartKind: 'bar',  channels: ['x', 'y'], initial: { x: 'week', y: 'cases' } },
    { layerId: 'trend', table: 'weekly', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'week', y: 'fitted' } },
  ],
  frame: {
    x: { mode: 'shared', basis: 'table' },            // SHARED, fixed: the axis does not move when a filter lands elsewhere
    y: { mode: 'shared', zero: true, guide: 'merged' }, // SHARED, one baseline, ONE axis drawn by the frame
    color: { mode: 'independent' },                    // INDEPENDENT: each layer legends its own categories
  },
}],
```

One example per mode, in one sentence each: **shared / basis `table`** — the union over the whole table's rows at the cursor, so a selection in another view repaints the marks and leaves the axis where it was (vgplot's `Fixed`); **shared / basis `rows`** — the union over just the rows this frame draws, so the axis breathes with every selection; **shared / guide `per-layer`** — one domain folded, each layer still drawing its own axis (two units, honestly labelled twice); **independent** — no domain at all, each layer on its own scale and its own guide.

Six more laws (7 through 12; the count had gone stale at "four", so it is spelled out).

7. **A frame declares resolution for LAYERS — and `mode` is the ONE key that needs them.** A transform is not a resolution, and the frame owns both: `mode` asks "do these layers share a scale", which is meaningless with one layer, while `transform` and `zero` ask what the AXIS IS, which a plain scatter needs exactly as much as a stack does. So the frame is legal on ANY view and the refusal narrows to the one key. An independent channel still has no domain, no basis and no zero policy to apply:
   ```
   encodings[0].frame.y.mode: view "net" has no layers, so there is nothing to resolve — drop "mode" and keep the axis keys
   encodings[0].frame.y: unknown key "logged" on an axis
   encodings[0].frame.y.mode must be "shared" or "independent"
   encodings[0].frame.y.domain, if present, must be "union" — a frame declares a fold, never numbers
   encodings[0].frame.color: unknown key "basis" on an independent channel
   encodings[0].frame.color.guide must be "per-layer" on an independent channel — there is no merged guide for scales that disagree
   ```
8. **A resolution names a channel the layers can bind.** The refusal spells the channels there are, so a typo is one read away from fixed:
   ```
   encodings[0].frame.z: unknown channel — the layers bind x, y, size, color
   ```
9. **A BAR MAY TAKE THE FIRST SCALE — the frame's LEFT edge, in declaration order — and nothing else zero-anchored may take a scale of its own at all.** The marks whose extent IS the quantity are read from one baseline: measured against a second axis, or off a cut one, a bar overstates a difference by exactly what was taken away. A line or a point encodes POSITION and may honestly zoom, which is why the law is about the marks and not about the channel — and why it holds for a `shared` channel drawn `per-layer` the identical reason it holds for `independent`: an axis of a layer's own, wherever the guide sends it, is a second scale. The `per-layer` half is gated on a SECOND layer: a lone bar under a per-layer guide draws its own ordinary axes (there is no second axis to refuse), which is why the same shape on a **one**-layer view is legal (law 7's `plain`, above).

   **The bar's promotion**, and its two edges: bars of a count on the left with a line of a rate on the right is the commonest two-scale figure there is, and it is honest in that ONE arrangement — the left axis is where a reader reads an extent from a baseline. So a `bar` layer may hold a y of its own when it is the FIRST layer declaring that channel; the SECOND scale, the right edge, stays a line's or a point's. Declaration order and not a `side` option, because the frame already hands its sides out in declaration order (`ui/src/charts/VizFrame.tsx` · `layerGuides`) and a second knob would be a second owner. The promotion is the bar's alone: a **histogram** and a **boxplot** summarise a distribution on an axis of their own, neither reads as "this much, from zero" beside a second scale, and neither draws a y on a frame's edge in this version — so they keep the refusal they always had, word for word. One predicate owns which marks may do which (`mayTakeFirstScale`, `../encoding/frame.ts`) and one function owns the second-scale sentence (`firstScaleTakenRefusal`), because the frame that has to draw the figure refuses it in the SAME words (`ui/src/contract/renderers.tsx` · `twoScalesRefusal`, law 2): a def the door accepts is never a frame the renderer refuses.
   ```
   encodings[0].frame.y: layer "counts" is a bar with a y of its own, but layer "means" already takes the first scale — a bar reads its extent from the LEFT baseline, so declare it first, or give the line the independent y
   encodings[0].frame.y: layer "counts" is a histogram — a histogram cannot take an independent y, its extent is read against one baseline
   encodings[0].frame.y: layer "counts" is a boxplot — a boxplot cannot take a per-layer y on a frame of more than one layer either, its extent is read against one baseline
   encodings[0].frame.y.zero is false but layer "counts" is a bar — its y is read from zero
   ```
   A bar's own magnitude channel that is NOT the frame's y — an independent `size`, an independent `x` — is no edge of anything (left and right are y edges), and keeps the original refusal too: *layer "counts" is a bar — a bar cannot take an independent x, its extent is read against one baseline*. The ZERO law stands whichever scale a bar takes: its own axis is anchored at zero even where the line's on the right is not, and `zero: false` beside it is still refused.

   ```ts
   // the classic figure, declared: bars of a count on the left, a line of a rate on the right
   layers: [
     { layerId: 'counts', table: 'weeks', chartKind: 'bar', channels: ['category', 'y'], initial: { category: 'week', y: 'count' } },
     { layerId: 'rate', table: 'weeks', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'week', y: 'rate' } },
   ],
   frame: { category: { mode: 'shared', guide: 'merged' }, x: { mode: 'shared', guide: 'merged' }, y: { mode: 'independent' } }
   // → the bars' count axis on the LEFT, from zero; the rate on the RIGHT; one band of weeks beneath,
   //   drawn once; and the frame's own sentence under the plot: the heights are not comparable across them.
   // Reverse the two layers and the door refuses it, in the sentence above.
   ```
   The zero half stops at the marks whose extent is read on a channel a layer BINDS (`zeroAnchorsChannel`, the one predicate the def door and the fold BOTH ask, so a refusal here and a domain there cannot disagree). A **histogram** is the exception it names: the channel a histogram layer binds is the axis its BINS sit on — a position — and its count axis is counted from the rows and never bound, so a histogram's bound channel is neither refused a `zero: false` nor anchored by default. Anchoring it would stretch an axis of ages from 30 down to 0 and leave a third of the plot empty; the count baseline stays at zero in the CHART that draws it.

   The zero DEFAULT has one owner (`zeroPolicyFor`): undeclared, the marks decide — a bar-like layer anchors the whole channel at zero and pulls the line above it down to the same baseline; a line/point stack takes the data's own union. It bites on the MAGNITUDE channel only: a bar drags no zero onto its own colour ramp. A `zero` on a channel that folds as a CATEGORY or a DATE is inert (the fold applies it to a quantitative union and nothing else) and is deliberately not refused: column types are the provider's, so the def door usually cannot prove which one a channel will fold as.
10. **A shared channel means one scale, so the columns the layers bind must agree.** Four facts, each its own sentence, each judged only where BOTH columns declare it (the door refuses on evidence, never on ignorance — which is also why a unit mismatch needs two declared units):
    ```
    encodings[0].frame.x: layer "b" shares x with layer "a" but x is a number on "a" and a date on "b"
    encodings[0].frame.x: layer "b" shares x with layer "a" but x is a measure on "a" and a dimension on "b"
    encodings[0].frame.x: layer "b" shares x with layer "a" but x is continuous on "a" and discrete on "b"
    encodings[0].frame.x: layer "b" shares x with layer "a" but x is in "cases" on "a" and in "mg/dL" on "b"
    ```
    `unit` is a new optional `ColumnDecl` / `ColumnFacet` fact — echoed verbatim, never parsed and never converted. It exists for this law: two columns that mean 'cases' and 'mg/dL' cannot share an axis however alike their numbers look.

    The BOUNDARY of laws 9 and 10: they are judged where a frame is DECLARED, and `frame: {}` is enough — every channel it does not name is judged under the shared default. A layered view that declares NO frame is judged exactly as it was before the frame existed, because that is what it is: a def written against 1.2, drawn by a host that folds nothing, each layer on its own extent. Declaring the frame is how a def asks to be held to these two.

    A last thing the fold does that no declaration can prevent, stated at `frameDomains` rather than left to be found: where the columns disagree and the def declared no types to catch it, the SCALE KIND is the first binding layer's, and a categorical fold NAMES every cell it is given — so a number on a category channel becomes the category `"7"`, while a string on a quantitative one is skipped. The two spellings of one disagreement therefore answer differently, which is the reason law 10 exists at the door.

11. **A logarithmic axis, and the three things a logarithm may not be asked to place.** `transform: 'linear' | 'log'` (default `'linear'`, base 10) says which CURVE a channel is drawn on. It rides on BOTH modes — an independent channel's per-layer scales are axes too — and on a layerless view it is one of the axis keys law 7 keeps. Three refusals, all about MEANING rather than data:
    ```
    encodings[0].frame.y: a logarithmic axis has no zero — drop "zero", or draw this channel linearly
    encodings[0].frame.y: layer "counts" is a bar — its y extent IS the quantity, and on a logarithmic axis a bar four times as long is not four times the value; a POSITION channel of a bar, histogram or boxplot may still be logarithmic
    encodings[0].frame.x: transform "log" needs a number — layer "planets" binds x to "discovered", a date
    encodings[0].frame.x.transform, if present, must be "linear" or "log"
    ```
    The bar/box half is read through `zeroAnchorsChannel` — the same one predicate law 9 asks — so this law and the zero law cannot drift, and so a **histogram's BIN axis stays legitimately logarithmic**: log-spaced bins are a real figure, and a histogram's count axis is never bound. The column-type half is judged only where the def DECLARES the facet (the `unit` precedent: refused on evidence, never on ignorance). An unknown word is refused rather than defaulted, because a typo that quietly drew a linear axis the author believes is logarithmic is the worst outcome of the four.

    **What the door CANNOT refuse: the cells.** A logarithm has no answer for 0 or a negative number, and WHICH cells those are is data, not declaration. So `frameDomains` folds the union over the POSITIVE cells and sets `excluded` on the domain — how many it could not place — following the law the absence work set: **exclude and count, never silently drop**. When nothing is placeable there is no domain at all (an invented domain is a drawn lie); the entry carries the declared curve and `unfolded: true` (`UnfoldedDomain`), so the chart still draws a logarithmic axis and counts what it could not place. `excluded` is a SEPARATE fact from a silence — a silence is a cell the data says nothing about, this is one the data speaks plainly about but a logarithm cannot place — and the two are deliberately never summed. `zeroPolicyFor` never anchors a logarithmic channel at zero: one predicate, asked once. The renderer is where a reader meets the number (`excludedNote`, `ui/src/primitives/scales.ts`), because that is the picture the marks are missing from.

12. **ZERO IS A PLACE ON THE AXIS, AND A CHART MAY BE TOLD TO DRAW IT.** `zeroGuide?: boolean` asks for one line inside the plot where a signed scale crosses zero, so positive and negative read as two sides of an origin. It rides on BOTH modes and is one of the axis keys law 7 keeps on a layerless view, because it is the axis's own furniture — a Ramachandran plot (a backbone φ against ψ, each running −180…180, the reading being which QUADRANT a residue falls in) needs one on each axis, and so does any signed chart: a difference, a log ratio, a z-score, a residual.

    **Named for ZERO and not for the centre.** The middle of a domain is not zero unless the domain happens to be symmetric — φ runs −180…180 and zero is the middle, a solvent-accessible area runs 0…226 and zero is the edge — so a key named for the centre would draw a line down the middle of an all-positive axis, where the middle means nothing. **DECLARED, never automatic**, and that is a correctness argument rather than house style: a guide that appeared by itself whenever a domain happened to include zero would draw the same view differently at two cursors with nothing in the record saying why. An automatic default was considered and refused (`../encoding/README.md`). And it is a DECLARATION rather than a host prop for the reason every encoding fact is one: a prop the record never sees is a picture whose provenance cannot name its own furniture.

    Two refusals, both about MEANING, plus the shape of the key:
    ```
    encodings[0].frame.color: a zero guide is a line drawn across a plot, and "color" is not a positional channel — declare it on x or y
    encodings[0].frame.y: layer "counts" is a bar, and a bar draws no zero guide on y — a point draws one on x and y, a line on y; declare it there, or drop "zeroGuide"
    encodings[0].frame.y: a logarithmic axis has no zero — drop "zeroGuide", or draw this channel linearly
    encodings[0].frame.y.zeroGuide, if present, must be a boolean
    ```
    The first: a guide needs an edge to be perpendicular to, and only x and y are edges (`POSITIONAL_CHANNELS`) — a `size` or an `r` carries a magnitude read off the MARK, and a category list has no zero at all. The second is per PAIR and not per mark (`drawsZeroGuide`, the one predicate both twins ask): a **point** — a scatter, under both its names — draws one on x and y, a **line** on y alone (its x is a run of dates or a band of categories, and neither has a zero a sign is read from), and a **bar**, a **histogram** and a **boxplot** draw none at all, because their extent is already read from a baseline that IS zero and a second line over it says nothing the axis does not. The words are one function (`zeroGuideKindRefusal`), said here with an address in front of it and by the frame that has to draw it exactly as it stands (`ui/src/contract/renderers.tsx` · `zeroGuideRefusal`) — the law 9 arrangement, so a def this door accepts is never a frame the renderer refuses. The third is the logarithm's own clause (`noZeroOnALogAxis`): a log axis has no zero, so the answer there is the sentence the logarithm already had with the key you have to drop, and `zero`'s spelling of it is unchanged.

    **What this door CANNOT refuse: whether zero is inside the domain.** No number is typed into a frame, so at declaration time the door is ignorant of it — `refuse on evidence, never on ignorance`. The CHART holds the domain it actually drew on (its own padded extent when no frame handed it one) and refuses there, in one sentence quoting that axis and that channel, in the plot and in the accessible name: *`y was asked for a zero guide, but its axis runs [12, 48] — zero is not a place on it, so there is no line to draw`*. Never clamped to an edge, never silently dropped. A domain that touches zero exactly AT AN END is INSIDE it and the line is drawn there — the closed-interval reading, decided because the other one would have `zeroGuide` refuse the very end `zero: true` extends a domain to reach.

    **Who draws it needs no new law**: `guide: 'merged'` means one axis for the stack drawn by the frame, so the frame draws its zero too; `per-layer` leaves both to the layers.

13. **A BAND IS A RANGE TOO, AND A DECLARED GESTURE THE RENDERER WILL NOT DRAW IS REFUSED AT THE DOOR.** `capabilities[i].encodings` is a declaration of a view's VOICE, and this library judges declarations: a view that says it emits an `interval` must be a view a reader can actually drag. The shape that produced this law was measured on a real page — a line chart declared `{ canProbe: true, encodings: ['interval'] }`, its x was a **band**, the chart drew **no brush element of any kind**, and a drag left every count unchanged. The page promised a drag, a caption told the reader to drag, and nothing happened. That is capability law 1 broken at the declaration.

    **The CAUSE recorded here was wrong, and it was recorded twice.** The chart on that page whose drag did nothing was not standing on a band: its x held residue **NUMBERS**, and the line positioned every run through `Date.parse`, so it emitted date-shaped strings a numeric column can never answer (162 marks before the drag and 162 after, the refusal ledger climbing once per drag). This law and its door are still right and still earn their place — a band's drag IS a run of slots, and a band line draws one now — but the evidence quoted for them belonged to another defect, fixed in `ui/README.md`, "A run over numbers emits numbers". Left standing rather than quietly deleted: a wrong recorded cause is worse than none, because the next reader builds on it.

    Both halves landed together, because either alone leaves the page lying. **The picture's half:** a band line now brushes its band — a drag selects the slots whose POINTS it crosses and lands the `match` a band already speaks, which is the very clause a bar's own drag over one band lands (`ui/src/primitives/scales.ts` · `slotsCovered`; `ui/README.md`, "VizLine"). **The door's half**, one refusal, one predicate (`drawsIntervalBrush`) and one sentence with two arms (`intervalGestureRefusal`), said here with an address and by the frame that has to draw it exactly as it stands (`ui/src/contract/renderers.tsx` · `intervalBrushRefusal`) — the law 9 and 12 arrangement, so a def this door accepts is never a gesture the renderer refuses:
    ```
    capabilities[0].encodings: view "surface" declares it emits an interval, but its x is the category column "residue" — a band has no between for an interval, so a drag across a line's slots is a RUN of them; declare encodings: ["match"], or bind x to a date or a number
    capabilities[0].encodings: view "surface" declares it emits an interval, but a table draws no interval brush at all — declare the kinds its own gestures emit, or drop "interval"
    ```
    Two arms because the two mistakes have two different repairs (the `refuseOwnScale` precedent): a mark whose x is a band DOES have a drag and it lands a match, so the repair is to declare that; a mark that draws no brush at all has no drag to declare, so the repair is to drop the key. The first arm names the COLUMN, because a field is a band because of its DATA and an author has to be able to see which column made it one. The three marks that draw a horizontal interval brush are a **scatter** (a point, under both its names), a **line** and a **histogram**; a bar's drag was always a match, a box plot has no drag, a heatmap's gesture is the compound cell, a map has regions, a table rows, a network a walk. The refusal's ADDRESS is the `capabilities[]` key and not the encoding surface, because the declaration that is wrong is the capability's — the marks and the bindings are a legitimate picture. It is judged per LAYER as well as per view: the frame's capability is the layers' capability.

    **What this door CANNOT refuse: whether the x column is a band.** A field is a band because its VALUES are categorical, and a declared table's types are the PROVIDER's — so where the def types nothing the column answers `unknown`, `frameScaleOf` answers nothing for it, and this door declines. That is law 11b's own discipline (`refused on evidence, never on ignorance`, the `unit` precedent), and it is why this law is not a complete fence. The rest lives where the evidence is, in two places. The **CHART**, which knows what it actually drew: on a band it delivers the gesture it can — the drag lands the slots it crossed — so a reader gets the gesture rather than a silence, and a drag that crossed no point at all says so out loud (`noSlotsCoveredNote`, through the library's one polite live region) instead of emitting an empty keep-list. And the **session's probe guard**, which meets the emitted kind against the declared voice and says *`view "surface" does not encode a match selection`*. So a reader always ends with either the gesture or a sentence, and never with silence.

    **AND THE LAYER THIS DOOR CANNOT REACH AT ALL: the VALUE.** A declaration carries no values, so `drawsIntervalBrush` can say *a band has no between for an interval* and still pass a renderer that draws a brush over a NUMBER and emits date-shaped strings for it — the declared KIND delivered, and nothing the column can answer. That is the same lie one layer in, and it is judged where the clause is: `intervalAddresses` / `unaddressableIntervalRefusal` (`../encoding/frame.ts`, beside this law's own predicate), asked by **the session's own probe door** — `unaddressableClause` / `unaddressableValueRefusal`, the fan-out over all three single-column kinds, filed under the gap code `unaddressable-value`. The rule is the interval evaluator's own no-cross-type-coercion law read backwards — a quantitative axis is addressed by numeric bounds, a categorical one by strings, a temporal one by either spelling of a date — and it declines to judge anything it has no evidence about (an unfoldable type, a cleared interval, an open side):
    ```
    view "surface" delivered the interval ["107","241"] on "resnum", whose scale is quantitative — numeric bounds address that axis, so no row can answer the clause; an interval addresses the axis it was drawn on
    ```
    **THAT FENCE MOVED TO THE DOOR, and it now covers the POINT and the MATCH too.** The hole recorded here — *the session lands such a clause, matches no row with it and files no gap* — is closed. Why it had to be the door rather than the conformance kit was measured by the defect that followed: a band drawn over a column of numbers emitted a `match` of its slots' SPELLINGS, the door took it, the record gained a commit (4 → 5, the refusal ledger unchanged at 3) and 185 marks in force became 0. **A landed clause that kept nothing is worse than a refusal**, and the kit could only ever see the states a plan built. So the door judges every clause anybody dispatches, and the kit's own value-level arm is gone rather than doubled — the door runs first, such a gesture lands no commit, and the kit's `commit-lands` step quotes the door's sentence verbatim (`ui/src/contract/README.md`).

    **WHAT THIS FENCE HONESTLY CANNOT CATCH, named rather than implied.** A band exists because its column folded CATEGORICAL, and the categorical fold NAMES every cell it is given (`frameDomains`) — so a column reported as text may honestly hold numbers, and refusing a value against that declaration would refuse clauses that keep rows. A band over a `string` or `boolean` column is therefore **not judged** at this door; there the only fence is the chart tier itself (`slotValues`, the one owner of what a slot's name stands for) and the tests that pin it. The door catches a band drawn over a column the session types as a NUMBER or a DATE — the shape a host builds when it wants slots over a numeric column, and the shape the first-party conformance suite now builds as its fourth line plan.

    A declaration that does not name `interval` is untouched, byte for byte — no new key, no new sentence, and a view with no capability at all keeps the assumed voice it always had.

14. **WHAT THE QUANTITY CAN BE — a numeric extent CAN be declared, and it is a fact about the QUANTITY rather than about the rows.** `bounds?: readonly [number, number]` says the extent this axis is read on: `[-180, 180]` for a backbone torsion angle, `[0, 100]` for a percentage, `[0, 1]` for a probability, `[-1, 1]` for a correlation. It rides on the SHARED mode and is one of the axis keys law 7 keeps on a layerless view. Default: the fold's own union over the rows, exactly as before.

    **Why it is declarable, when law 7 says a frame declares a fold and never numbers.** Those are two different claims and this is the opposite one, not an exception to it. `domain: 'union'` is a word about how LAYERS combine their extents, and the numbers it produces are folded so that an axis can never disagree with the data under it. `bounds` is what the quantity can be *by definition* — a torsion angle is −180…180 whatever residues are in the table — which no fold over rows can know and no fold may overwrite. **The axis says what the quantity CAN be; the marks say what this entry HAPPENS to be**, and conflating the two is the defect that produced this law. It was measured on a real page: a Ramachandran plot whose axes were folded from the residues present drew one at 107° hard against the right edge, where it reads as the edge of torsion space when it is nowhere near it — and the consumer shipped the range as a host PROP, on no commit, because there was nowhere to declare it. A prop the record never sees is a picture whose provenance cannot name its own furniture (law 12's argument, again).

    **Why not `domain`, and why not `range`.** `domain` is taken, for the opposite idea, above. `range` is taken TWICE already and one of them points the other way: the agent tool surface spells a FILTER's interval `range` (`../agent/toolMenu/dispatchSchema.ts`; `range: null` clears it, `../agent/toolCall/action.ts`), which narrows the ROWS, and `linearScale` spells the PIXEL pair `range` (`ui/src/primitives/scales.ts`), which is d3's meaning. A third meaning of one word, pointing away from the first, is how a vocabulary stops being readable. `extent` and `span` are the ui primitives' words for the DATA's own pair, which is precisely what this is not. `bounds` is plain, is a plural that says it is a pair, and was free.

    Four refusals — the shape, then the three things the columns and the curve make judgeable:
    ```
    encodings[0].frame.y.bounds, if present, must be a pair of finite numbers with the low one first — what the QUANTITY can be, e.g. [-180, 180] for a torsion angle
    encodings[0].frame.y.bounds needs a number — layer "residues" binds y to "chain", a string
    encodings[0].frame.y.bounds: a logarithmic axis cannot be read from 0, so [0, 100] is not an extent it can draw — declare bounds a logarithm can take, or drop transform "log"
    encodings[0].frame.color: unknown key "bounds" on an independent channel
    ```
    A REVERSED pair is a typo and a FLAT one is not an extent, so neither is read as "what the quantity can be". The column half is the logarithm's own discipline, read through the same declared facets (`refused on evidence, never on ignorance` — an undeclared column type refuses nothing): bounds ARE numbers, so on a date or a category they would be read as nothing at all, and a declared fact that reaches no picture is the whole defect this law closes. The logarithm half is refused because the chart's `scaleFor` LIFTS a non-positive bound to keep its scale finite (`logDomain`, its one owner), so a declared `[0, 100]` on a log axis would draw an axis nobody asked for. And an INDEPENDENT channel is refused by name with the other keys it has no use for: each layer keeps its own scale there, so there is no one axis for one claim.

    **A declared extent never hides a value.** `ResolvedChannel` carries `bounds` BESIDE `domain` rather than replacing it, so a reader can see a table covering a third of its own axis; the CHART prefers the declared pair when it draws (`spanOf`, `ui/src/contract/renderers.tsx`). A cell outside it is still placed at its true position — nothing is dropped, the band axis's law — and because a mark past the plot edge is invisible it is **counted and said**, in the picture and in the accessible name, in the register the logarithm's exclusions already use (`outsideNotes`, `ui/src/primitives/scales.ts`): *`x has 3 values outside its declared bounds [0, 100] — bounds say what the quantity CAN be, so either they are wrong or this data is`*. A value outside means either the data is wrong or the claim is, and either way the reader is the one person who can tell which.

    What this law does NOT do: fold anything. A channel with no foldable cell has no span, and none is invented. But declared bounds still reach the picture: the fold answers an entry that carries them and no span (`UnfoldedDomain`: `{ mode: 'shared', basis, guide, bounds: [0, 100], unfolded: true, scaleKind: 'quantitative' }`), and a view drawn alone draws its axis on the bounds over no data (a stack of layers reads folded spans only and is unchanged). The same entry carries a declared `transform` or `zeroGuide`. Why: with no entry at all, a curve, a zero line or bounds declared on a channel reached no picture whenever the read was refused, every cell was a silence, or a logarithm could place no cell, and nothing said so. A channel that declared none of the three still gets no entry. The entry has no `scale` on purpose: a reader that asks `scale === 'temporal'` before it reads `domain` never matches it, so nobody is handed a span that is not there; `scaleKindOf(channel)` answers what the column is for either shape. Where the column's type is unknown as well, declared bounds or a declared logarithm say it is a number. Not carried: `zero: true` (it asks a span to reach zero, and there is none).

Two things the fold is OWED rather than able to check, both named at `frameDomains`: **silent cells never enter a domain** (a state column says a cell is a silence, not a low number, so the caller drops those cells first — the adapter's frame door does, per COLUMN, through the port), and **which rows the basis meant** (two reads of the session's one row door: a layer's own window for `rows`, and the table under NOBODY's clause — `viewQuery({ viewId: null })` — for `table`; the fold folds what it is handed and echoes back which it was told). More than four layers on one frame is a **lint** (`frameLint`), never a refusal: a fifth mark is hard to read, not illegal. Paint order is declaration order, first layer at the bottom.

The shape sentences, for completeness: `encodings[i].layers, if present, must be an array of { layerId, table, chartKind, channels }` · `encodings[i].layers[j] must be an object { layerId, table, chartKind, channels, initial?, label? }` · `encodings[i].layers[j]: unknown key "x"` · `…layerId must be a non-empty string` · `…chartKind must be a non-empty string` · `…channels must be a non-empty array of non-empty strings` · `…initial, if present, must be an object mapping channel -> field (strings)` · `…label, if present, must be a string`. A table refused on its own line is not refused again through a layer, and a layer on it is not judged at the build door. The frame's shape sentences: `encodings[i].frame, if present, must be an object mapping channel -> { mode: "shared" | "independent" }` · `encodings[i].frame.<channel> must be an object { mode: "shared" | "independent", domain?, basis?, guide?, zero?, transform?, zeroGuide?, bounds? }` — on a LAYERLESS view the same channel is named against the axis shape instead, `{ transform?: "linear" | "log", domain?, basis?, guide?, zero?, zeroGuide?, bounds? }`, and an unknown key there is refused "on an axis" · `…basis, if present, must be "table" or "rows"` · `…guide, if present, must be "merged" or "per-layer"` · `…zero, if present, must be a boolean` · `…transform, if present, must be "linear" or "log"` · `…zeroGuide, if present, must be a boolean` · `…bounds, if present, must be a pair of finite numbers with the low one first — what the QUANTITY can be, e.g. [-180, 180] for a torsion angle` · `encodings[i].frame.<channel>: unknown key "x" on a shared channel`. Not in this version: per-layer opacity/visibility dials, annotation layers, re-encoding one layer of a frame, a map frame with an inset, an implicit crossfilter between sibling layers (only a declared link routes between them), a symlog or a power transform, and a per-layer transform on a shared channel (one resolution per channel) — each its own packet.

15. **A VIEW THAT IS OUTSIDE THE GRAMMAR MAY SAY WHY, AND THE LIBRARY NOW SAYS THAT IT IS.** `capabilities[i].silentBecause?: string` — the def's own words for why no clause can ever be about a view — declarable only beside `canProbe: false`, which is the whole of what it explains.

    **The measured defect.** A desk had a pane whose rows are not in the data space at all (a 3D viewer over a structure file), declared `{ canProbe: false }`. When every pane around it narrowed and it did not, the only sentence it could say was the crossfilter's — *"the selection elsewhere cannot be judged here"* — which is what a pane says when a clause **set out and could not be judged**, and reads exactly like a fault. The truth is the opposite: no clause can ever be **about** that view. The host rebuilt that distinction from two booleans (`canProbe: false` and an empty `selectionKinds`) and wrote its own words for it, which is omit-never-deny broken in the plainest way — the library knew the fact and did not say it.

    So the session serves `ViewInfo.silent` (`ui` · `ViewView.silent`): **the TYPED reason always, the declaration's OWN words only when it wrote any.** The derivation is the library's law — what *outside the grammar* means is not a host's to decide, and the two booleans a host was reading are one fact (`canProbe: false` ⇒ `voiceOf` returns no kinds at all). The SENTENCE is the author's: the library carries words, it does not author them for a reader's screen, the `label` / `chartKind` precedent. A renderer can therefore tell *no clause can reach me* from *a clause reached me and I could not judge it* without inference.

    ```ts
    capabilities: [{ viewId: 'viewer', canProbe: false, silentBecause: 'the camera is the viewer’s own — there is nothing here a clause could name' }]
    // → views[].silent === { reason: 'declared', words: 'the camera is the viewer’s own — …' }
    ```

    Two refusals, both at the `capabilities[]` key that fixes them: blank words would put an empty explanation on a screen, and a reason declared beside `canProbe: true` is a contradiction the author should hear about at build rather than a sentence nothing would ever serve.
    ```
    capabilities[1].silentBecause, if present, must be a non-empty string
    capabilities[1].silentBecause explains being outside the selection grammar — it belongs beside canProbe: false, and this view declares canProbe: true
    ```
    `reason` is a discriminant and not a boolean so a second cause of silence can arrive without a second key. The mount-time twin is `AdapterCapabilities.silentBecause`, for the same reason the `encodings` twin exists.

### A logarithm, bounds and `zero` need a number

**Why.** All three are statements about numbers. On a column that is a
category or a date they are read as nothing, and a declared setting that
reaches no picture is refused, not dropped. One sentence for all three
(`needsANumberRefusal`, `../encoding/frame.ts`):

```
encodings[0].frame.x.zero needs a number — view "net" binds x to "group", a string
```

`transform: 'log'` and `bounds` were refused this way already; `zero` was
accepted and then ignored, and is now refused too.

**What the door can judge, and who judges the rest.** The door judges the
column a mark binds at the start (`initial`), where that column's type is
DECLARED. Two cases are outside its sight: a column with no declared type
(inline rows with no `columns`), which is known only from its cells; and a
column a plain view is re-encoded onto after the build. The renderer is the
fence for both. It refuses any of the three on a channel the fold made a
category or a date; and, on an axis the mark makes a band (a bar's category, a
box plot's x), a logarithm or bounds whatever the column. It can see `zero` because the fold echoes a declared `zero`
exactly where it could not apply it (`ResolvedChannel.zero`, present only on
a channel folded as a category or a date).

**Not seen by either, two cases.** `zero` on a bar's category or a box plot's
x bound to a number column of undeclared type: the fold applies it to a span
the band never reads and does not echo it (the door does stop `zero: false`
on a box plot's x, for another reason: it reads that x as a length, a
reading the renderer does not share, recorded as a task). And a logarithm on an INDEPENDENT
channel over columns that are not numbers, in a stack: the fold gives an
independent channel no scale kind, so nothing can say what its columns are.

### A count is drawn from zero — three declarations the door refuses with the renderer

**Why.** A bar and a histogram bin are counts, drawn as a length from zero. The
renderer refuses three declarations about them, because each would draw
something untrue. The door used to accept all three, so a definition it passed
could be refused when drawn. Each law now has ONE predicate and ONE sentence
in `../encoding/frame.ts`, and the door and the renderer both ask them.

| the definition declares | the door says |
|---|---|
| `bounds: [2, 20]` on the `y` a bar or a histogram binds | *… is a bar, read from zero, and its y declares bounds [2, 20]: a length from zero cannot be drawn on them as declared. Declare bounds that start at zero and reach one or more, or declare none.* |
| `transform: 'log'` on the `y` a histogram binds | *… is a histogram, and its y is its count: this version draws a histogram's count as a length on a linear axis only. Its bin axis, x, may be logarithmic; drop "transform" on y.* |
| a bar or histogram layer whose `initial` binds no `y`, beside a layer that binds one | *layer "counts" is a bar that binds no y, and layer "trend" has a y axis in the same plot: the bar's lengths would be read against an axis that is not theirs. Bind the bar's y to its count field, or give it a frame of its own.* |

```ts
// refused: the bar binds no y, the line does
layers: [
  { layerId: 'counts', table: 'weekly', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'week' } },
  { layerId: 'trend', table: 'weekly', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'week', y: 'fitted' } },
]
// accepted: initial: { x: 'week', y: 'cases' } on the bar
```

**What "binds" means, for a layer and for a view.** A layer cannot be
re-encoded after the build, so it is judged by what its `initial` binds. A
plain view can: the `reencode` verb binds any channel the view declares. So
on a plain view the bounds law and the histogram law are judged by its
`channels`: `{ chartKind: 'bar', channels: ['category', 'y'], frame: { y: {
bounds: [2, 20] } } }` is refused although it binds no `y` yet, because one
ordinary act would draw the refused picture. Beside a line or a point that
binds the same `y`, the bounds sentence says whose `y` it is (*… and the y it
shares with layer "trend" declares bounds …*).

**Where the door is stricter than the renderer.** The renderer refuses a count
with no `y` only where a `y` axis is in fact drawn, and a host that folds a
frame by hand can leave `y` out. The adapter's own door always folds a channel
a layer binds, so for a definition drawn the library's way the two agree.

**What the door cannot know** is the data: a shared `y` whose rows reach below
zero under a bar and a line is refused only when it is drawn.

**Not yet one reading.** The zero law (`zeroAnchorsChannel`) still treats
every channel a histogram binds as its bin axis, a position. That is right
for `x` and not for `y`, so `zero: false` on a histogram's `y` is accepted
and changes nothing. Settling it is a task of its own.

## The card a demo cannot get wrong

A demo should be able to say which of the library's features it covers, and a gallery should be able to filter on that. Written by hand, that list is a second source of truth beside the def, and it goes stale the first time somebody adds a view and forgets it. So it is **read off the build**: `defFeatures(dashboard)` projects, as data, what this dashboard can do.

```ts
const card = defFeatures(buildDashboard(nndssDef(tables, graph)));
card.views.find((v) => v.viewId === 'net')?.layers?.length;  // 2
card.selectionKinds.includes('neighbourhood');               // true — a node can be walked from
card.analyses.map((a) => a.builtin);                         // [..., 'layout', 'bringOver']
```

**It takes the BUILT dashboard, not a `DashboardDef`.** Three of its answers are resolved at build and cannot be read off a definition: `revision` (named once, over the validated def), `engines` (the engine each table actually ROUTED to — a table declaring `auto` reports `memory`, not `auto`) and `sources` (what each source vouched for when it was read). A reader taking a def would have to re-derive all three, which is the drift this reader exists to avoid.

Every other field is a projection with no judgement of its own. A view's VOICE is `voiceOf`'s answer and nobody else's — the same call the link graph and the probe guard make — so a card can never advertise a gesture the guard refuses.

### Law — a card reports what a build HOLDS or a def DECLARES, and never restates a default owned elsewhere

`buildDashboard` applies a fallback when a def declares no link rule and no FDR settings. The card does **not** repeat it: those fields read `null`, meaning "the author declared none, and the build's own default applies". A card that copied the fallback would be a second copy of a value it does not own — and "the author declared no link rule" is a fact worth having on a card anyway.

```ts
defFeatures(buildDashboard(minimalDef)).links.linkDefault;  // null, not 'crossfilter'
defFeatures(buildDashboard(minimalDef)).fdr;                // null, not { procedure: 'LORD++', alpha: 0.05 }
```

### Law — ONE DEMO IS NOT ONE DASHBOARD: a card is per SURFACE

The same demo can build more than one definition. The CDC demo's desk builds its def WITH the co-occurrence graph; its story page builds the same demo WITHOUT it — and the two answer differently, exactly where the graph is:

```ts
defFeatures(buildDashboard(nndssDef(tables, graph)));  // 5 tables · 10 views (one layered) · 8 analyses · 2 relations
defFeatures(buildDashboard(nndssDef(tables)));         // 3 tables ·  9 views (none layered) · 6 analyses · 0 relations
// desk-only: the `net` view, its two layers, the `network` chart kind,
// the `neighbourhood` selection kind, the `nodes` / `edges` tables — and a different `revision`
```

So a card belongs to a SURFACE, and every fact on it carries the surface it came from. A card that merged the two would claim capabilities the page a reader opens does not have.

### What this card is NOT

It says what a build CAN do, never what anybody DID: for that, its twin is [`../branches`](../branches/README.md)'s `logFeatures` (law 5), which reads a captured trace and is honest about the three verbs a log cannot see.

And two things stay hand-written, because no declaration holds them: **which gesture produces which verb**, and **which verbs a particular build leaves unwired**. A def declares the vocabulary; only the host knows which of it got a mouse. A demo that wants that table writes it by hand and labels it as hand-written.

## Resources — the bytes a table cannot hold

A `data` entry is a TABLE: something with columns, a row key, a grain, an absence vocabulary, and a landing judged against what it declared. A **protein structure file** has none of those, and neither does a map's geometry — they are the thing a view DRAWS, not data it reads. So they are declared beside the data, in their own namespace:

```ts
const def = {
  data: { atoms: { rows: atomRows, key: 'atom_id' } },
  actors: { structure3d: { actor: 'user' } },
  // a declared source that is NOT a table: it lands as bytes, it carries a version
  resources: {
    structure: { format: 'text', via: 'http', at: 'https://files.rcsb.org/download/1AY7.pdb' },
    logo:      { format: 'bytes', via: 'file', at: './assets/mark.png' },
  },
};
const dashboard = await buildDashboardAsync(def, { sources: [httpSource(), fileSource] });

dashboard.resources.structure   // FACTS: { format, via, at, version, retrievedAt, bytes: <the size that landed> }
dashboard.resource('structure') // THE BYTES: { format: 'text', body: '<the file>', version, retrievedAt } — in-process only
```

This door judges a resource in the same shape it judges a table's `source` and refuses it in the same words (`./validate.ts` · `validateResourceDecl`, the twin of `validateSourceDecl`): a `format` outside `bytes|text`, a `via` outside `SOURCE_VIAS`, an `at` that is not a path or URL string for `file`/`http`, an unknown key. Three refusals are its own:

| the def says | the door says |
|---|---|
| `resources: { atoms: … }` where `data.atoms` exists | *is also a declared table — one namespace per question: a resource is a declared source that is NOT a table, so it may not share a name with one* |
| `resources: { '': … }` | *a resource name must be a non-empty string* |
| `resources: { s: { format: 'csv', … } }` | *format must be one of bytes\|text — a resource lands as bytes, never as rows* |

Both builders accept an inline `Uint8Array` from another frame. For a subarray, the revision and the resource version both describe the visible range. An asynchronous build records the chosen carrier and its landed byte view. At the end it reads each admitted inline byte declaration, then checks the views, landed bodies and versions against the bytes the revision named. A later change to the declared carrier cannot remove an admitted view from this check. This includes edits to an earlier resource made by a later declaration getter. For example, if a host edits a byte inside the slice while another resource opens and the landed result differs, the builder names the affected resource and refuses the build. A change outside the slice leaves it valid. The returned view still shares its backing storage.

**Which door builds it.** `buildDashboard` (synchronous) lands an INLINE resource exactly as it lands an inline table's rows — the payload is the def's own, so there is nothing to await (`../source/inline.ts` · `inlineResource`, the one landing both doors make) — and refuses every other via with *build it with buildDashboardAsync*, the sentence a non-inline source already gets. `buildDashboardAsync` reads them FIRST, before a table: a resource needs no engine and no connection, so a refused one raises the def's error before anything is opened.

**A body large enough to wait for.** A declared resource may be 169 MB (measured: a protein family's full alignment, still arriving after 60 s), so both doors take a way to be TOLD how it is going: `buildDashboardAsync(def, { onResourceProgress })` while it builds, and `dashboard.refresh(names?, { onResourceProgress, signal })` afterwards. A report is a report — `{ resource, bytes, total? }`, transient, on no commit, and nothing computes from it — while the **state** it puts on `overview().resources` is a fact (`state: 'arriving'`, absent when the bytes are simply held). And the half that matters: **a resource is not landed until it is whole.** A read that is cancelled, cut off or capped lands no version, is refused by name, and leaves yesterday's bytes exactly where they are — a half-arrived alignment is the first N sequences in file order, not a smaller alignment. A host that passes neither option gets the read this library always made, byte for byte. The law, the gzip trap it is built around and the reason for the second half are in [`../source/README.md`](../source/README.md), "Bytes may arrive progressively". A SYNCHRONOUS dashboard takes the same options and honestly reports nothing: an inline payload is the def's own text, and it never arrives over anything.

**What the resources then do**, all of it in [`../source/README.md`](../source/README.md) under "a resource is a declared source that is not a table": they fill `overview().resources` as FACTS (a size, never a payload), a commit stamps the versions it was true of under its own `resources` key, `dashboard.refresh()` may move one, and `HostHandshake.resources` offers the bytes to a renderer. An inline `bytes` payload is the one place a def carries a `Uint8Array`, and — like a table's `rows` and its inline `source.at` — it is bulk data the author still owns: `freezeDefinition` walks plain objects and arrays only, so it is left exactly as it stands.

## Pictures — a resource drawn as an image

A figure often puts a picture beside the data. A picture is declared as data, per view, and it names the resource whose bytes it is:

```ts
resources: { micrograph: { format: 'bytes', via: 'http', at: 'https://example.org/cell.png' } },
pictures: [{ viewId: 'cell', resource: 'micrograph', type: 'png', alt: 'A dividing cell, stained blue', source: 'Example lab, 2026' }],
```

`alt` (what the picture shows, for a reader who cannot see it) and `source` (who made it and where it comes from) are required, because a figure without them cannot be read or credited. The door refuses a missing one, or one with no visible character (white space, a zero-width or other format character, a control such as NUL, a combining mark alone, a character Unicode lets a renderer draw as nothing such as a variation selector or a Hangul filler, or the blank braille pattern), with the path, for example *pictures[0].alt is required: a text description of what the picture shows, read where it cannot be seen (the HTML alt text, WCAG 1.1.1)*. It also refuses a view no actor declares, a second picture for one view, a picture view that declares an encoding (a picture binds no channel), a resource no declaration carries, and a png, jpeg or webp on a `text` resource (an svg may land either way). `./pictures.ts` owns these rules, and the image renderer runs the same `pictureProblems` on the picture it is handed (`../../ui/src/contract/image/README.md`). The words are covered by the revision like the rest of the definition.

**A picture makes no selection.** It has no rows, so its view's voice is empty (`../links/voice.ts` · `voiceOf`, asked with `picture: true`; the view carries its picture as `ViewDecl.picture`). The session refuses every selection on it in words, `guard-failed`: *view "cell" draws a picture — a picture has no rows, so no selection can be made on it* (`pictureSelectionRefusal`). The overview row says `selectionKinds: []`, `canProbe: false` and `silent: { reason: 'picture' }` (with the declaration's `silentBecause` words when it wrote any). The link graph marks the node `picture: true` with no table, mints no default edge into or out of it, and refuses a declared edge naming it at either end. A capability for a picture view that declares `canProbe: true` or `encodings` is refused here; `canProbe: false` agrees with the picture and stands.

## Notes — words on a chart's own axes

A figure tells its story with notes on the chart: a label at a place, an arrow from a label to a place, a shaded range. A view with layers may declare them, as data, beside its `frame`:

```ts
encodings: [{ viewId: 'sales', chartKind: 'line', channels: ['x', 'y'], layers: [{ layerId: 'sold', table: 'sales', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'day', y: 'units' } }], notes: [
  { kind: 'text', at: { x: '2026-03-01', y: 420 }, text: 'Launch' },
  { kind: 'arrow', from: { x: '2026-05-01', y: 300 }, to: { x: '2026-04-12', y: 180 }, text: 'Outage' },
  { kind: 'region', x: ['2026-06-01', '2026-08-31'], label: 'Summer' },
] }],
```

A coordinate is a DATA value on the frame's own axis: a number on a number axis, a category on a band, a date written as the axis reads dates (an ISO string). This is the Vega-Lite `datum` rule (a `text`, `rule` or `rect` mark at a data value) and Observable Plot's `text`, `arrow` and `rect`; d3-annotation places a note the same way, by a subject in data and a label beside it. A text names x, y or both (with one, it stands along the plot's top or left edge); an arrow names both ends, and its words sit at `from`; a region names exactly one of `x` or `y`, as a pair of two numbers or two strings, and spans the whole plot across the other axis.

The door judges the SHAPE and refuses with the path, for example *encodings[0].notes[1].text is required: the note's words, with at least one character a reader can see* (the visible-character rule a picture's `alt` keeps, `../name/visible.ts`). Whether an axis can PLACE a value is data (a category may not be on the band yet), so the frame says that, as a warning naming the note (`../../ui/src/contract/layers/notes/README.md`). Notes are drawn by the frame of layers, so this version refuses notes on a view with no layers, with the way to draw them (declare the mark as one layer), and on a network, whose renderer draws none. A view takes at most `MAX_NOTES` (50) notes: notes are a figure's words for a reader, and a longer list is data, drawn as a layer from a table; the door refuses it in words with its count and never cuts it short (`noteListProblems`, the one rule for the list, which the frame's notes layer runs too). Notes are part of the definition: the revision covers them, and no act writes them. They reach every host with no hand wiring, the way the frame does: the session overview projects them verbatim (`views[].notes`), the ui adapter carries them (`ViewView.notes`), and the host passes them on the render state as they are (`RenderState.notes`, protocol 2.1), where `layeredRenderer` draws them. Later steps: notes on a view drawn alone, a note added by a host at run time (an act), and a note that cites a point in the record the way a cited phrase does (`../prose/link.ts`).

Four of the library's one-owner rules ride this door for the UI, beside the definition they serve: `quote` (`../name/quote.ts`, how a sentence prints a caller's text), `epochDayOf` (`../derive/dates.ts`, an ISO date that exists, or `null`), `momentOf` (`../data/rangeEnd.ts`, the moment a date cell names, by the rule a range compares its ends by, or `null`) and `rowIdText` (`../data/rowId.ts`, the text a cell names a row by, or `undefined`; also on `vizfootprint/data`). A chart's locate port reads `quote`, `momentOf` and `rowIdText`, so it quotes a host's id as this door does, places a date where a range selects it (`2024-02-30` and `Jan 5 2020` name no moment, and a date-time with no zone is UTC), and finds the row `7` asked for by the number or the text (`../../ui/src/charts/locate/README.md`).

## Where the code lives

| file | one job |
|---|---|
| `types.ts` | the schema — `DashboardDef`, `DataSourceDef`, `RelationDecl` / `RelationEdge`, `LayerDecl`, `DashboardRuntime` |
| `validate.ts` | the firewall + the parse door; runs the build door once per layer against the layer's table |
| `notes.ts` | the notes on a chart and their laws — `noteProblems` (one note) and `noteListProblems` (a list of at most `MAX_NOTES`), run by the def door and the frame's notes layer, `noteWords`, `validateNotes` (a view with layers, never a network) |
| `pictures.ts` | the picture declaration and its laws — `pictureProblems` (one entry, run by the def door and the image renderer), `pictureFormatRefusal`, `validatePictures` (with the capability rule), `picturedViews`, `pictureSelectionRefusal` |
| `relations.ts` | the relation laws as refusals, `relationEdgeId`, the default kind, the read-across permission (`joinsTables`, `judgeAnalysisReads`), the join a `bringOver` and a `rollup` follow (`relationsFrom`), and the edge a neighbourhood is walked over (`neighbourhoodEndpoints`) |
| `layerAddress.ts` | THE one owner of the layer marker — `LAYER_MARKER`, `layerAddress`, `splitLayerAddress`, `holdsLayerMarker` |
| `layers.ts` | the layer laws as refusals; `layerSurfaceOf` / `layerSurfacesOf`, the surfaces the build door and `lint()` judge |
| `builtinAnalyses.ts` | an analysis as data (the twelve records, their options, the judges past an option's shape, and the def context — relations, absence, keys — some need) |
| `receipt.ts` | a receipt: how a declaration's values were made, judged as data and bounded (`judgeReceipt`, `RECEIPT_MAX_BYTES`, `RECEIPT_MAX_DEPTH`), never interpreted |
| `tableReach.ts` | `tableReachOf(def)` — the ONE reader of what this definition says about its tables reaching one another (the relations, and the columns of every table whose list is known), so the def door and the build door judge a link's reach off one reading (`../links/README.md`, "A default edge is a promise the engine can keep") |
| `register.ts` | the one registry boundary |
| `buildDashboard.ts` | the build — resolves engines (and notes, in the engine's own words, a table routed to one this version does not run), keys, relations and each view's layers onto the runtime; owns the DERIVED-TABLE slots (`landDerivedTable` mints a provider under an act's own name; a refresh drops that parent's tables and every table cut from those, reported as `derivedLost`); `lintData` judges keys and relations against the engine; `lint()` judges every layer against its own table's columns; `lintFrames()` reports the frame's own advice (`frameLint`) per view |
| `declaredTable.ts` | the LANDING judged against the DECLARATION — `notTheDeclaredTable` (the verdict and its one sentence) and `unlandedProvider`, the provider that refuses every read of a table whose bytes were not this table |
| `growing.ts` | the SECOND landing judged against the DECLARATION, for a source that declared `arrival: 'growing'` — `prefixOf` (one key and one digest per landed row, all that is held between readings) and `notGrowing` (the three ways a re-reading can fail the claim "it only ever appends", each its own sentence, refused `not-growing` with the rows in place untouched). Why the claim has to be checked rather than trusted: `../source/README.md`, "How the data ARRIVES" |
| `wasmBackend.ts` | this build's ONE SQL backend: a def's bytes (`rows`, `csv`, or the rows a carrier decoded) landed in one connection opened at most once — with a sentence for each way a landing fails, and never a throw past the door |
| `revision.ts` | the definition's revision, named once at build: `r-sha256:<64 hex>`, the content name of kind `revision` of `canonicalDefinitionText` (`../name/`, rule 8); a 3.x revision (`r-<8 hex>`) is recognised only so the doors that read a stored one can refuse it in words |
| `features.ts` | `defFeatures` — the feature card of a BUILT dashboard, read off the build so a demo's tags cannot drift |
| `series.ts` | the long-form series contract |
| `recordIds.ts` | the id counters |

For a growing table, refresh compares the previously landed rows in order. For example, a reading with `{ unit: "mm", samples: [2, 4] }` can put `samples` first and still append a row. Changing the samples to `[4, 2]` refuses the refresh and leaves the landed rows in place. An omitted field and a field set to `undefined` count as absent. An explicit `null`, `NaN` and either infinity are distinct values.

This comparison covers only the rows that have landed. The source supplies their keys and chooses the order of future rows.

## The revision (4.0.0)

For a source-backed table, the revision covers only its declaration, including its carrier and locator. Rows returned by the adapter never enter the definition revision. A host can rebuild the same declaration after the rows change and see the new source version under the same revision. [Host adapter example](../source/README.md#a-host-owned-carrier)

`dashboard.revision` is `r-sha256:<64 lowercase hex>`: the SHA-256 content name, kind `revision`, of the definition's canonical text (`../name/README.md`, rule 8), made once by `buildDashboard` and `buildDashboardAsync` before any source is read. Two definitions share a revision exactly when they differ only in the ways the one list in `../name/README.md` ("Which different values share a text", (a) to (h)) names: among them key order, `-0` and `0`, a key holding `undefined` and no key, a hole and `null`, a `Date` and its ISO string, an analysis function's body and other properties under one name (the stated limit), and how inline bytes are held; every other difference gives two revisions. One step both builders take (`./seal.ts · sealDefinition`) names the def and then freezes it, synchronously, before anything is opened or awaited, so the revision is computed over exactly the def the dashboard holds and the frozen declaration stays in place across adapter waits. Inline byte storage can still be edited by its owner, so the asynchronous builder verifies its landing at return. The walk goes first, so every value with no canonical text (a throwing getter, a proxy whose trap throws, nesting past 10,000 levels…) is refused in words before anything is frozen, and that sentence's advice can be followed on the same object; a value whose freeze still throws is refused in the same words, naming the path. A def refused after the seal (a source that cannot be read, an inline resource whose `at` does not match its format, the sync builder's "build it with buildDashboardAsync") is frozen, and its sentence says so where it asks for a change. A definition with no canonical text (a `Map`, a class instance, a bigint, a cycle, bytes that are not a `Uint8Array`, inline content past the canonical ceiling) is refused at build as one `DashboardDefError` problem whose sentence names the path. 3.x wrote `r-<8 hex>`, a 32-bit check over `stableJson`; `isEarlierRevision` recognises that form so every door that reads a stored revision (a checkpoint, a path-origin pointer, the join door, the delta door) refuses it with a sentence saying 3.x wrote it, and never compares it with a revision of this version. Tested in `./revision.test.ts`.

A numeric y channel can declare `target: { value: 80, label: 'Goal' }` or
`target: { range: [65, 80], label: 'Operating range' }` in its frame entry.
The label names the reference for readers. An independent target names its
axis with `layerId`. A shared one is drawn once. The fold retains the data extent. The renderer includes valid reference values in an
automatic y axis and keeps declared bounds fixed. See the UI contract's “A reference on the y axis”.

The definition and frame renderers use `yTargetOwner` to check a y target and
choose the layer that paints it. For example, a shared target omits `layerId`;
on independent y scales a target names the layer whose scale it uses.

## A column name is any text

The def's maps keyed by column names are read by the reading law (a name `Object.prototype` also carries counts only when the map owns it): the types an aggregate's group columns keep (`builtinAnalyses.ts`, a map with no prototype), a landed column's def entry, a growing source's key cell (`growing.ts`). See `../data/README.md`, "A column name is any text".

## Faceted point views

An encoding surface can declare `facet: { field, columns?, scales? }` to seed the current facet binding. Each axis in `scales` can be shared (the default) or independent. The stock point grid uses one selection origin for the view. [Grid mounting, group reads and limits](https://github.com/footprintjs/vizfootprint/blob/v11.9.0/ui/src/facets/README.md)
