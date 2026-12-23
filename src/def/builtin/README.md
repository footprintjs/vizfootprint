# Built-in analyses

[names.ts](names.ts) lists the public records. Each name has a corresponding [specification](spec.ts) of allowed options and its output channel. [validate.ts](validate.ts) and [options.ts](options.ts) reject malformed inputs before [factory.ts](factory.ts) builds an analysis.

[outputs.ts](outputs.ts) derives table names and columns directly from declarations. This lets the dashboard validate a layer without running an analysis. `outputs.test.ts` exercises that path.

## A factory selected by name

A JSON definition can contain `{ builtin: 'groupBy', by: 'disease', measure: 'cases' }`. These keys match the data options of the factory. Keep function-valued options on the developer API and out of this declaration.

A record must name an allowed built-in and supply only the options its specification accepts. Reject unknown fields, missing options and type errors with the analysis name and the offending key before constructing a module. A host can also supply a coded `AnalysisDef` or an already constructed `AnalysisModule`.

Run `../builtinAnalyses.test.ts` for the public declarations.

## A record that names no table

A formula, a clustering, a derived column and an aggregate may leave `table` out. The record is then about the table `data`. On a dashboard that declares no table of that name, it is about the table its act reads: the session's default table, or the one the act names.

```ts
const dashboard = buildDashboard({
  data: { stops: { rows } },
  actors: { sheet: { actor: 'user', label: 'The stops' } },
  defaultTable: 'stops',
  analyses: { late: { builtin: 'formula', expression: 'minutes * 60', name: 'seconds' } },
});
const { commit } = await dashboard.createSession().declareAnalysis('late');
// the column is on stops, and the commit carries the record with table: 'stops'
```

[factory.ts](factory.ts) · `settledRecord` writes that table into the record where it is registered, so the commit says which one it was and a replay lands the column on the same table. A record saved without one is about the table its commit says the values landed on, else the one the act read. Where `data` is declared, nothing is written and the record is the bytes it always was.

Run `../../session/runtime/analysis/landing.test.ts` for both dashboards.
