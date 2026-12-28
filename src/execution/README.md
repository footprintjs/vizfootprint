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

## Routing

Automatic placement uses input size and the cost of preparation. Ordered lines declare `cost: 'linear'` during capture and run inline through 100,000 items. A line that needs sorting, a point index or an unclassified job becomes eligible for offload at 50,000. Set `workerThreshold` to control the item threshold for all jobs. These defaults are tuning choices. Measure the first interaction and later interactions on your hardware.

A large job can use a worker when it supports that operation, its payload fits the transfer allowance and the host has more than one logical processor or has left `parallelism` unknown. Otherwise the executor runs the generator in slices when available, or computes directly. Slices use the platform scheduler, a message channel or a timer, in that order.

Select `strategy: 'inline'`, `'sliced'`, `'worker'` or a policy function to pin a route. A sliced job needs a generator of bounded steps. A forced worker fails if unavailable. `onRoute(place, work)` reports each attempt, including a local fallback after an automatic worker fails to start.

A trusted custom adapter implements `run(job, signal, beforeSend)`. Call `beforeSend?.(transfer)` immediately before sending after a pause to recheck cancellation, deadline and byte reservation. A worker can expose `supports(kind)`. Any adapter can provide `close()` and must stop mutating results when delivered.

[Prepared point indexes](points/README.md) use the same search rule as `createPointIndex`. They scan fewer than 512 points and build a static k-d tree at 512 or more. To force a scan for a single tap or try a grid, set `strategy` on [the synchronous index](../interaction/README.md).

## Capacity and cancellation

- Built-in inline work can start while a worker is busy. Worker, sliced and injected adapters share one running slot and 32 waiting places by default. Use `maxConcurrent` and `maxQueued` to tune these limits. Zero waiting places means a job must be able to start immediately.
- `maxPendingBytes` reserves 64 MiB of inputs by default. `maxTransferBytes` allows 32 MiB per worker job. Declare accurate input sizes. The queue counts whole backing buffers listed in `transfer`. Only transfer disposable copies. These limits exclude snapshots, results, and runtime and adapter overhead.
- Use a unique key per independent chart or operation. A replacement must fit the queue and byte limits before it cancels the earlier job. It can reuse the same key’s waiting place. If an abort listener submits more work, the executor checks capacity again. A running job keeps its slot until it settles. Its one waiting replacement shares a reservation for the larger input and starts only after the previous adapter releases the slot. Both inputs can still occupy memory briefly.
- An AbortSignal cancels one request. Closing the executor cancels all requests. The default 30 second deadline includes queue time. The sliced adapter checks the queue clock before each step, even when the scheduler resumes ahead of timer callbacks. One synchronous step can run past the deadline. The executor rejects a late result and closes the iterator.
- Chart jobs prepare replaceable copies. A [DuckDB connection](../def/README.md#wasm-limits) may hold state across queries, so it has its own lifetime and refuses excess operations immediately.

[Dense geometry](dense/README.md) · [Spatial queries](points/README.md) · [Measurements](../../docs/guide/reference.md#execution-costs)
