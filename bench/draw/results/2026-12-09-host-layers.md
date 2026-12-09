# Draw bench — 2026-12-09

**One machine's run.** These numbers say how today's charts behaved on the machine below, on this date, under this bench. They are not a promise for any other machine, browser or page. See `README.md` beside this file for what each number does and does not mean.

- machine: Apple M5 Pro, 18 cores, 49,152 MiB memory, darwin 25.6.0 (arm64)
- browser: headless Chromium 149.0.7827.55 through playwright-core 1.61.1; Node v24.21.0
- mount: each chart through its contract renderer (`mount`, then `update` for every change), with a host's voice on the `hover` verb
- page: 1200 × 800 viewport at device scale 1; each chart 800 × 500 px; React production build
- data: seed 42; histogram 40 buckets; line-series 2,000 series; plan 10,000 rows × 5 runs, 12,000 rows × 5 runs, 100,000 rows × 5 runs, 1,000,000 rows × 3 runs; each run a fresh page; timeout 300 s per run
- generated 2026-12-09T01:24:25.322Z

Long-task detector control: a deliberate 80 ms block was reported (1 long task, 80 ms). The long-task column is readable.

Times in ms, as median (min–max) over the runs that drew. "First frame" = to the first task after the next animation frame. "All marks", and every hover and selection time = to the first task after the frame in which the chart no longer says it is drawing, so a chart that draws in slices is timed to its last one. A hover, a hover move and a selection are one change each on a settled chart. "Same rows again" = the host pushes the same rows and the same everything once more, timed until the update returns: what a push that changes nothing costs. A longest task is the longest one from the change until it settled.

| chart | rows | runs | first draw: first frame | first draw: all marks | first draw: longest task | hover | hover: longest task | hover move | same rows again | selection | selection: longest task | JS heap after draw (MiB) | elements |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| scatter | 10,000 | 5 of 5 drawn | 74 (72–75) | 74 (72–75) | none ≥ 50 | 12 (7.7–13) | none ≥ 50 | 14 (5.7–16) | 6.9 (2.7–8.2) | 93 (72–96) | 65 (56–66) | 18 | 20,061 |
| line | 10,000 | 5 of 5 drawn | 80 (78–81) | 80 (78–81) | 51 (4 of 5 runs) | 13 | none ≥ 50 | 14 (13–15) | 6.6 (2.7–7.1) | 28 (14–29) | none ≥ 50 | 20 | 20,048 |
| line-series | 10,000 | 5 of 5 drawn | 95 (87–102) | 95 (87–102) | 58 (50–61) | 15 (12–18) | none ≥ 50 | 16 (10–17) | 14 (6.4–17) | 49 (31–52) | none ≥ 50 | 21 | 24,040 |
| histogram | 10,000 | 5 of 5 drawn | 21 (18–22) | 21 (18–22) | none ≥ 50 | 5.7 (2.6–7.5) | none ≥ 50 | 4.7 (1.4–5.3) | 3.6 (1.1–3.9) | 4.3 (1.5–4.7) | none ≥ 50 | 10 | 256 |
| scatter | 12,000 | 5 of 5 drawn | 43 (38–44) | 98 (95–99) | none ≥ 50 | 8.7 (5.5–9.2) | none ≥ 50 | 11 (4.5–12) | 4.0 (1.6–5.3) | 110 (92–111) | 77 (74–78) | 22 | 24,074 |
| line | 12,000 | 5 of 5 drawn | 50 (42–52) | 109 (102–113) | none ≥ 50 | 9.0 (5.6–9.6) | none ≥ 50 | 10 (6.4–11) | 3.3 (2.3–3.6) | 29 (28–30) | none ≥ 50 | 18 | 24,084 |
| line-series | 12,000 | 5 of 5 drawn | 63 (63–64) | 187 (186–201) | none ≥ 50 | 16 (15–17) | none ≥ 50 | 21 (20–21) | 17 (5.9–17) | 59 (39–60) | none ≥ 50 | 33 (33–35) | 32,065 |
| histogram | 12,000 | 5 of 5 drawn | 22 (17–23) | 22 (17–23) | none ≥ 50 | 6.4 (2.3–7.2) | none ≥ 50 | 5.2 (1.7–5.4) | 3.1 (1.4–4.4) | 4.4 (1.6–5.1) | none ≥ 50 | 8 | 256 |
| scatter | 100,000 | 5 of 5 drawn | 76 (68–78) | 783 (765–804) | 71 (1 of 5 runs) | 38 (38–39) | none ≥ 50 | 49 (47–49) | 14 (8.1–14) | 805 (800–812) | 651 (648–658) | 108 (106–108) | 200,082 |
| line | 100,000 | 5 of 5 drawn | 131 | 984 (982–994) | 89 (89–90) | 42 (38–46) | none ≥ 50 | 39 (29–40) | 9.8 (5.8–12) | 139 (127–140) | 70 (67–71) | 122 | 200,141 |
| line-series | 100,000 | 5 of 5 drawn | 109 (100–114) | 1,446 (1,434–1,448) | 82 (80–82) | 42 (41–45) | none ≥ 50 | 33 (31–34) | 15 (14–15) | 189 (186–189) | 95 (93–103) | 138 (138–141) | 208,089 |
| histogram | 100,000 | 5 of 5 drawn | 32 (31–32) | 32 (31–32) | none ≥ 50 | 17 (7.4–18) | none ≥ 50 | 17 (5.6–17) | 17 (4.4–19) | 14 (4.7–15) | none ≥ 50 | 24 | 256 |
| scatter | 1,000,000 | 3 of 3 drawn | 490 (478–495) | 7,625 (7,617–7,652) | 349 (342–352) | 300 (299–302) | 208 (208–212) | 354 (353–359) | 55 (54–56) | 16,523 (16,198–17,795) | 15,153 (14,816–16,386) | 1,012 (1,011–1,012) | 2,000,082 |
| line | 1,000,000 | 3 of 3 drawn | 1,312 (1,309–1,313) | 17,312 (17,153–17,436) | 901 (900–903) | 304 (298–305) | 200 (200–202) | 345 (344–350) | 44 (43–45) | 1,575 (1,570–1,583) | 791 (788–804) | 1,257 (1,161–1,260) | 2,000,141 |
| line-series | 1,000,000 | 3 of 3 drawn | 655 (646–658) | 11,193 (11,158–11,373) | 664 (655–664) | 410 (408–415) | 276 (276–278) | 274 (269–277) | 67 (66–70) | 1,465 (1,464–1,470) | 830 (830–832) | 1,234 | 2,008,089 |
| histogram | 1,000,000 | 3 of 3 drawn | 140 (140–144) | 140 (140–144) | 129 (129–132) | 74 (73–75) | 73 (72–74) | 71 (70–72) | 73 (70–74) | 72 (69–75) | 71 (68–74) | 197 (196–197) | 256 |
