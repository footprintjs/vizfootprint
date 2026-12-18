# VizFootprint performance

[Workers](#workers-and-responsiveness) · [Choosing a renderer](#choosing-a-renderer) · [Selections](#selections) · [Live data](#live-data) · [Rerun the checks](#rerun-the-checks)

The current [interaction and input checks](#interaction-and-input-checks) measure branch construction, area queries, Canvas preparation and pointer delay separately.

## Interaction and input checks

Direct automatic search keeps a snapshot of projected centers. It scans below 512 points and builds k-d tree branches on demand from 512. Dense plots reuse their frozen centers on both the synchronous path and the page after a worker returns. A prepared point index or a pinned k-d tree builds every branch up front. A first automatic tap pays for the branches it reaches, and a tap in a different part of the picture can open more.

For an area covering at least one eighth of the picture’s extent, automatic search scans in source order. This avoids building a tree for a single broad drag. Smaller windows can still enclose a cluster. For each smaller envelope, 16 hits among 127 evenly spaced source positions also trigger a scan for that request. The tree accepts whole contained subtrees and orders large result sets with a byte per source position. Circle and polygon checks keep their exact boundaries. These thresholds are heuristics for the measured workloads.

Run the [browser input and scatter checks](bench/execution/README.md#pointer-input-and-scatter-latency) and the [region comparisons](bench/interaction/README.md#cold-and-repeated-area-queries) from a clean build. A queue deadline includes waiting time. The sliced adapter reads that clock between generator steps even when a timer cannot run. A single synchronous step remains non-preemptible.

## Earlier measurements

**17 December 2026** · Measured against clean source `6bf18e5aeeb5146c9614daee0f500eca83f1e49e`.
All 332 JSONL records in this measurement set carry that commit and `dirty: false`. The results and this page live in a later evidence-only commit.
The fixtures use synthetic data. Use them to compare alternatives under the same conditions on your hardware.

## Workers and responsiveness

**Start with direct JavaScript for occasional searches or ordered lines.** If a large sort or index blocks input, keep a [browser executor](src/execution/browser/README.md) open and reuse it across updates. Use sliced execution when a page cannot open workers. Select [offscreen drawing](ui/src/dense/offscreen/README.md) independently of computation.

These local runs used headless Chromium 149.0.7827.55, Node v24.21.0 and 18 reported logical processors. The browser, competing work, cache state and frame schedule can all change the timings. The numbers describe one machine.

### Computation

Each cell shows **timer delay / total time** in milliseconds, medians of seven runs after one warmup. A zero-delay timer queued just before work approximates the first chance to handle another task. It does not measure actual input latency or stalls later in the job. Total includes capturing coordinates, any transfer, reconstructing the plot or index and querying it. It excludes painting.

| Work with 100,000 inputs | Direct | Inline executor | Sliced executor | Fresh worker | Reused worker |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ordered line | 4.3 / 4.1 | 5.9 / 5.8 | 8.4 / 8.4 | 3.2 / 18.7 | 3.4 / 8.6 |
| Shuffled line | 20.7 / 20.5 | 25.1 / 25.0 | 22.3 / 22.3 | 5.3 / 45.4 | 5.2 / 27.0 |
| Index and two searches | 21.8 / 21.6 | 23.3 / 23.2 | 23.1 / 23.1 | 1.9 / 40.7 | 1.8 / 26.0 |

Both line fixtures use a budgeted envelope with an 800-mark target. At the December 17 revision both the direct and asynchronous APIs built a static tree at these sizes before returning the index. The totals include that build. A fresh worker starts with the HTTP cache available. Compare the timer delay and total before choosing to offload.

### Automatic placement

The default accounts for the work involved. Ordered lines stay inline through 100,000 rows. Shuffled lines and point trees use a 50,000-item threshold. The browser also checks parallelism, transfer limits and worker availability. Hosts can override the threshold or supply their own policy.

Both columns below measure the complete automatic path in the same timer / total format. Fresh executors include any worker readiness check. Reused executors retain the worker across jobs.

| Work | Rows | Actual route | Fresh | Reused |
| --- | ---: | --- | ---: | ---: |
| Ordered line | 10,000 | inline | 1.0 / 1.0 | 0.9 / 0.9 |
| Ordered line | 50,000 | inline | 3.2 / 3.2 | 3.2 / 3.1 |
| Ordered line | 100,000 | inline | 9.0 / 8.9 | 5.9 / 5.9 |
| Shuffled line | 10,000 | inline | 2.2 / 2.1 | 2.3 / 2.2 |
| Shuffled line | 50,000 | worker | 2.2 / 22.4 | 2.3 / 14.1 |
| Shuffled line | 100,000 | worker | 5.0 / 49.1 | 5.3 / 28.3 |
| Point index | 10,000 | inline | 2.2 / 2.1 | 2.2 / 2.2 |
| Point index | 50,000 | worker | 0.9 / 23.7 | 0.9 / 12.4 |
| Point index | 100,000 | worker | 2.3 / 43.8 | 1.9 / 26.7 |

[All 462 timed preparations and parity checks](bench/execution/results/2026-12-17.jsonl) · [Method](bench/execution/README.md)

### Memory and cancellation

A 100,000-row shuffled job passed 1,600,000 coordinate bytes to each executor. The observed maximum page JavaScript heap samples, in decimal MB, were sync 20.5, inline 45.1, sliced 41.7, worker 21.7. This excludes worker heaps and may miss short-lived allocations. Cancellation and supersession suppressed the old response and let independent work finish. [Heap samples and cancellation controls](bench/execution/resources/README.md)

DuckDB limits are separate. The [input allowance](src/def/README.md#wasm-limits) bounds startup fallback. It cannot bound the entire browser process. The [local WASM check](bench/execution/duckdb.mjs) loads the actual DuckDB worker from installed files, queries two tables with one SQL slot, preserves a zero value and verifies shutdown. [DuckDB run](bench/execution/results/duckdb-2026-12-17.jsonl)

### Worker drawing

Warm redraws at 100,000 inputs, in milliseconds. Each pair shows local Canvas / OffscreenCanvas. Submission ends when the React update returns. Readiness means the new plot accepts input. The second animation frame after readiness is a presentation estimate.

| Mark | Rows | Submit | Ready | Second frame |
| --- | ---: | ---: | ---: | ---: |
| line | 100,000 | 2.2 / 2.6 | 2.2 / 6.7 | 16.6 / 16.6 |
| scatter | 100,000 | 9.5 / 1.9 | 9.5 / 94.4 | 91.7 / 99.9 |

All 12 image pairs matched byte for byte. Both modes kept the keyboard control focused across the measured follow-up checks and selected the current mark. [108 replacements](bench/offscreen/results/2026-12-17.jsonl) · [Method and all sizes](bench/offscreen/README.md)

## Choosing a renderer

| Workload | Start with | Check |
| --- | --- | --- |
| A selection | Reuse the plot and update its overlay. | Both plots should highlight the same source ID. [Selection results](#selections) |
| A theme change | Change the inherited theme on the mounted chart. | Six palette states retained the selection with one Canvas path build and one WebGL upload. [Palette checks](bench/execution/results/selection-2026-12-17.jsonl) |
| A long time series | Use Canvas and a prepared plot. | [Live corrections](#live-data) test a moving spike, a gap and a selected point. |
| Every point must be selectable | Use `sampling: 'none'` or zoom into a smaller window. | Direct picking can only reach drawn marks. Use the source rows for calculations. |

### Which extremes survive?

For an approximate target use `sampling: 'bucket-envelope'`. This is the rule measured in the preparation and live correction tables. A bucket may span multiple columns. The legacy spelling `'m4'` keeps its original semantics.

Use `sampling: 'm4-pixel'` for the first, earliest low, earliest high and last observation in each occupied horizontal plot column per run. An optional positive budget is accepted. The nominal target follows the drawing width. A gap splits a run, even within one column. CSS and device scaling can change the physical pixel count.

In the 100,000-row execution example, the 600-mark envelope drew 581 marks. Per-column M4 drew 3,538. Both kept 3,999 missing samples. In two separate 20,000-row stress cases the envelope omitted at least one extreme in 619 of 628 and 616 of 626 occupied columns. Per-column M4 omitted none. [Producer](bench/execution/sampling.mjs) · [Verified counts](bench/execution/results/sampling-2026-12-17.jsonl)

[Prepare a snapshot and zoom](ui/src/dense/README.md) · [Choose a theme](ui/src/theme/README.md) · [Run the chart checks](bench/dense/README.md)

## Selections

Two linked plots had to agree on the selected row in a prepared 100,000-point scatter plot. Each cell is the median elapsed time from pointer release to the second animation frame callback for nine selections after two warmups. Both strategies ran in Chromium 149.0.7827.55. This fixture records the renderer, but does not identify the WebGL device. It also checks keyboard selection and rejection of a drag across a data revision.

| Surface | Update overlay (ms) | Force redraw (ms) |
| --- | ---: | ---: |
| SVG | 5.4 | 31.4 |
| Canvas | 15.8 | 45.3 |
| WebGL | 15.7 | 66.4 |

[Selection samples](bench/execution/results/selection-2026-12-17.jsonl) · [Search in isolation](bench/interaction/README.md)

### Does the first tap affect later queries?

In this December 17 comparison a scan handled fewer than 512 marks. Otherwise the automatic index was a fully built k-d tree, independent of the query location. The explicit grid is still available. A fixed strategy avoids picking an index from two unrepresentative opening taps. It does not guarantee the fastest time for every distribution.

The table shows medians in milliseconds over five snapshots of 200,000 points, including the build, two opening taps and 300 searches in a cluster. Auto and the explicit tree are separate runs of the same method. Every result was checked against a scan.

| Opening taps | Then | Auto, first two | Auto, total | Grid, total | Tree, total |
| --- | --- | ---: | ---: | ---: | ---: |
| sparse | nearest | 127.5 | 133.5 | 587.1 | 122.4 |
| sparse | nearest20 | 74.8 | 78.3 | 159.3 | 65.9 |
| sparse | box | 46.6 | 48.5 | 94.0 | 43.9 |
| dense | nearest | 192.0 | 197.7 | 754.1 | 192.0 |
| dense | nearest20 | 42.0 | 44.1 | 145.4 | 43.4 |
| dense | box | 44.6 | 46.6 | 101.3 | 47.0 |

The first run is shown in full above. A [repeat run](bench/interaction/results/repeat-2026-12-17.jsonl) measured 46.2 ms for automatic search and 145.4 ms for the grid after sparse opening taps and 300 single-neighbor queries. Treat these timings as a comparison within each run.

[Workload](bench/interaction/mixed.mjs) · [Raw samples](bench/interaction/results/mixed-2026-12-17.jsonl)

## Live data

A selected spike alternated between the minimum and maximum. Every correction had to preserve the selection and gap, expose the current version in chart context and reject the old snapshot. The timer started when the correction entered the live table and ended at the second frame callback, including preparation.

| Renderer and input | Viewport width (px) | Rows | Envelope points | Prepare (ms) | Elapsed (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Canvas, mouse | 1,024 | 100,000 | 504 | 4.55 | 16.70 |
| WebGL, mouse | 1,024 | 100,000 | 504 | 3.60 | 33.00 |
| Canvas, emulated touch | 390 | 12,000 | 412 | 1.00 | 16.60 |
| WebGL, emulated touch | 390 | 12,000 | 412 | 0.50 | 25.00 |

Medians of 20 corrections after four warmups. The [live results](bench/execution/results/stream-2026-12-17.jsonl) identify SwiftShader for both WebGL cases. Both viewport sizes used the same computer. Physical phone performance remains unmeasured.

## Rerun the checks

From the repository root with Node.js 22 or 24, install the locked dependencies and the Playwright Chromium headless shell. The install builds the library. Start with a clean checkout. Redirect each runner’s stdout to a temporary directory outside the repository so storing the samples does not change the next run’s source stamp.

```sh
npm ci --strict-peer-deps --ignore-scripts=false
npx --no-install playwright-core install chromium-headless-shell
for n in 511 512 32768 200000; do node bench/interaction/run.mjs "$n"; done
node bench/interaction/mixed.mjs
node bench/execution/sampling.mjs
node bench/dense/run.mjs
node bench/dense/stream.mjs
node bench/execution/run.mjs
node bench/execution/resources/run.mjs
node bench/execution/duckdb.mjs
node bench/offscreen/run.mjs
```

The [dense chart runners](bench/dense/README.md) exercise palette changes, selections and live corrections. To require hardware WebGL on a Mac with Chrome installed, run `VZF_METAL=1 node bench/dense/stream.mjs`.

Run `node bench/execution/summary.mjs` for the December 17 medians. For the newer interaction checks, run `node bench/execution/input.mjs`, `node bench/execution/duckdb.mjs` and `node bench/interaction/regions.mjs` separately. Keep their output under `input-`, `duckdb-` and `regions-` prefixes. Run `node bench/execution/interaction-summary.mjs` to verify them. To summarize another day, save the nine primary JSONL files under the same prefixes with a new date and pass it as the argument. Keep browser, hardware and workload fixed for a comparison.

[Older rendering samples](bench/dense/results/2026-12-17.jsonl) used a different harness and an earlier search implementation. They are archived separately and excluded from the tables above. This guide and the benchmark files live in the repository, outside the npm archive.
