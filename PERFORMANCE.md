# VizFootprint performance

[Choosing a renderer](#choosing-a-renderer) · [Selections](#selections) · [Live data](#live-data) · [Before and after](#before-and-after) · [Library comparison](#library-comparison) · [Rerun the checks](#rerun-the-checks)

**17 December 2026** · Measured on revision `7c286035` with synthetic data. [Download the measurements](bench/dense/results/2026-12-17.jsonl).

## Choosing a renderer

| What changes? | What to try first | What the test showed |
| --- | --- | --- |
| A selection | Reuse the prepared plot and update the selection overlay. | In a 100,000-point SVG scatter plot, selecting a point took 6.1 ms with the overlay and 31.2 ms with a forced redraw. |
| The theme | Change the inherited theme on the mounted chart. | Across six palette states the test kept the selection, built one Canvas path and uploaded one WebGL buffer. |
| A time series with spikes | Use Canvas with `sampling: 'm4'` for the overview. | A 100,000-row replacement took 17.3 ms with M4 and 25.0 ms with every point. The peak moved to the correct side in both cases. |
| Every point must be selectable | Keep `sampling: 'none'` or zoom into a smaller window of the original data. | M4 retained 677 of 100,000 points in the replacement test. Only drawn points can be picked directly. |

M4 keeps the first, lowest, highest and last observations in each occupied horizontal bucket, in line order. Gaps split the line into separate runs. Multiple roles can refer to the same point. The budget is a target because preserving separate runs can take extra points. Use the source rows for calculations.

[Prepare a snapshot and zoom](ui/src/dense/README.md) · [Choose a theme](ui/src/theme/README.md) · [Run the chart checks](bench/dense/README.md)

### Reading the numbers

All times are medians in milliseconds. Elapsed time ends at the second animation frame callback after the update. It includes browser scheduling. It cannot establish when the display lit up or how many frames per second an app will sustain. Measurements near the same frame interval can hide differences in CPU work.

The comparison and selection tests used headless Chromium 149.0.7827.55 with software WebGL. The live data test used Chrome 159.0.8154.59 on an Apple M5 Pro. Only the WebGL live rows verified a hardware renderer. Compare runs on like hardware with the same browser, viewport and workload.

## Selections

The [search benchmark](bench/interaction/README.md) isolates grid, k-d tree, scan and automatic selection costs. It reports the first query separately from repeated lookups.

A pointer selected a row in a prepared 100,000-point scatter plot linked to a second plot. Timing started at pointer release. Each cell covers nine selections after two warmups. The two columns compare **two rendering strategies on the same revision**.

| Surface | Update overlay (ms) | Force redraw (ms) |
| --- | ---: | ---: |
| SVG | 6.1 | 31.2 |
| Canvas | 15.3 | 48.4 |
| WebGL | 15.6 | 65.6 |

Both charts had to agree on the selected source ID. The runner also exercised keyboard selection and rejected a drag that crossed a data revision.

## Live data

The test selected a spike once, then alternated its value between the minimum and maximum. Every update had to preserve the selection and the gap, expose the current version in chart context and reject the previous snapshot. The timer started when the correction entered the live table. Preparation is part of the elapsed time.

| Renderer and input | Viewport width (px) | Rows | M4 points | Prepare (ms) | Elapsed (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Canvas, mouse | 1,024 | 100,000 | 504 | 4.35 | 33.30 |
| WebGL, mouse | 1,024 | 100,000 | 504 | 4.35 | 33.35 |
| Canvas, emulated touch | 390 | 12,000 | 412 | 1.15 | 33.40 |
| WebGL, emulated touch | 390 | 12,000 | 412 | 0.85 | 33.55 |

Each row covers 20 corrections after four warmups. The 390 px runs used touch emulation on the same Mac. Physical phone performance remains unmeasured. The chart widths were 1,000 and 366 px. Both WebGL cases used Apple Metal.

## Before and after

The same 100,000-row replacement ran on `0857748e` and `7c286035` in the order earlier, later, later, earlier. Each pass included four warmups and nine measured updates. The medians pool 18 updates per revision. JS measures synchronous work inside the update.

| Renderer | Earlier (ms) | Later (ms) | Earlier JS (ms) | Later JS (ms) |
| --- | ---: | ---: | ---: | ---: |
| VizLine | 84.40 | 84.05 | 75.20 | 72.95 |
| VizDense Canvas | 24.90 | 24.95 | 21.00 | 20.90 |
| VizDense SVG | 34.80 | 33.40 | 31.95 | 30.70 |
| VizDense WebGL | 90.90 | 89.45 | 23.35 | 21.80 |
| VizDense Canvas with LTTB | 24.90 | 16.70 | 18.15 | 15.40 |

Canvas with LTTB showed the largest change. Unsampled Canvas and VizLine stayed close to their earlier times. M4 first appeared in the later revision, so it has no earlier result.

## Library comparison

The test changed a line's color or replaced its full series in an 800 × 320 area. These charts do different amounts of work. For example, visx drew a path, VizLine included axes and VizDense built a point index. Choose a configuration that meets the interaction and accuracy requirements of your app before comparing times.

| Configuration | Color (ms) | Replace (ms) | Reported points on replacement |
| --- | ---: | ---: | ---: |
| VizLine | 16.7 | 86.0 | — |
| VizDense Canvas | 16.6 | 25.0 | 100,000 |
| VizDense SVG | 16.6 | 36.1 | 100,000 |
| VizDense WebGL | 49.7 | 91.6 | 100,000 |
| VizDense Canvas with LTTB | 16.7 | 20.8 | 800 |
| VizDense Canvas with M4 | 16.7 | 17.3 | 677 |
| visx LinePath | 16.5 | 17.8 | — |
| Highcharts SVG | 16.3 | 158.7 | — |
| Highcharts Boost, explicit update | 150.6 | 40.4 | — |
| ECharts | 16.6 | 24.8 | 100,000 |
| ECharts with LTTB | 16.6 | 25.0 | 796 |
| Chart.js | 16.7 | 16.6 | 100,000 |
| Chart.js with LTTB | 16.7 | 16.6 | 800 |

The table shows 100,000 input rows. A dash means the adapter did not report a count. Counts describe what each adapter reported and can differ from the number of pixels or marks drawn. The comparison used React 18.3.1, @visx/shape 4.0.0, Highcharts 13.1.1, ECharts 6.1.0 and Chart.js 4.6.3.

- **Variation.** Each configuration ran in forward and reverse order. M4 replacement medians were 24.3 and 16.6 ms across the two passes. The pooled 17.3 ms is specific to this run. The paired experiment above used separate passes.
- **Method.** Each pass used two warmups followed by nine color changes or five replacements. Source array generation, mounting and screenshots were outside the update timer. Formatting, preparation and rendering submission were inside it. The replacement fixture alternated a peak between 28% and 72% of the horizontal range. Both VizDense samplers used a budget of 800.
- **Checks.** Pixel probes bracketed each batch to verify the color or peak changed and returned. The CSS-only Highcharts Boost control left the old pixels in place. Its elapsed times are excluded. The explicit color update passed.
- **Scope.** The comparison covered 504 color changes and 260 replacements across 1,000 and 100,000 rows, including the CSS-only control. The [measurement file](bench/dense/results/2026-12-17.jsonl) includes both sizes.

## Rerun the checks

From the repository root with Node.js 22 or 24, install the locked dependencies and the Playwright Chromium headless shell. The install builds the library.

```sh
npm ci --strict-peer-deps --ignore-scripts=false
npx --no-install playwright-core install chromium-headless-shell
node bench/dense/run.mjs
node bench/dense/stream.mjs
```

The [dense chart runners](bench/dense/README.md) exercise palette changes, selections and live corrections. To require hardware WebGL on a Mac with Chrome installed, run `VZF_METAL=1 node bench/dense/stream.mjs`. The historical paired and cross-library experiments used a separate harness. The repository contains their recorded samples. The commands above cover VizFootprint only.

Each line in the [dated results](bench/dense/results/2026-12-17.jsonl) describes one pass. Combine the `ms` arrays for matching test, chart and input size, keeping revisions separate for paired tests and strategies separate for selections. Sort the pooled times to take the median. Entries with `ok: false` contain no timings. Times are stored at 0.1 ms resolution. The paired runs include `jsMs` and the live runs include `prepareMs`.

This guide, the sample data and the benchmark runners live in the Git repository. They are excluded from the npm archive.
