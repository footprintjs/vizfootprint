# A kind of calculation that a page brings

**Experimental.** The shape may still change in a minor release.

A definition names a calculation as data: `{ builtin: 'formula', name: 'twice', expression: 'cups * 2' }`. The library has twelve kinds of them. A page can bring its own beside those, and name them in the same way. A record of such a kind is judged, runs, is saved and is made again like one of the library's.

```js
const dashboard = buildDashboard(def, { analyses: [runningMean] });
// …and now this is a record: in def.analyses, in declareAnalysis, and for an assistant
{ builtin: 'runningMean', table: 'days', column: 'cups', name: 'calm', days: 2 }
```

[The whole program](../../../../examples/own-calculation.mjs) runs in Node. It writes `runningMean`, saves a session and opens it again.

## What a kind is

An object with two halves. The first says what a record means and runs nothing. The second makes the calculation.

| Part | What it says | |
| --- | --- | --- |
| `builtin` | the word that its records carry | always |
| `lands` | the channel of the answer: `columns`, `table`, `scalar` or `geometry` | always |
| `takes` | which options a record has and what each must be: `{ required, optional }`, and `judge` for what a type cannot say | always |
| `reads` | which columns it reads on its own table (`own`), and on one other table (`beside`) | always |
| `names` | which columns the record names, and whether these are `all` of them | where it lands columns |
| `make` | the calculation, as `defineAnalysis` makes one | always |
| `columns` | every column that lands, where that is more than the record names | only where it lands columns |
| `cuts` | the table that it makes under a name of its own: grouped by what, with which measures | only where it lands a table |
| `ownTable` | the table that its columns are for, where a record names none | |
| `settled` | the record, with what this dashboard fills in where it leaves something out | |
| `keepsAbsence` | its answer depends on which cells the table calls missing, so it is made again for a table with other words for that | |
| `tooLarge` | why this record is too much for a table with so many rows | |
| `madeOf` | how the history says that the column was made | |

`takes` names the type of every option. Besides those of the library there is `json`, for any JSON data that your `judge` looks at by itself. Every record may carry an `id`.

Every question answers at once, and only reads the record that it is handed: a copy, frozen to the bottom. To sort a list in it, copy the list first. A question that writes into the record, throws or answers with a promise is refused, with a sentence that names the kind and the question.

`settled` is asked when a record acts, and again when a saved session is opened, then for the record that it filled in before. So it may only fill in what a record leaves out, and adds nothing to a record that is filled in. An act where it does something else is refused, because the opened session would show other numbers than its log says.

`keepsAbsence` leaves no cell out by itself. `make` does that, with the words that the dashboard has for a missing cell: `context.absence`, for the table of the record or for `context.reads`, the table that this act reads. `reads` then has to name the column that holds those words, or the calculation is not handed it.

An option that a definition cannot hold, such as a function, has no place in a record. Give it to the kind instead: `const forecast = forecastWith(model)`.

## Where to hand it in

A definition and a log are data and hold no code, so every door that reads one has to be told: `buildDashboard`, `buildDashboardAsync`, `validateDashboardDef`, `parseDashboardDef` and `openSession` (in `build`), all as `{ analyses }`. So do `sessionRecord({ def, log, analyses })` and the words of the history, `commitWords(commit, undefined, { analyses })`.

Three places cannot be told yet:

- The Studio's `openDesk` refuses a definition with a record of your kind.
- The commit log of the React package says `analysis calm` where the history has your `madeOf`. The step itself is there.
- The tools of an assistant describe the library's kinds only. It can use yours once the instructions that you give it say how a record looks.

A door that is not told refuses the record and says which names there are. A saved session is then not opened, because nobody knows what the step did. `sessionRecord` reads the rest of the log, and says of such a step that it cannot read it.

A kind with the name of one of the library takes its place, with its own options. There is one kind to a name.

TypeScript knows the records of the library only. `analysisRecord(runningMean, { … })` makes the same data, with the options checked against your kind.

## What it is held to

Where nothing runs, the library goes by what a kind says. It holds a column's name for a record, and it knows what is missing after a saved session was opened. If the calculation did something else, those answers would be wrong and nobody would see it. So the two halves are compared:

- when it is made: the channel, the columns it reads, the other table, and whether `names` and `columns` fit together;
- after each run: the channel, the columns that came out and the table they are for, or the name and the columns of the table that came out. Every row of such a table has these columns and no others, with `null` where there is no value.

Where they differ, the act throws and nothing lands. The sentence says both sides. A saved session is not opened at all with a difference that shows when the calculation is made. With one that shows after the run, that step lands nothing, and `session.gaps()` holds the sentence.

A kind that lands a table and has no `cuts` makes no table of its own. Its rows are in the answer of the act, and they land where the definition declares a table that this act fills (`filledBy`).

A calculation is handed copies of its rows, with the columns that it says it reads and no others. So it cannot go by a column that it did not name.

Three things nobody can check, and they are yours:

- The same rows have to give the same answer. A saved session holds no numbers and computes them again. An act over rows that were handed in may also run twice, to see whether the table gives the same answer. Chance needs a seed on the record.
- A calculation only reads. A cell that holds a list or an object is that very list, also in a copied row: what you write into it is written into the page's data.
- A word that is once in a saved session keeps its meaning. If a later version of your page computes something else, give it another name.

## Files

| File | What is in it |
| --- | --- |
| [contract.ts](contract.ts) | the type of a kind, and of what a door is handed |
| [record.ts](record.ts) | `analysisRecord` |
| [judge.ts](judge.ts) | judges the list that a page hands in, for pages without TypeScript |
| [judgeRecord.ts](judgeRecord.ts) | judges a record against its kind |
| [readOnly.ts](readOnly.ts) | the kind as the library asks it: every question gets frozen copies |
| [ask.ts](ask.ts) | asks one question, and says which one a kind could not answer |
| [settledBy.ts](settledBy.ts) | asks `settled`, and holds it to filling in only |
| [agreement.ts](agreement.ts) | holds the calculation to what its kind says: when it is made, and after each run |
| [compare.ts](compare.ts) | the sentences for where the two differ |

[../kinds/registry.ts](../kinds/registry.ts) puts these kinds and those of the library together for one dashboard.
