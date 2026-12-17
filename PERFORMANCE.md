# VizFootprint performance

[Workers](#workers-and-responsiveness) · [Choosing a renderer](#choosing-a-renderer) · [Selections](#selections) · [Live data](#live-data) · [Rerun the checks](#rerun-the-checks)

**17 December 2026** · Synthetic workloads on the execution branch, revision `562782a0`. Each table links to the output of its checked-in runner.

## Workers and responsiveness

**Start with direct JavaScript for occasional searches or ordered lines.** If a large sort or index blocks input, keep a [browser executor](src/execution/browser/README.md) open and reuse it across updates. Use sliced execution when a page cannot open workers. Select [offscreen drawing](ui/src/dense/offscreen/README.md) independently of computation.

The execution candidate on the 10.1.0 base was tested with synthetic data in headless Chromium 149.0.7827.55 on Node 24.21.0 with 18 reported logical processors. These local figures supersede preliminary timings. Compare modes in the same run. Hardware, competing work, cache state and animation frames all affect the results.

### Computation

Each cell shows **timer delay / total time** in milliseconds, medians of seven runs after one warmup. A zero-delay timer queued just before work approximates the first chance to handle another task. It does not measure actual input latency or stalls later in the job. Total includes capturing coordinates, any transfer, reconstructing the plot or index and querying it. It excludes painting.

| Work with 100,000 inputs | Direct | Inline executor | Sliced executor | Fresh worker | Reused worker |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ordered M4 line | 7.0 / 6.8 | 10.0 / 9.9 | 5.6 / 23.2 | 5.4 / 29.7 | 5.5 / 14.2 |
| Shuffled M4 line | 33.0 / 32.9 | 36.9 / 36.7 | 8.8 / 124.9 | 7.6 / 72.6 | 8.6 / 45.0 |
| Index and two nearest searches | 14.4 / 14.3 | 40.9 / 40.9 | 5.8 / 100.1 | 2.9 / 79.0 | 3.2 / 48.1 |

The direct point index scanned once, then built a grid. Pinning a lazy k-d tree for these two queries finished in 8.9 ms. The asynchronous API builds the complete tree for reuse. A fresh worker starts a new instance with local modules available in cache. Reuse saved setup time. Slicing released the page sooner for the shuffled line but added time for yielding and merging runs.

Automatic placement uses 50,000 input items as a configurable threshold. At 10,000 shuffled samples direct preparation and lookup took 3.0 ms. At 50,000 the first timer ran after 18.1 ms directly and 4.1 ms with a reused worker. Ordered rows can stay cheap above that threshold. A host that knows its data can override the choice. [All 336 runs and parity checks](bench/execution/results/2026-12-17.jsonl) · [Method](bench/execution/README.md)

### Memory and cancellation

A 100,000-row job passed 1,600,000 bytes of coordinates to the adapter. The largest observed page JS heap samples were 19.0 MB directly, 28.5 MB inline, 32.2 MB sliced and 23.3 MB with a worker. Sampling misses short-lived allocations and excludes the worker heap, so these figures cannot establish peak memory or memory savings. In a separate test, cancelling and replacing a paused operation each suppressed the stale result. An independent job and the replacement finished. [Sampling limits and controls](bench/execution/resources/README.md)

DuckDB limits are separate. The [input allowance](src/def/README.md#wasm-limits) bounds startup fallback. It cannot bound the entire browser process. The [local WASM check](bench/execution/duckdb.mjs) loads the actual DuckDB worker from installed files, queries two tables with one SQL slot, preserves a zero value and verifies shutdown.

### Worker drawing

For 100,000 scatter points, median time to submit the replacement on the page fell from 15.2 to 2.9 ms. The second animation frame after readiness came later, at 191.6 ms versus 158.2 ms on ordinary Canvas. For a 100,000-input line, submission took 2.4 ms on Canvas and 3.1 ms offscreen. Frame timing was close at 16.5 and 16.6 ms. These are warm replacements. The second frame only approximates when the display could present the update.

Both surfaces matched pixel for pixel across 12 comparisons. The test also checked keyboard selection and a moving peak. Drawing stays opt-in. [108 replacements](bench/offscreen/results/2026-12-17.jsonl) · [Method](bench/offscreen/README.md)

## Choosing a renderer

| Workload | Start with | Check |
| --- | --- | --- |
| A selection | Reuse the plot and update its overlay. | Both plots should highlight the same source ID. [Selection results](#selections) |
| A theme change | Change the inherited theme on the mounted chart. | Six palette states retained the selection with one Canvas path build and one WebGL upload. [Palette checks](bench/execution/results/selection-2026-12-17.jsonl) |
| A long time series | Use Canvas and a prepared plot. | [Live corrections](#live-data) test a moving spike, a gap and a selected point. |
| Every point must be selectable | Use `sampling: 'none'` or zoom into a smaller window. | Direct picking can only reach drawn marks. Use the source rows for calculations. |

### Which extremes survive?

The preparation and live correction benchmarks use `sampling: 'm4'` with an 800-mark target. The drawing benchmark keeps every finite point. Budgeted M4 divides each continuous run into buckets according to a mark budget. One bucket can span several horizontal columns. It keeps the first, lowest, highest and last observations **within that bucket**. A narrow peak can disappear beside a larger peak. Gaps split the line into separate runs.

For an envelope per horizontal plot column choose `sampling: 'm4-pixel'` and omit the budget. The column boundaries follow the visible x domain. Gaps still split runs, even in one column. A plot unit can span a different number of physical pixels when CSS or the device scales the display. The budgeted results below do not measure this mode.

[Prepare a snapshot and zoom](ui/src/dense/README.md) · [Choose a theme](ui/src/theme/README.md) · [Run the chart checks](bench/dense/README.md)

## Selections

Two linked plots had to agree on the selected row in a prepared 100,000-point scatter plot. Each cell is the median elapsed time from pointer release to the second animation frame callback for nine selections after two warmups. Both strategies ran in Chromium 149.0.7827.55. This fixture records the renderer, but does not identify the WebGL device. It also checks keyboard selection and rejection of a drag across a data revision.

| Surface | Update overlay (ms) | Force redraw (ms) |
| --- | ---: | ---: |
| SVG | 9.5 | 49.9 |
| Canvas | 15.0 | 75.4 |
| WebGL | 14.8 | 105.3 |

[Selection samples](bench/execution/results/selection-2026-12-17.jsonl) · [Search in isolation](bench/interaction/README.md)

## Live data

A selected spike alternated between the minimum and maximum. Every correction had to preserve the selection and gap, expose the current version in chart context and reject the old snapshot. The timer started when the correction entered the live table and ended at the second frame callback, including preparation.

| Renderer and input | Viewport width (px) | Rows | M4 points | Prepare (ms) | Elapsed (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Canvas, mouse | 1,024 | 100,000 | 504 | 6.35 | 16.70 |
| WebGL, mouse | 1,024 | 100,000 | 504 | 5.85 | 50.00 |
| Canvas, emulated touch | 390 | 12,000 | 412 | 1.00 | 16.70 |
| WebGL, emulated touch | 390 | 12,000 | 412 | 1.00 | 41.45 |

Medians of 20 corrections after four warmups. The [live results](bench/execution/results/stream-2026-12-17.jsonl) identify SwiftShader for both WebGL cases. Both viewport sizes used the same computer. Physical phone performance remains unmeasured.

## Rerun the checks

From the repository root with Node.js 22 or 24, install the locked dependencies and the Playwright Chromium headless shell. The install builds the library.

```sh
npm ci --strict-peer-deps --ignore-scripts=false
npx --no-install playwright-core install chromium-headless-shell
for n in 512 32768 200000; do node bench/interaction/run.mjs "$n" nearest; done
node bench/dense/run.mjs
node bench/dense/stream.mjs
node bench/execution/run.mjs
node bench/execution/resources/run.mjs
node bench/execution/duckdb.mjs
node bench/offscreen/run.mjs
```

The [dense chart runners](bench/dense/README.md) exercise palette changes, selections and live corrections. To require hardware WebGL on a Mac with Chrome installed, run `VZF_METAL=1 node bench/dense/stream.mjs`.

Run `node bench/execution/summary.mjs` to verify the medians directly from the saved runner outputs. To summarize another day, save the four matching JSONL files under the same prefixes with a new date and pass it as the argument. Keep browser, hardware and workload fixed for a comparison.

[Older rendering samples](bench/dense/results/2026-12-17.jsonl) used a different harness and an earlier search implementation. They are archived separately and excluded from the tables above. This guide and the benchmark files live in the repository, outside the npm archive.
