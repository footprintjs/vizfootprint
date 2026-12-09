# Draw bench — 2026-12-08

**One machine's run.** These numbers say how today's charts behaved on the machine below, on this date, under this bench. They are not a promise for any other machine, browser or page. See `README.md` beside this file for what each number does and does not mean.

- machine: Apple M5 Pro, 18 cores, 49,152 MiB memory, darwin 25.6.0 (arm64)
- browser: headless Chromium 149.0.7827.55 through playwright-core 1.61.1; Node v24.21.0
- page: 1200 × 800 viewport at device scale 1; each chart 800 × 500 px; React production build
- data: seed 42; histogram 40 buckets; plan 10,000 rows × 5 runs, 100,000 rows × 5 runs, 1,000,000 rows × 3 runs; each run a fresh page; timeout 300 s per run
- generated 2026-12-08T22:59:01.280Z

Long-task detector control: a deliberate 80 ms block was reported (1 long task, 80 ms). The long-task column is readable.

Times in ms, as median (min–max) over the runs that drew. "First frame" = to the first task after the next animation frame. "All marks", and every hover and selection time = to the first task after the frame in which the chart no longer says it is drawing, so a chart that draws in slices is timed to its last one. A hover, a hover move and a selection are one change each on a settled chart. A longest task is the longest one from the change until it settled.

| chart | rows | runs | first draw: first frame | first draw: all marks | first draw: longest task | hover | hover: longest task | hover move | selection | selection: longest task | JS heap after draw (MiB) | elements |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| scatter | 10,000 | 5 of 5 drawn | 64 (63–65) | 64 (63–65) | none ≥ 50 | 8.3 (7.5–9.0) | none ≥ 50 | 7.6 (7.1–8.1) | 34 (33–38) | none ≥ 50 | 17 | 20,060 |
| line | 10,000 | 5 of 5 drawn | 69 (68–70) | 69 (68–70) | none ≥ 50 | 9.7 (9.2–12) | none ≥ 50 | 7.3 (6.8–7.6) | 19 (15–24) | none ≥ 50 | 17 (17–18) | 20,047 |
| histogram | 10,000 | 5 of 5 drawn | 17 (16–18) | 17 (16–18) | none ≥ 50 | 6.5 (5.7–6.8) | none ≥ 50 | 4.4 (4.1–4.7) | 3.7 (3.4–4.1) | none ≥ 50 | 10 | 255 |
| scatter | 100,000 | 5 of 5 drawn | 39 (37–40) | 747 (719–803) | none ≥ 50 | 6.9 (6.4–7.1) | none ≥ 50 | 14 (3.7–17) | 187 (162–191) | 143 (118–146) | 96 (96–105) | 200,149 |
| line | 100,000 | 5 of 5 drawn | 90 (81–96) | 1,048 (984–1,122) | 75 (67–78) | 16 (16–22) | none ≥ 50 | 3.7 (3.2–7.5) | 73 (57–100) | 56 (54–81) (3 of 5 runs) | 107 (101–107) | 200,344 |
| histogram | 100,000 | 5 of 5 drawn | 26 (21–27) | 26 (21–27) | none ≥ 50 | 14 (5.8–15) | none ≥ 50 | 14 (11–14) | 12 (12–13) | none ≥ 50 | 22 | 255 |
| scatter | 1,000,000 | 3 of 3 drawn | 88 (87–98) | 75,881 (74,160–81,013) | 373 (356–385) | 46 (46–47) | none ≥ 50 | 2.2 (1.9–2.3) | 2,079 (2,017–2,129) | 1,475 (1,406–1,477) | 887 (875–896) | 2,001,049 |
| line | 1,000,000 | 3 of 3 drawn | 544 (539–561) | 140,335 (139,542–141,205) | 524 (520–541) | 117 (108–168) | 115 (106–165) | 5.1 (5.1–6.0) | 645 (614–819) | 372 (370–479) | 934 (916–946) | 2,003,044 |
| histogram | 1,000,000 | 3 of 3 drawn | 128 (124–147) | 128 (124–147) | 121 (117–140) | 58 (56–60) | 58 (55–59) | 59 (58–60) | 61 (56–63) | 60 (56–62) | 183 (183–186) | 255 |
