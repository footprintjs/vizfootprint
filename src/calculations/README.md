# The calculations of the library, by name

**Experimental.** The kinds may still change in a minor release. The other names here are those of `vizfootprint/analysis` and `vizfootprint/def`, and as stable as there.

```js
import { correlation, formula } from 'vizfootprint/calculations';

const dashboard = buildDashboard(def, { analyses: [correlation, formula] });
```

## Do I have to change something?

**In version 11: no.** Every dashboard has all twelve calculations. Bringing one along by name gives the same numbers, the same saved session and the same words, and [a program that ships with the package](../../examples/bring-calculations.mjs) does it both ways and compares.

**In version 12: only a page that calculates.** A dashboard will then have the calculations that its page brings, and no others. So a page that only shows, filters and links charts will not need FootPrintJS any more, not even to install. You can write the line above today, and it will still be right then.

These pages will need it:

- one with a chart of a computed column,
- one that opens a definition or a saved session with one of the twelve in it,
- one with an assistant that may calculate, or with Studio's data panel,
- one with a calculation of its own made with `defineAnalysis`.

A record stays the data that it is, `{ builtin: 'formula', … }`. Saved definitions and saved sessions need no change, in no version.

## What is here

| Kind | What it does |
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

Beside them are the names that a page uses to make or read a calculation itself: `defineAnalysis`, `buildBuiltinAnalysis`, `correlationAnalysis` and the others like it, `parseFormula`, `BUILTIN_ANALYSES`, and the types of every record. `vizfootprint/analysis` and `vizfootprint/def` hand out the very same ones until version 12. The layouts that a network is drawn with (`layered`, `grid`, `networkMap`) are for charts, and stay in `vizfootprint/analysis`.

A page can [write a kind of its own](../def/builtin/brought/README.md) and hand it in beside these.

## What it costs

- **Importing a kind does not load FootPrintJS.** Its first calculation does, [as always](../analysis/engine/README.md). `defineAnalysis` and the functions that make a calculation bring it along at once, also as always.
- **A brought kind is held to what it says of itself**, and these are too. Its calculation works on copies of the rows, with the columns that it reads.

## Files

| File | What is in it |
| --- | --- |
| [index.ts](index.ts) | everything that `vizfootprint/calculations` hands out |
| [kinds.ts](kinds.ts) | the twelve, each put together from [what its record says](../def/builtin/kinds/) and [how it is made](../def/builtin/factory.ts) |
