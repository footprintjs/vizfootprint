# bench/row-count — what `overview({ rowCounts: true })` costs, and what not asking costs

`overview()` states, on each chart a filter reaches, the rows that chart keeps,
only when asked (`src/session/README.md`, "How many rows a linked chart
keeps"; `src/session/rowCount.ts`). `DataProvider` has no batch count, so the
first read at a position asks one count per reached chart; the counts are kept
for that position, so a repeat read asks none. This bench measures the read
that does not ask (what every existing caller pays, the screen included), the
first read that asks (what `viz.whats_here` pays after a gesture) and the
repeat.

    npm run bench:row-count               # writes results.json + table.md here
    node bench/row-count/run.mjs /tmp     # …or the report anywhere else
    ROW_COUNT_ARMS=without node bench/row-count/run.mjs /tmp   # only the arm main can run
    ROW_COUNT_REPS_1K=50 ROW_COUNT_REPS_100K=20 npm run bench:row-count   # a longer run

One source chart `S` brushed on `units`, N target charts (4, 8, 16, 64), each
reached by a `filter` edge from `S`; 1,000 and 100,000 seeded rows; the memory
engine over the def's own rows. A brush alternates between two ranges, so
every repetition of a first read stands at a new position; the dispatch is in
both first-read arms, so their difference is the counts. The arm that asks
checks that the overview carries N counts. The clock is `bench/step0-wasm`'s
one harness (`measure.ts` · `createHarness`, the 40 ms control read first);
the spread is the max under 20 samples, the p95 above it.

## What it found (one machine, one run)

`table.md` beside this file is the last run, stamped with the commit it ran
against. Without the option the overview cost what main's did: run against
main `a3b34e9` with `ROW_COUNT_ARMS=without`, the same arm measured 0.31, 0.27,
0.40 and 1.80 ms at 1,000 rows and 4.5, 4.5, 4.7 and 6.6 ms at 100,000 rows,
against this branch's 0.35, 0.37, 0.43, 1.93 and 3.9, 3.7, 4.2, 5.2 ms (noise
both ways). Asked, a count over 100,000 rows cost about 4 ms, so the first
read after a brush grew by roughly N × 4 ms: 20, 35, 65 and 245 ms at 4, 8, 16
and 64 charts. At 1,000 rows: 0.5, 0.7, 1.4 and 5.0 ms. The repeat read at a
position cost what the read without the option did. These are one laptop's
numbers under node, with a garbage collection between samples; a browser's or
a server's will differ, and on a Worker or server engine each count is a round
trip.

**Not done here, and why.** Every target in this bench is reached by the same
clause, so all N counts are the same number: counting each distinct set of
filters once per table would make the 64-chart read cost one count. The
clauses carry engine values (`unknown`), and a key that compares them must not
let two different values (a `Date` and its ISO string, `NaN` and `null`) share
one count; that key is its own change, measured by this bench when it lands.

CI does not run benches; the numbers are quoted in the pull request, not in the
changelog.
