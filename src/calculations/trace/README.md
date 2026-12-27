# trace — what a run leaves for the core

A session lands the values of a calculation, and `why` walks into its run. Neither knows what ran. They ask a small plain reader, `RunTrace` ([its four parts](../../why/types/trace.ts)): the name of the run, what stood in it at its end, under which name it wrote a single value that is the answer, and which steps led to a value.

`traceOf(snapshot)` makes one from a run of FootPrintJS, and reads its record with Foottrace. `defineAnalysis` does that for you. Call it yourself for an analysis with a runner of its own:

```ts
import { traceOf } from 'vizfootprint/calculations';

const analysis = {
  id: 'risk', kind: 'transform', def,
  run: async (rows) => {
    await executor.run({ input: { rows } });
    return { result, trace: traceOf(executor.getSnapshot()) };
  },
};
```

A runner that is no flowchart writes the parts itself:

```ts
return { result, trace: { runId: null, state: { risk: values }, leadTo: () => undefined } };
```

The values of a column stand in `state` under the name of the column. For an answer that is a single value, `keyOf(answer)` says under which name the run wrote it. It is asked of the answer that lands, so nobody who changed the number on the way gets a proof for it. `traceOf` proves only what [`readRecordedScalar`](../scalarProvenance/README.md) read in a run of `defineAnalysis`. A run without `keyOf` proves none. Where `leadTo` knows no steps, `why` says that the run cannot be followed, and everything else of its answer stays.

[`limits.ts`](limits.ts) copies what the reader of Foottrace says it could not establish, and infers nothing. [`readerShape.fixture.ts`](readerShape.fixture.ts) stops compiling when that reader gets a field that nobody has looked at yet.
