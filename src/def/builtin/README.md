# Built-in analyses

[names.ts](names.ts) lists the public records. Each name has a corresponding [specification](spec.ts) of allowed options and its output channel. [validate.ts](validate.ts) and [options.ts](options.ts) reject malformed inputs before [factory.ts](factory.ts) builds an analysis.

[outputs.ts](outputs.ts) derives table names and columns directly from declarations. This lets the dashboard validate a layer without running an analysis. `outputs.test.ts` exercises that path.
