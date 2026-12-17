# Built-in analyses

[names.ts](names.ts) lists the public records. Each name has a corresponding [specification](spec.ts) of allowed options and its output channel. [validate.ts](validate.ts) and [options.ts](options.ts) reject malformed inputs before [factory.ts](factory.ts) builds an analysis.

[outputs.ts](outputs.ts) derives table names and columns directly from declarations. This lets the dashboard validate a layer without running an analysis. `outputs.test.ts` exercises that path.

## A factory selected by name

A JSON definition can contain `{ builtin: 'groupBy', by: 'disease', measure: 'cases' }`. These keys match the data options of the factory. Keep function-valued options on the developer API and out of this declaration.

A record must name an allowed built-in and supply only the options its specification accepts. Reject unknown fields, missing options and type errors with the analysis name and the offending key before constructing a module. A host can also supply a coded `AnalysisDef` or an already constructed `AnalysisModule`.

Run `../builtinAnalyses.test.ts` for the public declarations.
