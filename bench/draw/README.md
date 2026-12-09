# bench/draw — how long today's charts take to draw in a real browser

Step 1 of the frame-scheduler plan: measure the charts as they are, so each later
step (a scheduler, layers, a canvas) can be compared with numbers instead of
guesses. It draws three first-party charts, one of them two ways, in headless
Chromium at 10,000, 12,000, 100,000 and 1,000,000 rows (12,000 is the first size
past the 10,000 marks a chart draws in one pass). Each chart is mounted the way a
host mounts it: through its contract renderer, with a voice on the `hover` verb.

| chart | why it is here | marks it draws |
|---|---|---|
| `VizScatter` | big-mark kind: one dot per row | one `circle` (with its `title`) per row |
| `VizLine` (`line`) | big-mark kind: one vertex and one dot per row | one `path` + one `circle` (with its `title`) per row |
| `VizLine` (`line-series`) | the same count of points as 2,000 short series: the shape a chart that draws a series at a time is slowest at, which one long series never shows | 2,000 `path`s + one `circle` per row, no key |
| `VizHistogram` | the binned control: its marks do not grow with the rows | 40 bars, whatever the row count |

    npm run build && npm run build:ui   # the charts import the library's built doors (vizfootprint/…)
    npm run bench:draw                  # writes results/<date>.json and results/<date>.md

