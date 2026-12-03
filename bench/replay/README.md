# bench/replay — what a replay costs when its selections travel relations

A host rebuilds a session from its log through one door: `src/session/session.ts`
· `InteractionSession.replay(log)` (law 6 in `src/session/README.md`), here
handed the serialized log (`src/log` · `serializeLog`) on a fresh session. Since
3.2.0 (commit 9b3280b, "a selection travels a relation by the record at the
cursor") the replay folds the travel of every selection the log landed
(`session.ts` · `foldEveryLanding`). This bench measures what that costs.

    npm run bench:replay                       # writes results.json + table.md here
    node bench/replay/run.mjs /tmp/out         # …or the report anywhere else
    REPLAY_REPS=3 npm run bench:replay         # fewer repetitions (default 7)
    REPLAY_ONLY=memory:30000:5:300 npm run bench:replay   # one arm: engine:rows:relations:selections
    REPLAY_NODE_ARGS="--cpu-prof --cpu-prof-dir=/tmp/prof" REPLAY_ONLY=memory:30000:5:300 npm run bench:replay

**The shape.** A source table `src` of N rows (3,000, 30,000, 300,000; seeded)
with five near columns `k0`..`k4`, each keyed into its own far table `f0`..`f4`
of 1,000 codes, one chart per table. R of the relations `src.k<j> → f<j>.code`
are declared (5 or 1). S selections are recorded on the source chart (30, 100,
300, 1,000), each a pick of one of 100 categories, so each names about N/100
rows; then the log is replayed into a fresh session on the same dashboard. The
**control** is the same session with no relation declared: nothing travels, so
its replay is the replay's own cost. Both engines are opened the way a session
opens them (`bench/via`'s rule) and timed by `bench/step0-wasm`'s one clock
(`measure.ts` · `createHarness`, the 40 ms control first; the spread is the
max under 20 samples). The fresh sessions are made before the clock starts, so
a sample is the replay alone. The S live dispatches that record the log are
timed once per arm and reported separately.

The bench names nothing that exists only after 3.2.0 (`buildDashboard`,
`createSession`, `dispatch`, `log.records`, `serializeLog`, `replay` all exist
at 3.1.0), so the same file runs at both commits with no adapter.

## The numbers (2026-12-03, Apple M5 Pro, 18 cores, macOS arm64, node v24.21.0; 7 repetitions, 3 where rows × selections > 30,000,000)

Replay, median ms (max), before = 7cbb696 (3.1.0's tree, the parent of 9b3280b),
after = 89eb629 (main). `results.json` / `table.md` are the main run;
`results-7cbb696.json` / `table-7cbb696.md` the run before.

| engine | rows | relations | selections | before | after | control after | after, per selection |
|---|---|---|---|---|---|---|---|
| memory | 30,000 | 5 | 30 | 16.3 (43.3) | 59.7 (65.4) | 1.8 | 1.99 |
| memory | 30,000 | 5 | 100 | 11.3 (17.4) | 204.9 (211.9) | 2.0 | 2.05 |
| memory | 30,000 | 5 | 300 | 20.6 (41.9) | 592.2 (641.0) | 4.0 | 1.97 |
| memory | 30,000 | 5 | 1,000 | 42.4 (79.6) | 2,264.7 (2,382.1) | 12.1 | 2.26 |
| memory | 30,000 | 1 | 30 | 7.5 (24.1) | 16.1 (21.1) | 2.0 | 0.54 |
| memory | 30,000 | 1 | 100 | 10.7 (30.0) | 55.6 (60.4) | 2.7 | 0.56 |
| memory | 30,000 | 1 | 300 | 10.0 (13.4) | 184.1 (195.1) | 4.7 | 0.61 |
| memory | 30,000 | 1 | 1,000 | 22.1 (28.8) | 504.7 (533.1) | 13.5 | 0.50 |
| memory | 3,000 | 5 | 30 | 2.4 (4.2) | 11.7 (15.9) | 1.3 | 0.39 |
| memory | 3,000 | 5 | 300 | 7.7 (9.1) | 78.5 (86.9) | 4.3 | 0.26 |
| memory | 3,000 | 5 | 1,000 | 15.8 (17.4) | 234.1 (247.0) | 10.9 | 0.23 |
| memory | 300,000 | 5 | 30 | 51.5 (54.7) | 688.7 (1,607.1) | 11.6 | 22.96 |
| memory | 300,000 | 5 | 300 | 40.4 (42.0) | 6,468.1 (6,833.5) | 7.5 | 21.56 |
| memory | 300,000 | 5 | 1,000 | 151.1 (216.9) | 27,403.6 (57,082.3) | 16.1 | 27.40 |
| wasm | 30,000 | 5 | 30 | 35.6 (64.7) | 159.3 (223.0) | 2.1 | 5.31 |
| wasm | 30,000 | 5 | 100 | 36.6 (52.8) | 438.2 (459.4) | 2.9 | 4.38 |
| wasm | 30,000 | 5 | 300 | 29.1 (39.1) | 1,879.8 (2,519.3) | 6.9 | 6.27 |
| wasm | 300,000 | 5 | 300 | 51.1 (51.4) | 11,787.5 (12,307.0) | 7.6 | 39.29 |

## How to read them

- **The cost is one engine scan per landing per near column: S × R × N.**
  Per selection the after-cost is flat in S (about 2.0 ms at 30,000 rows and
  5 relations from 30 to 1,000 selections), about R times larger with 5
  relations than with 1 (2.0 against 0.55 ms), and about N times larger with N
  (0.23–0.39, 2.0, 21.6–27.4 ms at 3,000, 30,000, 300,000 rows). Counted on
  main by wrapping the session's `ask`: one replay of 300 selections asks the
  engine 1,501 times with 5 relations and 301 times with 1 (S × R, plus the
  overview's one), and the control asks once.
- **Where the time goes** (a `--cpu-prof` of the 30,000-row, 5-relation,
  300-selection arm on main, recording plus four replays, 3.8 s sampled): self
  time `src/data/memoryProvider.ts` · `collectMatches` 1,768 ms,
  `src/data/predicate.ts` · `matchesClause` 788 ms, an anonymous closure in
  `collectMatches`'s loop 284 ms, GC 149 ms, `src/session/session.ts` ·
  `nearValues` 137 ms (building each fold's value set), `memoryProvider.ts` ·
  `rowAt` 82 ms. Inclusive, `session.ts` · `foldTravel` → `nearValues` → `ask`
  → the provider's `evaluate` holds 2.95 s of the 3.8 s. The replay is the
  memory engine scanning every row once per (landing, near column).
- **Before 3.2.0 a replay asked the engine nothing per landing**, so its cost
  barely depended on the relations. The control (no relation) is unchanged or
  faster on main, so the slowdown is the travel fold alone.
- **The live path does not pay it.** `bench/via`'s dispatch latencies are the
  same at both commits (memory, 20,598 planets, 100 picked: 0.8 ms before,
  0.9 ms after; 1,000,000 cells, one disease: 24.4 ms before, 25.6 ms after).
  Recording this bench's logs, one sample each, was not slower on main either
  (30,000 rows, 5 relations, 300 picks: 3,092 ms before, 634 ms after), with
  one exception left unexplained: 1,000 picks over 300,000 rows took 78.7 s on
  main against 37.2 s before, where 300 picks took 7.0 s against 8.6 s.

## What this bench does not measure

A `growing` (stamped) source, where the fold is a `NearFold` extended across
positions; seeks after the replay; and a log whose selections land on several
views. Every log here lands on one view, so only the last selection is live at
the head.
