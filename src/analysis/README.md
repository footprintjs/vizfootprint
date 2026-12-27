# analysis — declared analyses, and the one a person writes

An analysis is DECLARED and executed as a footprintjs flowchart, and its output re-enters the data space through one of four existing rails (`columns`, `geometry`, `scalar`, `table`) — never a row-id list, never a new dispatch verb. `defineAnalysis` is the door. What makes a calculation is in [`../calculations/`](../calculations/README.md): four that a developer gets for free (`statistics/`), the one a person writes (`formula/`), and the two that read a second table (`layout/`, `bringOver/`). This folder holds what they share with the core: what an analysis answers (`types/`), the arithmetic (`stats.ts`), the formula's parser, the judge of `bringOver` and the layouts of a network.

Six of the seven are code a DEVELOPER wrote. The seventh is a sentence a PERSON typed, and that difference is what the next section is about.

A page that calculates nothing does not download footprintjs: the first calculation loads it. [The engine's guide](../calculations/engine/README.md) says what an app notices of that, and how a file of the core keeps it so.

## Three outcomes, distinct

Every analysis finishes in one of three ways, and `AnalysisResult` (`types.ts`) says which without a reader guessing it from a field that happens to be missing:

- **It landed** — `{ ok: true, output }`. An EMPTY output is this: a table of zero rows, a column of nothing but absences. Zero rows is an honest answer, never a failed one.
- **It read the rows and has nothing honest to report as a fit or a test** — `{ ok: false, reason: 'degenerate-fit', fitDegenerate: true, n, missing? }` (R14). The act ran and the rows were read. `missing` says what is absent: `'fit'`, the arithmetic would have had to fabricate a number (fewer than two nodes to lay out, a line through one point, a column that never varies); `'p-value'`, the fit was computed (a correlation's r) but no p-value exists for it, so the pair is **not tested**. A result that does not say means the fit. (A reason of its own for "not tested" changes a public union and waits for the next major.)
- **It could not read the rows at all** — `{ ok: false, reason: 'unavailable', rejection }`. The table's engine refused the read (a stub engine, a source that is not there), so nothing was computed and nothing lands. It carries the engine's own `DataProviderRejection` verbatim; the session files it as `derive-source-refused`.

The third arm exists because the second was once made to stand in for it: a refused read reported as a degenerate fit with `n: 0` told a person their data had no fit when it had never been read. Code that branches on `ok` alone still holds; code that reads `n` or `fitDegenerate` narrows on `reason` first.

```ts
const result: AnalysisResult = {
  ok: false,
  reason: 'unavailable',
  rejection: { ok: false, engine: 'wasm', operation: 'evaluate', reason: 'not-implemented', detail: 'the wasm engine is a stub in this build' },
};
```

## A correlation's p: the exact t test, and "no p" when there is none

`correlationAnalysis` judges its r by default with `correlationPValue(r, n)` (`../calculations/statistics/tdist.ts`): the exact two-sided p from Student's t on n − 2 degrees of freedom — ln Γ, the regularised incomplete beta by continued fraction, the tail. It is deterministic and has no dependency. It is valid from 3 rows; r = 0.9796 over 3 rows is p ≈ 0.129.

Where no p exists it answers `undefined`, never a number standing in for one: fewer than three rows (two points always lie on a line), an r that is not finite, |r| above 1. The correlation is then **not tested**: the run returns `degenerate-fit` with its n and `missing: 'p-value'` (a sentence for a person says "not tested: no p-value exists for this pair", never "no r computed"), no `HypothesisRecord` is emitted, and the false-discovery procedure neither counts it nor rejects it. A caller's own judge may answer `undefined` the same way, which is how a host writes a minimum-rows policy:

```ts
const atLeast = (minRows: number) => (r: number, n: number) => (n < minRows ? undefined : correlationPValue(r, n));
correlationAnalysis({ x: 'price', y: 'rating', pValue: atLeast(10) });
```

A perfect line over three or more rows is p = 0 exactly; a reader prints it with `formatPValue` (`vizfootprint/session`) as "p < 0.0001", never "p = 0". `pearson` keeps r inside [−1, 1], because rounding put about one exact line in four at 1.0000000000000002.

`normalApproxPValue` stays exported, but no default uses it: it is a large-sample approximation, wrong by orders of magnitude at small n (about 0.000001 for that 3-row r). Where no p exists it returns 1, the answer that claims nothing.

## The `table` channel: where an act's rows LAND

Three of the four rails land in something that already exists — `columns` writes onto the table the act read, `geometry` and `scalar` stay inside the answer, where a chart and a caption read them. The `table` channel is the one that needs somewhere to PUT a table, and there are exactly two doors, which answer different questions. Neither is in this folder: an analysis produces rows, and where they land is the dashboard's to say.

```ts
readOutput: () => ({ ok: true, output: { as: 'table', name: 'ties', schema: { source: 'string', target: 'string' }, rows } });
```

- **MINTED** — the `aggregate` record. The library names the table, keys it by the one group column and mints its relation back to the parent from the grouping. Nothing is declared, and nothing CAN be: *a record that could name its own relation could name one nobody declared* ([`../data/README.md`](../data/README.md), "A derived TABLE belongs to the act that made it").
- **DECLARED and FILLED** — `data: { edges: { filledBy: 'buildEdges', columns, key } }` ([`../def/README.md`](../def/README.md), "A table filled by an act"). The def names the table, its columns, its key, its absence vocabulary and its relations; the act supplies ROWS and nothing else. Any declared analysis whose channel is `table` can fill one, including one written for nobody in particular: the answer's own `name` is ignored, so an act does not have to know the declared table's name. The `schema` on the answer is not judged either — it is optional, so judging it would give two acts landing byte-identical rows two different verdicts; what IS judged is the rows' own columns against the declaration, by the guard a carrier's bytes are judged by.

For an act that fills a declared table, `AnalysisDef.produces` is read at the DEF door, before anything is built — so an analysis on another channel is refused there rather than filling nothing quietly. An analysis fills at most one table, and an `aggregate` fills none: it mints its own.

## The `columns` channel: an act declares what it LANDS

A declared table's column says what it IS — a role, a scale, a label, a unit ([`../def/README.md`](../def/README.md), "What a column is"). An act's landed column used to say only its `type`, so its role and its scale were read off that type downstream. For most columns that reading is right: a distance, a score and an area are magnitudes, and `scaleOfType('number')` says `continuous`, which is true.

**A rank is not a magnitude.** Rank 6 is not six times rank 1 — it is a PLACE — and it lands as an integer like any other. So a column of ranks was read `continuous`, and every channel that takes a column with distinct values refused it *by name*:

```
a residue is coloured by looking its value up in a palette, so the structure view's colour takes
a column with distinct values (hotspot_rank is not one)
```

The two repairs available were both wrong in the same way: a hand-written `ColumnDecl` in the DEFINITION, about a column the definition does not own, or a widened house rule that would let a real magnitude onto a palette. That declaration was written three times in two days, in three consumers, and each time it was the *def* saying what the *act* knew.

So an act says it:

```ts
readOutput: () => ({
  ok: true,
  output: {
    as: 'columns',
    table: 'residues',
    columns: {
      // rank 6 is not six times rank 1 — a PLACE, so a bucket, which is also what lets a
      // palette channel take it
      hotspot_rank: { type: 'int', role: 'dimension', scale: 'discrete', label: 'the place a model gave this residue among the hot spots it ranked' },
      // says nothing, and is read exactly as it always was: number → continuous
      interface_separation: { type: 'float' },
    },
  },
});
```

`type` stays required and is unchanged — the shape vocabulary (`OutputColumnType`) is not this question, and it is deliberately **not a facet**: the values have landed and the store has read them, so what a chart sees is the store's type. The words that DO travel are `ColumnMeaning` (`../data/types.ts`), which is the same vocabulary a def states, by construction rather than by agreement — `ColumnDecl` and `OutputColumn` are both that interface plus a `type` field, and `type` is the one place they differ, because a def states a `ColumnType` and may omit it while an act states its own finer one and must.

**Everything but `type` is optional and ABSENT rather than defaulted.** An act that says nothing has claimed nothing, and is read exactly as it was before this existed — no registry row changes, no facet changes. A default here would be the library guessing, which is the thing the declaration exists to stop. And nothing new is inferred in either direction: a role is never derived from a type.

### One column, one owner

A def can declare a column an act also lands — that is precisely what the three consumers did. One of them must own it, and the answer is a rule rather than a merge:

**The act owns a column it lands.** When an act declares any of the vocabulary words, that declaration is the WHOLE declaration for that column: the def's `columns` entry for that name is not read for a role, a scale, a label, a unit or a type. You cannot take the role from the act and the label from the def. When the act says nothing, there is nothing to own and the def's entry applies exactly as it always did.

Why the act. A def's `columns` map is what the caller states about the table's OWN columns — the map. A landed column is the TRACE: it exists only because an act made it, at a commit, on a branch ([`../data/README.md`](../data/README.md)). The landing door already rules the mirror half of this — *a computed column may not take a declared column's name*, because the map is not the trace's to edit — and this is the same law facing the other way. It is also the only rule that can be right per landing: two acts on two branches land one logical name with two meanings, and a def has one entry for that name, so a def that won would govern a branch it never saw.

And two authorities over one name is **refused by name**, at the same door, before a value moves — not resolved silently, because a declaration nothing reads is one waiting to be believed:

```
analysis "hotspots" lands column "hotspot_rank" on table "residues" declares what it lands, and
the definition declares "hotspot_rank" too — a column has ONE owner and the act owns the one it
lands, so this column was not written. Delete the definition's entry for "hotspot_rank", or take
the declaration off the act.
```

That column alone does not land; the act's other columns still get their turn (an act with no other column is refused, and leaves no step), and the gap carries the analysis's own taxonomy (`derive-invalid` for a declared column, `guard-failed` otherwise). A declaration the vocabulary does not admit is refused at the same door and in the same shape:

```
analysis "hotspots" lands column "hotspot_rank" on table "residues" declares scale "ordinal" — a
scale is one of discrete, continuous
```

### Where it is read

The act's word is stored beside the act that said it (`DerivedColumn.landed`, `../data/derivedColumns.ts`) and travels with the column out of the one door that can say which act a logical name is at this cursor (`../session/session.ts` · `effectiveColumnsOf`). Every reader downstream — the rebind judge, `whats_here`, the prose basis — keeps the signature it had, because a `ColumnInfo` is a `ResolvedColumn` that says nothing.

### What this is NOT

It is not the aggregate's capability generalised, and the difference is worth naming. An aggregate already declares what it will land — `mintedTables` (`../def/builtinAnalyses.ts`) computes the NAMES and TYPES of the table its act mints, from its own `groupBy` and `measures`, and the def door judges a binding against them before the act runs. But it declares **types only**: `declaredFacet` (`../def/layers.ts`) says so out loud — *it carries no `ColumnDecl` — no role, no scale, no unit — because there is none to carry*. That sentence is now false only in the sense that there is somewhere for one to come from; the aggregate still declares none, and this packet did not give it one. When it does, it uses `ColumnMeaning`, which is why that type lives in the data layer rather than in this folder.

## The formula: a derived column, as data

```ts
analyses: { rate: { builtin: 'formula', expression: 'cases / population * 1000', name: 'rate' } }
```

`formulaAnalysis` (`../calculations/formula/`) is `produces: 'columns'`, run row-wise over the table it reads, landing one column at the act's own slot through the same path `clusteringAnalysis` uses. There is no second column-writing path and no new node type: a formula column IS a derived column, and everything [`../data/README.md`](../data/README.md) says about one — the per-act slot, the branch resolution, the retention policy, the refusal to take a source column's name — is true of it unchanged.

What is new is the evaluator, and it had to be new: **nothing in this library could evaluate an expression, and nothing in it may be allowed to.**

### Why there is a hand-written parser and never an `eval`

`eval`, `new Function` and a prototype walk are all ways of running a person's text as a PROGRAM. The text on this door is not a program. It is arithmetic over the columns of one table, and the grammar below is the whole of what may be said:

```
expression := term (('+' | '-') term)*
term       := unary (('*' | '/') unary)*
unary      := '-' unary | primary
primary    := number | column | call | '(' expression ')'
call       := function '(' expression (',' expression)* ')'
column     := identifier | '"' any name '"'
```

A tokenizer, a precedence parser to an AST, and a walker over one row. No strings, no comparisons, no assignment, no property access, no calls but the five below. `parseFormula(text)` is total over any string: it answers with the tree and the columns the tree reads, or with one sentence — never a throw, and never a half-parsed tree.

- **Numbers** are `12`, `12.5`, `.5`. There is no exponent form: `1e3` is a number followed by a name, and reads as one.
- **Columns** are bare identifiers (`cases`, `ytd_2024`, `_raw`) or, for a name with a space or a symbol in it, the same name in double quotes: `"the count" / "total cases"`. A column genuinely called `abs` is `"abs"`.
- **Functions** are `abs(x)`, `log(x)` (natural), `round(x)`, `min(a, b, …)` and `max(a, b, …)`. Five, closed. Nothing that reads a file, a URL, a date or another row.
- **Unary minus** only. A leading `+` is not in the grammar.

### A silence stays a silence

One rule covers every arithmetic edge, and it is the rule the rest of this library already keeps — an absence is not a number and must not become one:

> **A step that cannot produce a finite number produces `null`, and `null` spreads through everything above it.**

So a division by zero is `null`, never `Infinity`. A row whose column is empty, or text, or a date, is `null` for that row, never `0`. `log(0)` is `null`, never `-Infinity`, and an overflow is `null`, never `Infinity`. A column of silences reads as a column of silences, and a chart drawn over it shows a gap rather than a floor.

### Every refusal, and where it happens

**At parse** — before an analysis is built, and therefore before a row is touched. Each names the token and its position, counted from 1 the way a person counts what they typed:

| what was written | the sentence |
|---|---|
| `cases % 2` | `the formula has no rule for "%" at position 7` |
| `` (empty) | `the formula is empty — write an expression over this table's number columns` |
| `1.2.3` | `"1.2." at position 1 is not a number — a number has one decimal point` |
| `1 + "the count` | `the column name opened with " at position 5 is never closed` |
| `"" + 1` | `the empty name at position 1 is not a column` |
| `cases +` | `the formula stops at position 8 — something is missing at the end` |
| `cases 2` | `"2" at position 7 is not part of the formula` |
| `* 2` | `"*" at position 1 is not where a value can go` |
| `(1 + 2` | `the "(" at position 1 is never closed` |
| `sqrt(9)` | `there is no function named "sqrt" at position 1 — the formula knows abs, log, max, min, round` |
| `abs + 1` | `"abs" at position 1 is a function and needs its arguments in ( )` |
| `abs(1, 2)` | `"abs" at position 1 takes one argument, and it was given 2` |
| `min(1)` | `"min" at position 1 takes two or more arguments, and it was given 1` |
| `abs(1` | `the arguments of "abs" at position 1 are never closed` |

A record's expression is parsed by the def door as part of validating the record (`validateBuiltinAnalysis`), so a mistyped formula in a definition is a sentence beside every other refusal that def collects — not a stack trace from a factory. `formulaAnalysis` called directly throws `FormulaError` for the same reason at the same moment.

**At declaration** — the columns, judged against the table the analysis will read, with nothing moved yet. This is `AnalysisDef.judgeTable`, a general hook the session asks of any analysis that carries one, and the formula is its first and only user:

```
the formula "cases / deaths" reads "deaths", which table "data" does not have — the numbers it may read are cases, people
the formula "cases / region" reads "region", which table "data" holds as string — a formula reads numbers
```

Its twin is `AnalysisDef.judgeRelated`, for an analysis that `reads` other tables. It is asked at the same moment, once for each of them, with that table's name and columns, and it answers in the same way: one sentence per problem. A `rollup` judges its measures there.

```ts
judgeRelated: (table, columns) => (columns.length === 0 || columns.some(({ name }) => name === 'days') ? [] : [`table "${table}" has no column "days"`]),
```

A table without rows may show no columns. The names its definition declares then stand in, each without a `type`, and the list is empty when it declares none.

The type rule is the ENGINE'S — `ColumnInfo.type`, the same `TypeTally` `describeTable` and the memory provider settle on — so a column this refuses is a column the dashboard also calls text. There is no second sniffer. The columns are the ones visible AT THE CURSOR, which is why a formula over a column an earlier act derived is judged against what that act actually left there, and is allowed.

A refusal here is an ordinary `guard-failed` gap and **the act does not happen**: no commit, no column, no fold moved. That is law 1 of [`../session/README.md`](../session/README.md), and it is why the judge runs before the input is even read.

**After the run, before the commit** — the output name against the table's DECLARED columns. Nothing new: this is the existing law in [`../data/README.md`](../data/README.md). A formula whose column is called `price` on a table that declares `price` has nothing else to leave behind, so the act is refused: no commit, and the sentence *"a computed column may not take a source column's name"*.

**Over another table** — a formula declared on `plots` and run with `{ table: 'fields' }` lands on `plots` by row KEY, never by position: each value goes to the row with the key it was computed for, and a table with no key (or a key on two rows) refuses the act before it lands. This is the session's law for every columns analysis, not the formula's ([`../session/README.md`](../session/README.md), "A column computed over one table lands on another only by row key").

### What the chart is handed, and why it is columns

`toRunInput` folds out — in one walk — only the columns the expression names, and hands the chart those arrays plus the row count. Not the rows.

That is smaller and faster than the whole table, but the reason it is written that way is correctness: **a value handed to the engine is committed, and a committed value is frozen.** Handing over the provider's own row objects would freeze the table itself, and the next analysis to materialize a column into a row-layout store would find the rows unextensible. Fresh arrays of the cells are ours to give.

The two keys the chart uses beside the column's own (`"<name> input"` and `"<name> loaded"`) are DERIVED from the column name and strictly longer than it, so no column name can collide with them — footprintjs guards an input key as readonly and throws on a colliding write, and the final committed key here has to *be* the column's name, because that is the key `writeColumns` reads the values back off.

### Replay

A formula replays like any other act, which is the point of building it this way: the replay re-performs it at its own position over the table it read, and its column lands in the slot its own commit id names. Two branches that computed the same column name keep their own numbers on both sides.

And it replays **from the log alone**. The commit's value slot carries `{ id, table, def }` — the record the analysis was built from — because a record is data and there was never a reason for a commit to be an incomplete record of its own act. So a formula declared at runtime, through the desk's *add a column*, replays into a session that declares nothing, on a page that brings `formula`:

```ts
const fresh = buildDashboard(defWithNoAnalyses, { analyses: [formula] }).createSession();
await fresh.replay(JSON.stringify(source.log.records));   // { ok: true, reran: 1, filed: 0 }
```

A MODULE cannot ride — a function is not data — so an analysis a developer wrote still has to be declared on the replaying session, and a log holding one files the ordinary `needs-analysis-kind` gap with the column honestly absent. That line is not about the formula; it is about what can be written down. See [`../session/README.md`](../session/README.md), law 6.

## An analysis may read a RELATED table

Some analyses cannot be computed from one table. A stress layout on `nodes` needs the `edges`; a pull per node is the weight of the ties touching it, and the weights are on the other table. `reads` names those tables, and the rest follows one law:

**A declared relation is the permission, and there is no other way across.**

```ts
defineAnalysis<readonly Row[], ColumnsOutput>({
  id: 'pull',
  kind: 'transform',
  produces: 'columns',
  inputs: [{ column: 'id', role: 'identifier' }],       // ← the column rows are IDENTIFIED by, not grouped by
  reads: ['edges'],                                    // ← the table BESIDE the one it runs over
  build: …,
  toRunInput: (rows, related) => ({                    // ← the rows arrive here, keyed by table name
    ids: rows.map((r) => String(r['id'])),
    ties: related['edges']!.map((e) => ({ s: String(e['source']), t: String(e['target']), w: Number(e['weight']) })),
  }),
  readOutput: () => ({ ok: true, output: { as: 'columns', table: 'nodes', columns: { pull: { type: 'int' } } } }),
});
```

```ts
await session.declareAnalysis('pull');                 // relations: edges.source → nodes.id, edges.target → nodes.id
// pull = [5, 6, 1] — a column `nodes` alone could not have produced
```

Without that relation the act does not happen, and the sentence says what to declare:

```
analysis "pull" reads table "edges", which no declared relation joins to "nodes" — declare the relation first
analysis "pull" reads table "ghost", which is not a declared data table — the tables are nodes, edges
```

Four things about the rows that arrive, all of them the same rules the OWN table has been read under all along — the two tables go through one path (`resolveAnalysisInput`), which is why the replay arm needed nothing new:

- **At the cursor.** A column an earlier act derived on the related table is there, under its logical name — so an analysis reading `weight2` reads what the act that made it actually left there, on this branch.
- **Under that table's own clauses.** A brush on the edges layer changes what a layout over them sees, and `why()` names that brush as an `input-selection` of the column it produced — a related table read under a selection really is a causal input, and the provenance would lie if it did not say so. The own table is still read WHOLE for a columns analysis (its values must align to the row order), so a brush on IT is still not an input.
- **Detached.** The rows are copies, because they go to footprintjs as a run input and footprintjs freezes what it is given.
- **All or nothing.** A backend that refuses a related table stops the act with a `needs-backend-data` gap (`related table "edges": the edge store is offline`). Half an input is not an input.

The last one is a law about the ACT, so it holds one layer down too, where the caller is not a session:

```ts
await pull.run(nodeRows);                              // no { related } for a def that declared one
// vizfootprint: analysis "pull" reads "edges" beside its own table, and this run was handed no rows
// to read there — "reads" is a promise the caller resolves
```

`run` keeps both halves of that promise. A declared table nobody handed over refuses by name rather than laying out an edgeless graph and calling it a success — which is what makes the `!` in the example above safe, and what lets a builtin write `related['edges'] ?? []` and mean an EMPTY table, never a missing one. A table the def never named is dropped rather than forwarded: the permission the door granted was for the declared names.

`readOutput` is unchanged, and so is everything downstream: an analysis still writes ONE table's columns, still at its own slot, still replayable. Reading is where a second table enters; writing is not.

## The layout: a position is data

```ts
analyses: { map: { builtin: 'layout', algo: 'stress', table: 'nodes', edges: 'edges' } }
```

```ts
await session.declareAnalysis('map');   // relations: edges.source → nodes.id, edges.target → nodes.id
// x = [ -1.87, 0.42, … ]  y = [ 0.11, -2.03, … ]  — two derived columns on `nodes`, at this act's slot
```

`layoutAnalysis` (`../calculations/layout/analysis.ts`) is `produces: 'columns'` and `reads: ['edges']`. It writes `x` and `y` back through the same derived-column path a formula uses, which means every word of [`../data/README.md`](../data/README.md) about a derived column is true of a position: the per-act slot, the branch resolution, the refusal to take a source column's name.

**The law: a position not on the trace is a position a replay cannot promise.** That is the whole reason the layout is an analysis instead of a step inside a renderer. A renderer that computed positions would draw a picture no log could reproduce, and every later act — a brush over a region of the picture, a second layout that starts from this one — would rest on numbers nobody wrote down.

A network that is only looked at and pressed can still lay itself out: [`autoLayout`](../../ui/src/charts/VizNetwork/README.md#boxes-on-a-map-the-chart-lays-out) runs one of the three below for the drawing. Those places are pixels on a screen. No act, no column and no other view can name them.

### Three layouts, one example each

`algo` names the layout. The examples lay out one small bakery: flour and water make dough, dough makes bread. [Run all three](../../examples/network-layouts.mjs).

**`layered` reads from top to bottom.** Every edge goes down, except one that closes a circle. An edge that passes a layer has room kept for it there, and separate pieces stand beside and under each other. Only the nodes are recorded, so a line drawn straight can still run behind a node.

```ts
{ builtin: 'layout', algo: 'layered', table: 'items', key: 'item', edges: 'steps', width: 100, height: 40 }
// flour [50, -20]  water [198, -20]
//        dough [124, -140]
//        bread [124, -260]
```

**`grid` is rows and columns.** Name the column of the node table that holds each node's row number, and the one that holds its column number. They are whole numbers, row 0 is on top and gaps are kept. A node with nothing in them gets no position, and the chart says that it is not drawn. Name neither, and the nodes fill a block in row order.

```ts
{ builtin: 'layout', algo: 'grid', table: 'items', key: 'item', edges: 'steps', row: 'shelf', column: 'slot', width: 100, height: 40 }
// flour [50, -20]  water [198, -20]      shelf 0
// dough [50, -108]                       shelf 1
```

**`stress` places by distance.** Two nodes stand about as far apart as the number of edges between them. It knows no direction and no box, and one edge is one unit.

```ts
{ builtin: 'layout', algo: 'stress', table: 'items', key: 'item', edges: 'steps', seed: 7 }
```

**Sizes are declared, never measured.** `layered` and `grid` take one `width` and `height` for every node, 128 by 48 if you name none. A position is the middle of that box, in the same unit, so a chart that draws the boxes one to one shows no overlap. A chart that fits the map into its frame scales both. A larger `y` is drawn higher up, so the first layer and row 0 have the largest.

**Edges run the way the relations declare.** With `end: 'source'` and `end: 'target'` on the two relations ([law 8](../def/README.md#relations--the-edges-between-tables)), `from` and `to` need no second mention, and naming them the other way round is refused. With no direction declared, an edge runs from the `from` column to the `to` column of its own row.

**Give each layout its own two columns.** `stress` leaves a node where it already is, so a `stress` into the columns `layered` just filled moves nothing. Name a pair for each, and bind the pair you want on the view:

```ts
analyses: {
  recipe:   { ...layout, algo: 'layered', xColumn: 'recipe_x', yColumn: 'recipe_y' },
  nearness: { ...layout, algo: 'stress',  xColumn: 'near_x',   yColumn: 'near_y' },
}
```

**Two readers of the edges.** `stress` matches an edge to a node by the key's text, so `1` finds `"1"`. Every position it ever recorded rests on that, so it stays. `layered` and `grid` read the tables through [`../network`](../network/README.md), where those are two keys. Edges that name a node by another type are refused with a sentence, because the map would be missing them. Dates in two engines are such a pair: DuckDB hands a date over as text, `2026-03-01` from a `DATE` column and `2026-03-01T00:00:00.000Z` from a `TIMESTAMP`. With the edges there and the nodes in memory, write the node keys as that same text. Edges to nodes that are not in the table are left out and counted on the run, under `"<x column> <y column> omitted"`.

**What they refuse.** `layered` takes one step for each node and one for each layer an edge goes down, and refuses above 50,000 steps. The shapes that cost most near that limit took between 0.6 and 0.8 seconds ([the measurements](https://github.com/footprintjs/vizfootprint/blob/v11.10.0/bench/layout/layered-table.md)). Long edges fill it, not nodes: 100 nodes can reach it, and 12,000 in a line do not. `grid` refuses two nodes in one cell. An option of another layout, such as `seed` on `layered`, is refused by name.

The steps inside `layered` are in [`layout/layered/README.md`](layout/layered/README.md), and how a layout plugs in is in [`layout/README.md`](layout/README.md). The rest of this section is about `stress`.

### What it computes

Seeded SGD stress majorization (Zheng, Pawar & Goodman 2019), over exact unweighted hop distances, in three phases the bench measures separately:

1. **`adjacencyOf`** joins the two tables by key. Every edge row is USED or DROPPED and both are counted — an endpoint naming no node, or a self-loop, is a fact about the data, never a silent omission.
2. **`distancesOf`** runs a BFS from every node. A pair with no path between them takes `maxFinite + 1` — one hop beyond the graph's own diameter, so components sit apart without being flung to infinity.
3. **`place`** runs the seeded iterations: each pass walks every pair in an order the seed shuffles, with a learning rate decaying from the loosest pair's step to the tightest's. 30 passes unless the record says otherwise.

`makeRng` (`../fdr/rng.ts`) is the only randomness, and the seed is on the record: **the same seed and the same rows give byte-identical positions**, pinned by a test that runs the whole act twice and compares.

### The mental map

A re-layout that moves everything destroys the reader's map of the picture (Misue et al. 1995). So a node that already has a finite `x` and `y` **keeps them exactly**, and only a new node is placed — at the centroid of the neighbours that already have a position, or on the seeded ring when it has none.

A second layout act needs nothing new for this: the first act's `x` and `y` are ordinary derived columns, visible at the cursor under their logical names, so they arrive as columns of the rows the second act reads.

### What it refuses

Exact all-pairs is one `n × n` matrix, so there is a ceiling — `LAYOUT_NODE_CAP`, judged from the node count alone before a cell is allocated:

```
a stress layout needs exact all-pairs distances, which is one 5001 × 5001 matrix: this graph has 5001 nodes and the ceiling is 5000 — filter the nodes down, or lay the graph out in pieces
```

Fewer than two nodes is a degenerate fit (`precheck`, R14): the act lands nothing and says so, rather than fabricating a position for a graph that has no distances to fit.

What the cap costs, and what quality the iterations buy, are measured by [`../../bench/layout/`](https://github.com/footprintjs/vizfootprint/blob/v11.10.0/bench/layout/README.md) — whose acceptance was written before this file existed and holds it to the seam, the seed, the cap sentence and the anchoring. No number for either belongs on this page unless that bench generated it; the two below are quoted from [`../../bench/layout/layout-table.md`](https://github.com/footprintjs/vizfootprint/blob/v11.10.0/bench/layout/layout-table.md) and move when it is re-run.

**Why 5,000 and not 10,000.** At 1,000 nodes the matrix is 1.9 MiB and the whole act — flowchart, commit and column write included — takes 200.318 ms; at 10,000 the matrix is 190.7 MiB and `place` alone takes 24,087.936 ms. Ten times the nodes cost a hundred times the memory and roughly a hundred and thirty times the placement, which is what a quadratic looks like from the outside, and 24 seconds is past anything a person waits through for one act. 5,000 sits between them at a 47.7 MiB matrix, which is why the refusal quotes it. Above the cap the honest move is to filter the nodes down, or lay the graph out in pieces — which is what the sentence says.

The matrix is a `Uint16Array`, so those bytes are array-buffer memory and not JS heap: at 10,000 nodes the bench reads 381.6 MiB of array buffers against 26.4 MiB of heap. A page that quoted the heap figure would be saying the matrix is nearly free.

## Bring a related table's columns over

```ts
relations: [
  { from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' } },
  { from: { table: 'edges', column: 'target' }, to: { table: 'nodes', column: 'id' } },
],
analyses: { ends: { builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['x', 'y'] } }
```

```ts
await session.declareAnalysis('map',  { table: 'nodes' });   // the layout writes x and y onto the nodes
await session.declareAnalysis('ends', { table: 'edges' });   // this carries them across BOTH ties
// edges now hold source_x, source_y, target_x, target_y — an edge mark reads its own row and looks nothing up
```

`bringOverAnalysis` (`../calculations/bringOver/`) is `produces: 'columns'` and `reads: [from]`. It writes one derived column per **join × fetched name**, spelled `<relationColumn>_<column>`, onto the table that holds the pointing columns.

**The law: the relation is the permission AND the join.** Which columns this produces is never typed in — the record names the two tables and WHAT to fetch, and the ties are read off the DECLARED relations pointing from `table` at `from` (`../def/README.md`, law 6). `edges.source → nodes.id` is what makes `source_x` exist. A record that could name its own join could name one nobody declared, and the relation would stop being the permission.

This is a **general door**, not a network feature: a sales table brings its customer's `region` over the same way, and nothing in the file knows what a node is.

### What it refuses

| the problem | the sentence |
|---|---|
| nothing points that way | `analysis "ends" brings x, y over from "nodes", but no declared relation points from "edges" at "nodes" — declare the relation first` |
| declared on another table | `analysis "ends" writes onto table "edges", but this act reads table "cells" — declare it on "edges"` |
| a tie on a column this table lacks | `analysis "ends" follows column "target", which table "edges" does not have — the columns are source, weight` |
| the fetched column is not over there | `analysis "ends" brings y over from "nodes", which has no such column — compute it there first` |
| the key names two rows over there | `analysis "bring:cells:population" brings columns over from "population" by its key "jurisdiction", which is not unique — "Texas" names 2 rows there; a key that names two rows names neither, so bring the columns over from a table that holds one row per "jurisdiction"` |

The first three are `judgeTable`, so nothing moves and the session files an ordinary `guard-failed` gap. The last two are raised at run time — no hook this library has can see the related table's rows — and still before the commit, so the act does not happen either way. A produced name landing on a DECLARED source column is judged where that law already lives, in the session's `writeColumns`: it is the only judge that can tell a declared column from one an earlier act derived, which is what lets this analysis be re-run over its own output.

### The counters

A row whose endpoint names nothing in the related table gets `null` — and is COUNTED. The counters ride the analysis's own committed state, one entry per join column, in [`../data/fold.ts`](../data/fold.ts)'s shape:

```ts
{ source: { total: 2, counted: 2, skipped: 0 }, target: { total: 2, counted: 1, skipped: 1 } }
```

A silent null is a lie about how many rows the answer really covers. An EMPTY related table is not a refusal but honest emptiness: every row skipped, nothing invented.

**A key that names two rows names neither.** This is the door a derived column reaches a second table through — `../derive/` has no `lookup` op, and law 12 of [`../derive/README.md`](../derive/README.md) says why — so it owes the lookup's honesty. A repeated key is REFUSED at the door, before the commit, quoting the value that repeats: whichever row an engine returned first would be a number that is right by accident. (The pure fold `bringOverColumns` still breaks a tie first-row-wins, so a caller who assembled the work by hand gets a total function; the declared act cannot get there.) A related row whose key is ABSENT is not a repeat and is not refused — it names no identity, so it is honestly unreachable rather than ambiguous.

## Roll another table's rows up onto each row

The other way across a relation. Many loans point at one book, so what comes back to the book is a measure over them:

```ts
relations: [{ from: { table: 'loans', column: 'book' }, to: { table: 'books', column: 'id' } }],
analyses: {
  lent: {
    builtin: 'rollup',
    table: 'books',                                                             // gets the columns
    from: 'loans',                                                              // holds the rows that point at it
    measures: [
      { as: 'loans', expr: { op: 'count', args: [{ col: 'book' }] } },
      { as: 'days', expr: { op: 'sum', args: [{ col: 'days' }] } },
    ],
  },
}
```

```ts
await session.declareAnalysis('lent');
// every book now holds `loans` and `days`; a book nobody took holds 0 and nothing
```

[Run it](../../examples/roll-up.mjs). The measures are written, judged and refused as an `aggregate`'s are ([law 13](../derive/README.md)). A `where` keeps some rows of `from`, also as in an aggregate, and `ops` may be left out while there is one version of it. A count is 0 where nothing points, and a sum, a mean, a smallest and a largest are then absent.

**The names.** A column is called what its measure is called, always.

**Which relation.** A rollup follows one. Where several point from `from` at `table`, `by` says which, by the column that points. Two rollups then give two answers, under the names you choose:

```ts
relations: [
  { from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' } },
  { from: { table: 'edges', column: 'target' }, to: { table: 'nodes', column: 'id' } },
],
analyses: {
  out: { builtin: 'rollup', table: 'nodes', from: 'edges', by: 'source', measures: [{ as: 'out', expr: { op: 'count', args: [{ col: 'source' }] } }] },
  in: { builtin: 'rollup', table: 'nodes', from: 'edges', by: 'target', measures: [{ as: 'in', expr: { op: 'count', args: [{ col: 'target' }] } }] },
}
```

`by` picks a declared relation and never makes one. Where only one points there it may be left out, and the act's commit records it all the same. A session saved today therefore replays the same after somebody declares a second relation.

**Which rows it reads.** Every row of `table`, and the rows of `from` that the filters on `from` leave. A filter on the loans changes the count, and `why()` names it. A filter on the books does not.

**The counters.** The answer carries `tied`, in the shape `bringOver` counts in. `skipped` are the rows of `from` that name no row here:

```ts
{ total: 4, counted: 3, skipped: 1 }
```

When the other table is loaded again, the columns stay as they were counted, and the act's commit names the version it read. Run the act again to count the new rows.

| the problem | the sentence |
|---|---|
| no relation joins the two tables | `analysis "lent" reads table "loans", which no declared relation joins to "books" — declare the relation first` |
| the relation points the other way | `analysis "lent" rolls "books" up onto "loans", but no declared relation points from "books" at "loans" — declare the relation first` |
| several relations, and no `by` | `analysis "lent" rolls "loans" up onto "books", and 2 declared relations point there; say which one to follow with by, one of "book", "next"` |
| `by` names a column none points from | `analysis "lent" rolls "loans" up onto "books" by "day", but no declared relation points there from that column; by may be one of "book", "next"` |
| a measure over a column `from` lacks | `measure "n": this column reads "pages", which table "loans" does not have — it has book, days` |
| the key names two rows here | `analysis "lent" rolls "loans" up onto "books", but its key "id" is not unique: the text "atlas" names 2 rows there; a key that names two rows names neither, so keep one row per "id"` |
| one key, two types | `analysis "lent" rolls "loans" up onto "books", but the two sides hold one key as two types: "loans.book" holds the text "1", and "books.id" holds the number 1; make the two columns one type` |

All but two are judged before a row is read. The two about keys need the rows. They throw while the act runs, before anything lands, as `bringOver`'s repeated key does. The two acts differ on the last one: `bringOver` compares keys as text and matches `1` with `"1"`, where a rollup refuses.

**A table without rows.** While `from` holds no rows, every count is 0. An op that does not exist, a wrong number of arguments and a reducer inside a reducer are refused all the same. A column name is too, where the definition declares `columns` for `from`. Where it does not, nobody can say what the columns are, so a misspelt name lands and is refused by the first act that finds a row. A column's type is judged only once there are rows. A table given as `rows: []` to DuckDB does not exist there, so the act is refused as a source that cannot be read (`derive-source-refused`).

A name that a declared column of `table` already has is refused where that law lives, in the session's `writeColumns`.

How it is built: [`../calculations/derived/rollup/README.md`](../calculations/derived/rollup/README.md).

## A column name is any text

Every built-in reads a cell by the reading law (a name `Object.prototype` also carries is a cell only when the row owns it) and writes the rows it lands with own cells (`../data/rowRecord.ts`), so `formula`, `groupBy`, `bringOver`, `layout` and `rank` read and write a column named `__proto__` or `constructor` like any other. A formula's function table is a `Map`: `constructor * 2` reads the column `constructor`, and `toString(v)` is refused as no function of the formula language.
