# Where chart preparation runs

A job carries the size and byte count of its input. The executor picks an adapter and limits how much work it admits. Queries and drawing have [their own limits](../def/README.md#wasm-limits) and [renderer choices](../../ui/src/dense/README.md).

Use the [plain JavaScript example](../../examples/execution.mjs) without a browser. For worker support in a page, load the [browser adapter](browser/README.md) on demand. Keep the executor for the lifetime of the view and close it when the view is disposed.

```js
const { createExecution } = await import('vizfootprint/execution');
const executor = createExecution({ maxConcurrent: 1, maxQueued: 4 });
try {
  const { preparePointIndex } = await import('vizfootprint/execution/points');
  const index = await preparePointIndex([{ x: 3, y: 5 }], { executor, key: 'overview' });
  console.log(index.nearest({ x: 3, y: 5 })); // [0]
} finally {
  executor.close();
}
```

## Routing and ownership

- Auto dispatches at 50,000 input items when a worker supports the job, the host has not reported a single logical processor and the input fits the transfer allowance. Large jobs without a matching worker use cooperative steps when supplied. Smaller jobs run inline. Use the direct synchronous APIs for small jobs and ordered lines when latency matters.
- Override with `strategy: 'inline'`, `'worker'` or a policy function. Use `'sliced'` only for jobs providing a generator of bounded steps. A custom adapter implements `run(job, signal)`, with optional `supports(kind)` for worker routing and optional `close()`. Supply trusted adapters in `adapters`. They own their results until delivery and must stop mutating them then.
- Jobs describe their input to the queue. Defaults admit one running and eight waiting jobs, 64 MiB of pending inputs and 32 MiB per worker input. These limits exclude the host snapshot, result, browser memory and adapter overhead. Custom jobs must declare accurate sizes. `onRoute(place, work)` reports dispatch.
- Use a unique key per independent plot or operation. Reusing a key cancels its earlier job. A caller can also pass an AbortSignal. Disposing cancels outstanding work. A busy slot remains charged until the adapter settles. A 30 second default deadline includes queue time. Synchronous code can only be checked on return.
- A failed dispatch is reported to the caller. The queue never retries messages that may have consumed transferred buffers. Only list disposable copies in `transfer`.

[Dense geometry](dense/README.md) · [Spatial queries](points/README.md) · [Measurements](../../README.md#execution-costs)