The checked-in runs are in `results/` (each with its JSON): one machine's runs,
quoted from there and nowhere else. All are of the same machine. The runs named
`2026-12-09` (their date is UTC) are the ones to quote: they mount each chart as
a host does. The runs named `2026-12-08` mounted the chart component by hand
with no voice, which skips work every host pays for (the handlers on each mark,
the ids a mark says, the renderer's own pass over the rows), so their numbers
are lower than a host's and are kept as the record of what they were.

| file | the charts it timed |
|---|---|
| `2026-12-09-host-one-pass.md` | `main`'s charts (every render builds every mark, in one pass), mounted as a host does: the "before" |
| `2026-12-09-host-layers.md` | the marks in three layers, drawn in at most 32 batches past 10,000 points, mounted as a host does: the "after" |
| `2026-12-09-host-layers-a-series-a-slice.md` | `line-series` alone on the layers as first sent for review (a slice a commit, cut a series at a time), mounted as a host does: 2,000 series took 2,000 frames, the fault `line-series` is here to show |
| `2026-12-08.md` | step 1: every render builds every mark, in one pass; the bench before it timed a hover move and the last slice |
| `2026-12-08-one-pass.md` | the same one-pass charts under the bench as it is now: the "before" of the layers |
| `2026-12-08-layers.md` | the marks in three layers (`ui/src/charts/markLayers`), drawn in at most 32 slices past 10,000 points, as first sent for review: a line's slices were cut a series at a time, and a series listed its ids in the first render |
| `2026-12-08-layers-slices-of-1000.md` | the layers with every slice 1,000 marks and no limit on their number: the run that set the limit (a million points took 76 s and 140 s to finish) |

A run writes `results/<date>.md` and `.json`, so a second run on one day takes the
first one's place: name a run you want to keep.

It is **not** part of `npm test`: it takes minutes, and its numbers belong to the
machine that ran it. Its pure parts (the seeded data, the arithmetic, the table)
are tested in `draw.test.ts`, which the suite does run. `npx tsc -p
bench/draw/tsconfig.json` type-checks the folder (no CI step runs it).

Knobs (environment): `DRAW_BENCH_PLAN` (`rows:runs,…`, default
`10000:5,12000:5,100000:5,1000000:3`), `DRAW_BENCH_CHARTS` (default
`scatter,line,line-series,histogram`), `DRAW_BENCH_TIMEOUT_MS` (one run's whole budget,
default 300000), `DRAW_BENCH_SEED` (default 42), `DRAW_BENCH_OUT` (default
`bench/draw/results`), `VZF_CHROME` (a Chromium to launch instead of
playwright-core's own headless shell).

## What one run measures

Each run is one chart at one size on a **fresh page** (a new browser context):

1. **Data.** The page generates the seeded rows (`gen.ts`) before any clock
   starts. Its time is kept as `prepareMs` in the JSON and is never part of a
   phase.
2. **First draw.** The chart's renderer is mounted and the first state pushed
   (`mount`, then `update`, which renders synchronously), so React's first
   render and commit finish inside one task. Two readings:
   - **first frame**: from the mount call to the first task after the next
     animation frame, which runs once that frame's style, layout and paint are
     done. A chart that draws in slices has its first slice here and says it is
     drawing;
   - **all marks**: from the mount call to the first task after the frame in
     which the chart no longer says it is drawing (`aria-busy` on its `svg`).
     For a chart that draws in one pass the two are the same reading.
3. **Hover.** The host pushes its hover on one row (`RenderState.hover`), timed
   to the same settled frame.
4. **Hover move.** The hover moves to another row: one mark loses the look and
   one gains it. This is the frame a pointer crossing the chart pays again and
   again.
5. **Same rows again.** The host pushes the same rows, the same hover, the same
   everything once more: an update that changes nothing. The reading is the time
   until `update` returns, which is what such a push costs the page: the
   renderer's pass over the rows, the reading of the cells the marks are drawn
   from (`ui/src/contract/rowData.ts`), and React finding nothing to do. The
   bench does not time the reading of the cells apart from the rest.
6. **Selection.** One selection clause is pushed, the hover still
   standing, timed the same way. The scatter gets another view's interval on x,
   so it dims the rows outside it (the crossfilter look); the lines and the
   histogram get their own interval, so the points or bars inside it are
   outlined.
7. **Longest task.** A `PerformanceObserver` for `longtask` runs through the
   whole run; each phase keeps the long tasks that overlap its window, from the
   change until it settled. The table shows the longest one of the first draw,
   of the hover and of the selection. The browser reports only tasks of 50 ms or
   more, so "none ≥ 50" means exactly that, not zero.

Each phase checks the DOM afterwards, outside the clock: the first draw must show
every mark (one per row, or 40 bars), the hover must outline a mark, and the
selection must dim or outline exactly as many marks as the data says. A chart
that drew something else is a **wrong** run and gets no number.

Before any run, a **positive control** blocks the main thread for 80 ms on
purpose; if the long-task detector does not report it, the results say the
long-task column is void.

## How a failure is reported

A run ends in exactly one outcome. Only `drawn` runs give timings.

| outcome | meaning |
|---|---|
| `drawn` | every phase ran and the DOM showed what it should |
| `refused` | the chart drew its refusal sentence instead of marks; the sentence is kept |
| `wrong` | the DOM did not show the marks it should; the counts are kept |
| `error` | the page threw; the message is kept |
| `crashed` | the page or browser went away (for example out of memory) |
| `timed-out` | no answer within the run's timeout; the browser is killed and a new one started |
| `not-attempted` | an earlier run of the same chart at the same size or smaller timed out or crashed, so this one was not tried |

The table lists every run that did not draw, in words, under the numbers.

## What a number does NOT mean

- **It is one machine's run.** The machine, the Chromium version and Node are
  written beside the numbers. Another machine, browser, display or load gives
  other numbers; compare two commits only on the same machine, one run after the
  other.
- **It is a cold first draw.** Each run is a fresh page, so the JavaScript engine
  has not warmed up on this code. A page that redraws the same chart many times
  can be faster from the second time on.
- **It is a headless browser.** The headless shell composites without a screen;
  a frame is "painted" when the main thread is done with it, not when pixels
  reached a display.
- **It is not a frame rate.** One hover and one selection change are timed, each
  on a settled chart. A drag sends many changes in a row; the bench does not
  measure how many frames a drag drops.
- **"none ≥ 50" is not zero.** The browser reports only tasks of 50 ms or more.
- **The median hides the slowest run.** The minimum and maximum are shown beside
  it; with three to five runs a point has no percentile worth naming.
- **The heap reading is Chromium's own** (`performance.memory`, with precise
  memory info switched on), taken once after the first draw; it is not the
  process's whole memory, and a garbage collection can move it.
- **The histogram's size is not its marks.** Its 40 bars do not grow with the
  rows; what grows is the per-bar row lists the hover reads. The data is binned
  before the clock starts.
- **Only these charts, at one size (800 × 500 px), with no labels and no key.**
  A chart with labels, a key, a frame of several layers or linked views does
  more work.
- **A voice that hears and does nothing.** The host's `hover` callback is there,
  so every mark carries its handlers, but no pointer moves in a run: what a
  pointer entering a mark costs is not timed.

## Files

| file | job |
|---|---|
| `gen.ts` | the seeded data (its own `mulberry32` copy, like `bench/layout/gen.ts`) |
| `types.ts` | the run outcomes and results shapes the page, runner and table share |
| `stats.ts` | the plan, the median and spread, a point's summary, when to stop trying a chart |
| `table.ts` | the results as markdown |
| `page-entry.tsx` | the page side: mounts a chart's renderer as a host does and times the phases |
| `runner.ts` | the Node side: bundles the page, owns the browser, runs the plan, writes the results |
| `run.mjs` | the CLI: bundles `runner.ts` for Node and runs it |
| `draw.test.ts` | the pure parts' tests |
| `tsconfig.json` | type-checks this folder against the ui's compiler settings |
| `results/` | the checked-in results, one pair (markdown and JSON) per run |
