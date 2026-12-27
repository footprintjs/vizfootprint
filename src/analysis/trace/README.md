# trace — what a run leaves for the core

A session lands the values of a calculation, and `why` walks into its run. Neither knows what ran. They ask a small plain reader, `RunTrace` ([its four parts](../../why/types/trace.ts)): the name of the run, what stood in it at its end, where the one value of the answer stands, and which steps led to a value.

`traceOf(snapshot)` makes one from a run of FootPrintJS, and reads its record with Foottrace. `defineAnalysis` does that for you. Call it yourself for an analysis with a runner of its own, or for a flowchart of your own that you ask `why()` about:

```ts
import { traceOf } from 'vizfootprint/analysis';

const analysis = {
  id: 'risk', kind: 'transform', def,
  run: async (rows) => {
    await executor.run({ input: { rows } });
    return { result, trace: traceOf(executor.getSnapshot()) };
  },
};
```

A runner that is no flowchart writes the four parts itself:

```ts
return { result, trace: { runId: null, state: { risk: values }, leadTo: () => undefined } };
```

The values of a column stand in `state` under the name of the column. Where `leadTo` knows no steps, `why` says that the run cannot be followed, and everything else of its answer stays.

[`limits.ts`](limits.ts) copies what the reader of Foottrace says it could not establish, and infers nothing. [`readerShape.fixture.ts`](readerShape.fixture.ts) stops compiling when that reader gets a field that nobody has looked at yet.
