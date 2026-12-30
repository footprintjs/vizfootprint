# The calculations of the library, by name

A dashboard has the calculations that its page brings along, and no others.

```js
import { correlation, formula } from 'vizfootprint/calculations';

const dashboard = buildDashboard(def, { analyses: [correlation, formula] });
```

`buildDashboard`, `buildDashboardAsync` and `openSession` (as `{ build: { analyses } }`) take the list. A page that wants every one, such as one that opens definitions other people wrote, brings `allCalculations`. [A program that ships with the package](../../examples/bring-calculations.mjs) does it, and shows what a page without them says.

## Which pages need the line

- one with a chart of a computed column,
- one that opens a definition or a saved session with one of the twelve in it,
- one that calculates itself, with `declareAnalysis`,
- one with an assistant that may calculate. It is offered the ones that the page brought, by name.

A page that only shows, filters and links charts needs none. Studio's `Make` brings all twelve itself. Its `Desk` works over a session that your page opens: bring `formula` and `aggregate` there if it shows the Data workbook, for the two forms that add a column and cut a table. The host of a [dashboard join](../session/columnHistory/PUBLIC-JOIN.md) brings `groupBy`.

A record stays the data that it is, `{ builtin: 'formula', … }`. Definitions and sessions that were saved by an earlier version need no change, but for [an ordered history of a dashboard with an analysis in code](../../CHANGELOG.md).

## What happens without it

| Where the calculation is named | What the page is told |
| --- | --- |
| in the definition | It does not open. The sentence names the calculation and the line to write. |
| in an act of a person | The act is refused under `needs-analysis-kind`. Nothing lands. |
| in a call of an assistant | It was offered only what the page brought. A call with another one is refused, and nothing lands. |
| in the page's own call of `declareAnalysis` or `registerAnalysis`, as `def` | The call throws the sentence, as for any record it cannot take. Nothing lands. |
| in a saved session, at `replay` | It opens with every step. If the step made a column or a table, that is missing, and `gaps()` names it and says why, under `needs-analysis-kind`. There is no gap for any other answer, such as that of `groupBy`: opening a session never makes one again, with the calculation or without. A test keeps its p-value and its place in the error budget. |
| in an [ordered history](../session/orderedHistory/README.md) | It does not open if a column or a table would be missing, because it opens whole or not at all. |

## What is here

| Calculation | What it does |
| --- | --- |
| `formula` | one new number column from an expression that a person typed |
| `derive` | one new column from an expression as data, row by row or over a window of rows |
| `keyedColumn` | values that the page computed itself, joined to the rows by their key |
| `aggregate` | rows grouped and measured, as a table of their own |
| `rollup` | measures over the rows of another table that point at each row |
| `bringOver` | columns of the table that a relation points at |
| `layout` | a place for every node of a network |
| `clustering` | rows split into groups of about equal size |
| `groupBy` | the mean and the count for each group |
| `rank` | the first rows by one measure |
| `correlation` | how two number columns move together, with a p-value |
| `regression` | a straight line through two number columns |

Beside them, and at no other entry, are the names that a page uses to make or read a calculation itself: `defineAnalysis`, `traceOf`, `buildBuiltinAnalysis`, `correlationAnalysis` and the others like it, `parseFormula`, `BUILTIN_ANALYSES`, and the types of every record. The layouts that a network is drawn with (`layered`, `grid`, `networkMap`) are for charts, and stay in `vizfootprint/analysis`.

## An empty cell

An empty cell is nothing. It is not 0, and it is not a group.

- Where a **number** is asked for, a cell without one is empty: no value, a blank text, a text that is no number, an invalid date, a number that is not finite.
- Where a **group** is named, a cell without a value is empty: no value, an invalid date, a number that is not finite, and whatever is no text, number, date, `true` or `false`. A blank text is a text, so it names a group, as it does in `aggregate`.

| Calculation | A row with an empty cell |
| --- | --- |
| `correlation`, `regression` | counts only when both of its numbers are there. `minPoints` of a `regression` counts these rows too, and no others. |
| `clustering` | gets no group: its new cell is empty |
| `groupBy` | is in no group when the cell that names the group is empty. When only the measure is empty, the row still counts in `count`, and the mean is of the numbers that are there. A group without any number has the mean `null`. |

The run record of a `correlation`, a `regression` and a `groupBy` says under `leftOut` how many rows did not count. A line through points that all have the same `x` does not exist, and a column that never varies has no correlation: both answer `degenerate-fit`.

`viz.whats_here` says `ready` of an analysis when its columns are there and enough rows are selected. It counts the rows and does not read their cells, so a `regression` that is ready can still answer `degenerate-fit`, with the number of points it found as `n`.

## A calculation of your own

It does not go in this list, which takes the library's own and refuses anything else. [Make it with `defineAnalysis`](../analysis/README.md) and put it in the definition, under `analyses`, as always. A definition of an analysis that was not made into one is refused there.

## What it costs

A page with the line installs the engine beside VizFootprint: `npm install footprintjs`. Without it, this import fails and names what is missing. No other entry of the library asks for it, except `vizfootprint/studio/make`, which brings all twelve.

Importing one of the twelve into a bundled page does not load FootPrintJS. The first calculation does, [as always](./engine/README.md). `defineAnalysis` and the functions that make a calculation bring it along at once, also as always.

## Files

| File | What is in it |
| --- | --- |
| [index.ts](index.ts) | everything that `vizfootprint/calculations` hands out |
| [twelve/](twelve/index.ts) | the twelve, one file each: how one is made from its record |
| [twelve/recorded.ts](twelve/recorded.ts) | what they have in common: FootPrintJS is loaded before the first run |
| [all.ts](all.ts) | `allCalculations` |
| [making/](making/index.ts) | `defineAnalysis`, what it judges, and the functions that an app makes a calculation with |
| [engine/](engine/README.md) | how FootPrintJS is loaded, and when |
| [trace/](trace/README.md) | what is kept of a run |
| [scalarProvenance/](scalarProvenance/README.md) | which steps of a run made a single number |
| [statistics/](statistics/index.ts), [rank.ts](rank.ts) | correlation, regression, clustering and groups; the first rows by one measure |
| [derived/](derived/README.md) | the acts of the derive grammar: `derive`, `aggregate`, `rollup`, `keyedColumn` |
| [formula/](formula/README.md), [bringOver/](bringOver/README.md), [layout/](layout/index.ts) | the act of each. What judges a record of theirs is in the core, in [`../analysis/`](../analysis/README.md) |
| [build.ts](build.ts) | `buildBuiltinAnalysis`, which makes any of them at once |
| [../def/builtin/calculations.ts](../def/builtin/calculations.ts) | what one is, and how a list of them is judged |
