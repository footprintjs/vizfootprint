# Built-in analyses

[names.ts](names.ts) lists the public records. Every name has a kind in [kinds/](kinds/), one file each, and [kind.ts](kind.ts) says what a kind can answer without running anything:

| Part of a kind | The question it answers |
|---|---|
| `takes` | which options a record may have, and what each must be |
| `lands` | on which channel the answer comes |
| `reads` | which columns it reads on its own table, and which table and columns beside that |
| `names`, `columns` | which columns the record names itself, and which ones an act lands in all |
| `cuts` | which table it makes, grouped by what, with which measures |
| `settled`, `ownTable`, `keepsAbsence` | what the dashboard fills in for it |
| `tooLarge` | why it is too much for a table with so many rows |
| `madeOf` | how the history says that a column was made |

A kind leaves out the questions it has nothing to say to. A kind that lands columns has to answer `names`, also when its record names none. Whoever has to know something about a record asks `kindOf(record)`. Two places look for a name on purpose, because they are about that one calculation: `../../agent/compactAnalysis.ts` for `rank`, and `../../session/columnHistory/joinProfile.ts` for `groupBy`. `../../record/` reads a saved session with these answers alone, so no file in [kinds/](kinds/) may load what runs a calculation.

How a calculation is made is not known here. A page brings the makers along by name (`{ analyses: [formula] }`, [the library's twelve](../../calculations/README.md)). [calculations.ts](calculations.ts) says what one of them is, refuses anything else in the list without a look into it, and holds the sentence for a record whose calculation is not here. [validate.ts](validate.ts) and [options.ts](options.ts) reject a malformed record first, and [record.ts](record.ts) hands the maker a copy of it.

The relations that a record follows are the dashboard's, never the record's own: [ties.ts](ties.ts) finds them, for the makers and for the kinds.

[outputs.ts](outputs.ts) derives table names and columns directly from declarations. This lets the dashboard validate a layer without running an analysis. `outputs.test.ts` exercises that path. [columns.ts](columns.ts) puts the parts together into two lists, the columns that an act lands and the columns of the table it cuts. `columns.test.ts` compares what a kind says with what the analysis declares and with what a run does.

### Add a kind

1. Write its record type. In [names.ts](names.ts), add it to `BuiltinAnalysisDecl` and its name to `BUILTIN_ANALYSES`.
2. Write its file in [kinds/](kinds/) and list it in [kinds/index.ts](kinds/index.ts).
3. Say how it is made, in a file of its own in [../../calculations/twelve/](../../calculations/twelve/index.ts), and list it there.

Without step 2 the library does not compile. Without step 3 `../../calculations/calculations.test.ts` fails.

## A calculation selected by name

A JSON definition can contain `{ builtin: 'groupBy', by: 'disease', measure: 'cases' }`. These keys match the data options of the calculation. Keep function-valued options on the developer API and out of this declaration.

A record must name an allowed built-in and supply only the options its specification accepts. Reject unknown fields, missing options and type errors with the analysis name and the offending key before constructing a module. A host can also supply an analysis in code, made with `defineAnalysis`.

Run `../builtinAnalyses.test.ts` for the public declarations.

## A record that names no table

A formula, a clustering and a derived column may leave `table` out. The column is then for the table `data`. A dashboard need not have a table of that name, and what happens then depends on where the record comes from.

- **An act brings it**: `declareAnalysis(id, { def })`, a form that adds a column, an assistant's call. The record is given the table the act reads: the one the act names, else the session's default. The commit carries the record with that table in it, so a replay lands the column on the same one.
- **The definition declares it, or the host registers it.** It is taken as it is written, because nothing says which table was meant. The act is refused, and the reason says which table the act read: name that one in the record. A step of a saved session is taken as it is written too, so the session replays to what it was.

```ts
const dashboard = buildDashboard({
  data: { stops: { rows } },
  actors: { sheet: { actor: 'user', label: 'The stops' } },
  defaultTable: 'stops',
}, { analyses: [formula] });
const late = { builtin: 'formula', expression: 'minutes * 60', name: 'seconds' } as const;
const { commit } = await dashboard.createSession().declareAnalysis('late', { def: late });
// the column is on stops, and the commit carries the record with table: 'stops'
```

Where the dashboard declares a table `data`, no record is given a table.

An aggregate makes a table of its own, so its record is never given one. An aggregate or a derived column that names no table leaves out the cells that the table of its rows calls missing (`absence`). One that names a table keeps that table's words.

[context.ts](context.ts) holds both rules, `unnamedTable` and `absenceRead`. Run `../../session/runtime/analysis/landing.test.ts` for every case above.
