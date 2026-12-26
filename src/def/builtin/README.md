# Built-in analyses

[names.ts](names.ts) lists the public records. Each name has a corresponding [specification](spec.ts) of allowed options, and [channels.ts](channels.ts) says which output channel its factory produces. [validate.ts](validate.ts) and [options.ts](options.ts) reject malformed inputs before [factory.ts](factory.ts) builds an analysis. Judging a record loads nothing that runs one.

The relations that a record follows are the dashboard's, never the record's own: [ties.ts](ties.ts) finds them, for the factory and for the file below.

[outputs.ts](outputs.ts) derives table names and columns directly from declarations. This lets the dashboard validate a layer without running an analysis. `outputs.test.ts` exercises that path.

[columns.ts](columns.ts) answers four more questions without a run: which columns an act of a record lands, which ones it reads on its own table, which table it reads beside that, and which columns there. `columns.test.ts` compares each with what the analysis declares and with what a run does.

## A factory selected by name

A JSON definition can contain `{ builtin: 'groupBy', by: 'disease', measure: 'cases' }`. These keys match the data options of the factory. Keep function-valued options on the developer API and out of this declaration.

A record must name an allowed built-in and supply only the options its specification accepts. Reject unknown fields, missing options and type errors with the analysis name and the offending key before constructing a module. A host can also supply a coded `AnalysisDef` or an already constructed `AnalysisModule`.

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
});
const late = { builtin: 'formula', expression: 'minutes * 60', name: 'seconds' } as const;
const { commit } = await dashboard.createSession().declareAnalysis('late', { def: late });
// the column is on stops, and the commit carries the record with table: 'stops'
```

Where the dashboard declares a table `data`, no record is given a table.

An aggregate makes a table of its own, so its record is never given one. An aggregate or a derived column that names no table leaves out the cells that the table of its rows calls missing (`absence`). One that names a table keeps that table's words.

[context.ts](context.ts) holds both rules, `unnamedTable` and `absenceRead`. Run `../../session/runtime/analysis/landing.test.ts` for every case above.
