# Browser preparation costs

Build core and UI, install the Playwright Chromium headless shell, then run `node bench/execution/run.mjs` from the repository root. The runner uses the built public imports and starts a temporary loopback server for the package's actual module worker. It closes the server and browser when finished. Redirect stdout to keep the JSON lines.

For 10,000, 50,000 and 100,000 rows, each mode gets one warmup and seven measured runs in rotating order. Each run prepares a new plot or index. `sync` uses `prepareDensePlot`. The point controls use `createPointIndex` with automatic choice or a forced k-d tree. The automatic direct index partitions only reached branches. The pinned tree builds in full. Each asynchronous mode uses `prepareDensePlotAsync` or `preparePointIndex`, which builds a full tree for repeated searches. `inline` pins the calculation to the page. `sliced` pauses between pieces of the same job on the page. Its elapsed time includes scheduler waits. `worker-cold` starts a fresh worker per job with the browser's HTTP cache available. `worker-reused` keeps one worker per workload and size. The pinned runs check the route and worker count. `auto-cold` and `auto-reused` exercise the built-in worker URL, readiness check and default placement policy on fresh and reused executors. The checks verify the route for every run. Ordered inputs at these sizes stay inline. Shuffled lines and trees from 50,000 items offload on a multicore browser.

- Ordered and shuffled budgeted envelope lines cover a closed window, repeated x values, two gaps, coincident marks with distinct string IDs, and an 800-mark target. Every plotted center, run start, domain, summary, nearest tie, box result and three sampled detail buckets must match the synchronous picture.
- Point queries use a seeded cloud with one coincident pair. Both nearest queries and a rectangle must match a scan. At these sizes automatic, pinned and prepared searches all select a k-d tree. The direct automatic index defers branch construction.

All times are milliseconds from the start of preparation. `launchMs` ends at the initial function return. `readyMs` includes waiting for the result. `totalMs` adds one nearest query for a line or two for points. `timerMs` measures the first zero-delay timer queued just before work. A timer can run while a worker is busy and before the page assembles its result. This metric covers initial main-thread availability only. The runner checks equality outside the timer. It measures no painting, real input or physical phone behavior.

## Pointer input and scatter latency

Run `node bench/execution/input.mjs` after building core and UI. Chromium receives
a Playwright pointer press during 80 one-millisecond steps. The probe requires
a trusted event timestamp within the job and records the time to handler entry.
A separate timer starts with the job. Each mode has one warmup and seven samples.
This measures the browser's input queue under synthetic load. It excludes device
and human response time.

A second fixture renders 100,000 unsampled points into VizDense Canvas. The two
paths alternate after a warmup. `prepareMs` ends on plot delivery. `renderMs`
covers the synchronous React commit and Canvas calls. `readyMs` combines them.
The second animation frame is a separate presentation proxy. Seven repeated
queries follow a cold nearest check that must return both coincident IDs.
The reused worker path records input and output bytes, capture through dispatch,
the synchronous transferring post (requiring detached input), round trip including
compute and scheduling, and page-side restoration. The post is **inside** the round
trip. The timer resolution can round a very short interval to zero.

Run `node bench/execution/duckdb.mjs` to load the local DuckDB worker, overlap
a window and a find with one permitted SQL read, then read after release. Save
the input, DuckDB and [region](../interaction/README.md) outputs outside the
checkout while measuring. The [summary](interaction-summary.mjs) checks the
stored receipts and recomputes medians with `node bench/execution/interaction-summary.mjs`.
