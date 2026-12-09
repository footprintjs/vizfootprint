# Draw bench — 2026-12-09

**One machine's run.** These numbers say how today's charts behaved on the machine below, on this date, under this bench. They are not a promise for any other machine, browser or page. See `README.md` beside this file for what each number does and does not mean.

- machine: Apple M5 Pro, 18 cores, 49,152 MiB memory, darwin 25.6.0 (arm64)
- browser: headless Chromium 149.0.7827.55 through playwright-core 1.61.1; Node v24.21.0
- mount: each chart through its contract renderer (`mount`, then `update` for every change), with a host's voice on the `hover` verb
- page: 1200 × 800 viewport at device scale 1; each chart 800 × 500 px; React production build
- data: seed 42; histogram 40 buckets; line-series 2,000 series; plan 12,000 rows × 5 runs, 100,000 rows × 3 runs; each run a fresh page; timeout 300 s per run
- generated 2026-12-09T01:27:59.827Z

Long-task detector control: a deliberate 80 ms block was reported (1 long task, 80 ms). The long-task column is readable.

Times in ms, as median (min–max) over the runs that drew. "First frame" = to the first task after the next animation frame. "All marks", and every hover and selection time = to the first task after the frame in which the chart no longer says it is drawing, so a chart that draws in slices is timed to its last one. A hover, a hover move and a selection are one change each on a settled chart. "Same rows again" = the host pushes the same rows and the same everything once more, timed until the update returns: what a push that changes nothing costs. A longest task is the longest one from the change until it settled.

| chart | rows | runs | first draw: first frame | first draw: all marks | first draw: longest task | hover | hover: longest task | hover move | same rows again | selection | selection: longest task | JS heap after draw (MiB) | elements |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| line-series | 12,000 | 5 of 5 drawn | 49 (46–50) | 7,649 (7,503–10,476) | none ≥ 50 | 15 (13–16) | none ≥ 50 | 20 (18–23) | 15 (13–16) | 61 (60–63) | none ≥ 50 | 55 (50–88) | 32,041 |
| line-series | 100,000 | 3 of 3 drawn | 78 (68–82) | 42,698 (41,706–43,259) | 94 (92–95) | 39 (39–40) | none ≥ 50 | 32 (30–33) | 12 (9.5–12) | 187 (181–207) | 99 (93–116) | 138 (122–138) | 208,041 |
