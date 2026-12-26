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
| `columns` | every column that lands, where that is more than the record names | |
| `cuts` | the table that it makes under a name of its own: grouped by what, with which measures | |
| `ownTable` | the table that its columns are for, where a record names none | |
| `settled`, `keepsAbsence`, `tooLarge` | what the dashboard fills in for a record, whether missing cells are left out, and when a table is too large | |
| `madeOf` | how the history says that the column was made | |

`takes` names the type of every option. Besides those of the library there is `json`, for any JSON data that your `judge` looks at by itself. Every record may carry an `id`.

An option that a definition cannot hold, such as a function, has no place in a record. Give it to the kind instead: `const forecast = forecastWith(model)`.

## Where to hand it in

A definition and a log are data and hold no code, so every door that reads one has to be told: `buildDashboard`, `buildDashboardAsync`, `validateDashboardDef`, `parseDashboardDef` and `openSession` (in `build`), all as `{ analyses }`. So do `sessionRecord({ def, log, analyses })` and the words of the history, `commitWords(commit, undefined, { analyses })`.

A door that is not told refuses the record and says which names there are. A saved session is then not opened, because nobody knows what the step did. `sessionRecord` reads the rest of the log, and says of such a step that it cannot read it.

A kind with the name of one of the library takes its place, with its own options. There is one kind to a name.

TypeScript knows the records of the library only. `analysisRecord(runningMean, { … })` makes the same data, with the options checked against your kind.

## What it is held to

Where nothing runs, the library goes by what a kind says. It holds a column's name for a record, and it knows what is missing after a saved session was opened. If the calculation did something else, those answers would be wrong and nobody would see it. So the two halves are compared:

- when it is made: the channel, the columns it reads and the other table;
- after each run: the channel, the columns or the table that came out, and which table the columns are for.

Where they differ, the act throws and nothing lands. The sentence says both sides. When a saved session is opened, that step lands no column, and `session.gaps()` holds the sentence.

A calculation is handed copies of its rows, with the columns that it says it reads and no others. So it cannot go by a column that it did not name, and it cannot change your rows.

Two things nobody can check, and they are yours:

- The same rows have to give the same answer. A saved session holds no numbers and computes them again. Chance needs a seed on the record.
- A word that is once in a saved session keeps its meaning. If a later version of your page computes something else, give it another name.

## Files

| File | What is in it |
| --- | --- |
| [contract.ts](contract.ts) | the type of a kind, and of what a door is handed |
| [record.ts](record.ts) | `analysisRecord` |
| [judge.ts](judge.ts) | judges the list that a page hands in, for pages without TypeScript |
| [agreement.ts](agreement.ts) | holds the calculation to what its kind says |

[../kinds/registry.ts](../kinds/registry.ts) puts these kinds and those of the library together for one dashboard.
