# bench/row-count — what `views[].rowCount` adds to an overview read

`overview()` states, on each chart a filter reaches, the rows that chart keeps
(`src/session/README.md`, "How many rows a linked chart keeps";
`src/session/rowCount.ts`). `DataProvider` has no batch count, so the first
read at a position asks one count per reached chart; the counts are kept for
that position, so a second read asks none. This bench measures both reads.

    npm run bench:row-count               # writes results.json + table.md here
    node bench/row-count/run.mjs /tmp     # …or the report anywhere else
    ROW_COUNT_REPS_1K=50 ROW_COUNT_REPS_100K=20 npm run bench:row-count   # a longer run

One source chart `S` brushed on `units`, N target charts (4, 16, 64), each
reached by one edge from `S`; 1,000 and 100,000 seeded rows; the memory engine.
Two arms per shape, the same graph with a different response on every edge:

- **filter** — every target is reached by a `filter`, so the overview carries N counts;
- **highlight** — the same clauses reach every target, no filter, no count.

And two reads per arm:

- **brush + first overview** — a brush (alternating between two ranges, so
  every repetition stands at a new position) and then the overview: the read an
  agent makes after a gesture. The dispatch is in both arms, so the difference
  between them is the counts;
- **overview again, same position** — the second read, where the counts are kept.

Every arm checks what it measured (the filter arm's overview carries N counts,
the highlight arm's none). The clock is `bench/step0-wasm`'s one harness
(`measure.ts` · `createHarness`, the 40 ms control read first); the spread is
the max under 20 samples, the p95 above it.

## What it found (one machine, one run)

`table.md` beside this file is the last run, stamped with the commit it ran
against. On that run, a count over 100,000 rows cost about 4 ms on the memory
engine, so the first read after a brush grew by roughly N × 4 ms: 21 ms
against 4 ms at 4 charts, 66 ms against 4 ms at 16, 267 ms against 6 ms at
64. At 1,000 rows the same reads were 0.5 against 0.4 ms, 1.2 against 0.4 ms
and 5.0 against 2.2 ms. The second read at a position cost the same with
counts as without, at every shape. These are one laptop's numbers under node,
with a garbage collection between samples; a browser's or a server's will
differ, and the ratio between two rows is the finding.

**Not done here, and why.** Every target in this bench is reached by the same
clause, so all N counts are the same number: counting each distinct set of
filters once per table would make the 64-chart read cost one count. The
clauses carry engine values (`unknown`), and a key that compares them must not
let two different values (a `Date` and its ISO string, `NaN` and `null`) share
one count; that key is its own change, measured by this bench when it lands.

CI does not run benches; the numbers are quoted in the pull request, not in the
changelog.
