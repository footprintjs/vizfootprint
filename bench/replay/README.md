# bench/replay — what a replay costs when its selections travel relations

A host rebuilds a session from its log through one door: `src/session/session.ts`
· `InteractionSession.replay(log)` (law 6 in `src/session/README.md`), here
handed the serialized log (`src/log` · `serializeLog`) on a fresh session. Since
3.2.0 (commit 9b3280b, "a selection travels a relation by the record at the
cursor") the replay folds the travel of every selection the log landed
(`session.ts` · `foldEveryLanding`). This bench measures what that costs.

    npm run bench:replay                       # files a run under the head's sha in results.json, rewrites table.md
    REPLAY_TREE=fixed npm run bench:replay     # …under a name of your own
    node bench/replay/run.mjs /tmp/out         # …or the report anywhere else
    REPLAY_REPS=3 npm run bench:replay         # fewer repetitions (default 7)
    REPLAY_ONLY=memory:30000:5:300 npm run bench:replay   # one arm: engine:rows:relations:selections[:distinct]
    REPLAY_RECORD=300000:5:1000:3 npm run bench:replay    # only the recording: rows:relations:selections:reps
    REPLAY_NODE_ARGS="--cpu-prof --cpu-prof-dir=/tmp/prof" REPLAY_ONLY=memory:30000:5:300 npm run bench:replay

**The shape.** A source table `src` of N rows (3,000, 30,000, 300,000; seeded)
with five near columns `k0`..`k4`, each keyed into its own far table `f0`..`f4`
of 1,000 codes, one chart per table. R of the relations `src.k<j> → f<j>.code`
are declared (5 or 1). S selections are recorded on the source chart (30, 100,
300, 1,000). Each is a pick of one of 100 categories, naming about N/100 rows,
so picks repeat past 100. The "distinct picks" arms pick a different row by
its id each time, so no two landings ask the same question. The log is then
replayed into a fresh session on the same dashboard. The **control** is the
same session with no relation declared: nothing travels, so its replay is the
replay's own cost. Both engines are opened the way a session opens them
(`bench/via`'s rule) and timed by `bench/step0-wasm`'s one clock
(`measure.ts` · `createHarness`, the 40 ms control first; the spread is the
max under 20 samples). The fresh sessions are made before the clock starts,
so a sample is the replay alone. The S live dispatches that record each log
are timed once per arm; `REPLAY_RECORD` times the recording alone, repeated.

**One file, several trees.** `run.mjs` files a run in `results.json` under
`runs[REPLAY_TREE]`, beside the runs already there, and `table.md` puts every
tree in its own column. The bench names nothing that exists only after 3.2.0
(`buildDashboard`, `createSession`, `dispatch`, `log.records`, `serializeLog`,
`replay` all exist at 3.1.0), so the same files run on every tree with no
adapter: copied into a detached checkout, run, and removed again.

## The numbers (2026-12-03, Apple M5 Pro, 18 cores, macOS arm64, node v24.21.0)

Three trees, run one after another in one session: **before-125** = 7cbb696
(the parent of 9b3280b), **main** = 24e4737, **fixed** = this branch (a
travel asks once per selection for every near column, and a replay pass
reuses a fold for the same question). Median ms (max); 7 repetitions, 3 where
rows × selections > 30,000,000. Every cell is in `table.md`.

**Compare cells only within one run.** On a machine running other work the
same arm moved by up to 3 times between runs (an independent reader's runs of
these arms, and this bench's own first run against this one: the before-125
cell for 30,000 rows, 5 relations, 30 selections read 16.3 ms there and 3.7 ms
here). The direction and the ratios within a run held; the milliseconds are
this run's.

| engine | rows | R | S | before-125 | main | fixed |
|---|---|---|---|---|---|---|
| memory | 30,000 | 5 | 30 | 3.7 (7.4) | 62.6 (73.6) | 19.5 (23.8) |
| memory | 30,000 | 5 | 100 | 4.1 (7.4) | 202.6 (207.6) | 50.9 (54.7) |
| memory | 30,000 | 5 | 300 | 6.1 (9.5) | 590.5 (604.3) | 55.8 (61.8) |
| memory | 30,000 | 5 | 1,000 | 17.1 (20.4) | 2,161.3 (2,379.1) | 63.8 (73.0) |
| memory | 30,000 | 5 | 300 distinct | 8.5 (8.9) | 1,069.3 (1,085.3) | 221.7 (235.2) |
| memory | 30,000 | 5 | 1,000 distinct | 14.3 (14.7) | 3,844.2 (4,069.6) | 707.9 (717.6) |
| memory | 30,000 | 1 | 100 | 2.3 (4.0) | 51.4 (54.4) | 43.3 (48.1) |
| memory | 30,000 | 1 | 1,000 | 9.8 (12.1) | 438.3 (470.1) | 54.2 (61.6) |
| memory | 3,000 | 5 | 1,000 | 9.6 (10.4) | 407.6 (441.8) | 21.9 (23.0) |
| memory | 300,000 | 5 | 30 | 50.6 (56.4) | 1,290.7 (1,414.2) | 289.1 (298.3) |
| memory | 300,000 | 5 | 1,000 | 60.7 (73.2) | 56,604.0 (106,798.4) | 949.6 (955.1) |
| wasm | 30,000 | 5 | 30 | 9.7 (12.1) | 134.1 (146.1) | 71.4 (76.8) |
| wasm | 30,000 | 5 | 300 | 11.8 (12.2) | 1,184.4 (1,239.2) | 200.2 (211.8) |
| wasm | 300,000 | 5 | 300 | 46.2 (48.8) | 9,867.6 (10,338.6) | 1,713.8 (1,725.5) |

The controls (no relation) are the same on all three trees: 1–18 ms.

The live recording, memory engine, the S dispatches that wrote the log (one
sample each): 30,000 rows, 5 relations, 1,000 distinct picks 3,703 / 3,590 /
753 ms; 300 category picks 609 / 605 / 168 ms; 1 relation, 1,000 picks 445 /
431 / 423 ms. Recording 1,000 picks over 300,000 rows with 5 relations,
repeated 3 times: 22.0 s (max 22.5) / 23.0 s (max 25.5) / 5.4 s (max 6.9).

## How to read them

- **On main a replay asks the engine once per landed selection per near
  column (S × R scans of N rows).** Its time per selection is flat in S,
  about R times larger with 5 relations than with 1, and about N times larger
  with N. Before 3.2.0 a replay asked nothing per landing.
- **Fixed, the R factor is gone.** `session.ts` · `foldTravel` makes ONE ask
  per selection, projecting every near column, and splits the reply into one
  fold per column: the values and count of every column still come from one
  scan cut at one extent. When the engine refuses the joint ask (a near
  column not there yet), each column is asked on its own, so each relation
  answers as it does alone; that extra cost is paid only then, and these arms
  never reach it. With distinct picks, which no reuse can help,
  30,000 rows and 5 relations replay 1,000 selections in 708 ms against
  3,844 ms on main. The 1-relation rows barely move at S = 100 (51 → 43 ms),
  because one relation was already one ask.
- **Fixed, a repeated pick is folded once per replay.** Within the pass
  `foldEveryLanding` keeps each fold under `travelFoldKey.ts` (the table,
  physical table and derived slots at the cursor, the clause, the extent and
  marks, the data versions). These category arms hold at most 100 distinct
  questions, so 1,000 selections cost about what 100 do: 64 ms at 30,000
  rows, 950 ms at 300,000. A real log with fewer repeats sits between this
  and the distinct-picks arm.
- **Not fixed:** the cost still grows with distinct selections × rows. One
  scan of the source per distinct selection is the law as it stands (a
  travel at a position is folded over the rows that position names), and
  the replay folds every landing because `seek` is synchronous.
- **The live dispatch shares `foldTravel`**, so a gesture over a table with R
  relations makes one scan instead of R (the recording numbers above).
  `bench/via` (one relation per source table) is unchanged: memory, 20,598
  planets, 100 picked 0.8 / 0.8 / 0.9 ms; 1,000,000 cells, one disease
  24.2 / 24.2 / 24.9 ms.
- **A slow recording seen once did not repeat.** A single sample of 1,000
  live picks over 300,000 rows took 78.7 s on main against 37.2 s before, in
  this bench's first run. Repeated 3 times it is 23.0 s on main against
  22.0 s before. The replay at that size has a wide spread on main
  (56.6 s median, 106.8 s max), and the first run, on 89eb629, measured 27.4 s; the
  fixed tree's spread is narrow (950–955 ms).

## What this bench does not measure

A `growing` (stamped) source, where the fold is a `NearFold` extended across
positions. Seeks after the replay. A log whose selections land on several
views. Every log here lands on one view, so only the last selection is live
at the head.
