# Draw bench — 2026-12-09

**One machine's run.** These numbers say how today's charts behaved on the machine below, on this date, under this bench. They are not a promise for any other machine, browser or page. See `README.md` beside this file for what each number does and does not mean.

- machine: Apple M5 Pro, 18 cores, 49,152 MiB memory, darwin 25.6.0 (arm64)
- browser: headless Chromium 149.0.7827.55 through playwright-core 1.61.1; Node v24.21.0
- mount: each chart through its contract renderer (`mount`, then `update` for every change), with a host's voice on the `hover` verb
- page: 1200 × 800 viewport at device scale 1; each chart 800 × 500 px; React production build
- data: seed 42; histogram 40 buckets; line-series 2,000 series; plan 10,000 rows × 5 runs, 12,000 rows × 5 runs, 100,000 rows × 5 runs, 1,000,000 rows × 3 runs; each run a fresh page; timeout 300 s per run
- generated 2026-12-09T01:18:47.214Z

Long-task detector control: a deliberate 80 ms block was reported (1 long task, 80 ms). The long-task column is readable.

Times in ms, as median (min–max) over the runs that drew. "First frame" = to the first task after the next animation frame. "All marks", and every hover and selection time = to the first task after the frame in which the chart no longer says it is drawing, so a chart that draws in slices is timed to its last one. A hover, a hover move and a selection are one change each on a settled chart. "Same rows again" = the host pushes the same rows and the same everything once more, timed until the update returns: what a push that changes nothing costs. A longest task is the longest one from the change until it settled.

| chart | rows | runs | first draw: first frame | first draw: all marks | first draw: longest task | hover | hover: longest task | hover move | same rows again | selection | selection: longest task | JS heap after draw (MiB) | elements |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| scatter | 10,000 | 5 of 5 drawn | 73 (71–75) | 73 (71–75) | none ≥ 50 | 30 (30–31) | none ≥ 50 | 31 (31–33) | 30 (28–30) | 96 (92–100) | 64 (63–67) | 17 | 20,061 |
| line | 10,000 | 5 of 5 drawn | 80 (79–81) | 80 (79–81) | 51 (50–52) (4 of 5 runs) | 42 (39–43) | none ≥ 50 | 32 (27–34) | 28 (16–34) | 42 (22–42) | none ≥ 50 | 20 | 20,048 |
| line-series | 10,000 | 5 of 5 drawn | 85 (77–88) | 85 (77–88) | 52 (50–52) (3 of 5 runs) | 41 (30–42) | none ≥ 50 | 33 (24–35) | 32 (27–34) | 55 (46–56) | none ≥ 50 | 17 | 24,040 |
| histogram | 10,000 | 5 of 5 drawn | 22 (17–24) | 22 (17–24) | none ≥ 50 | 7.1 (2.5–8.7) | none ≥ 50 | 4.9 (1.4–5.3) | 3.8 (1.2–4.0) | 4.7 (4.5–5.1) | none ≥ 50 | 10 | 256 |
| scatter | 12,000 | 5 of 5 drawn | 82 (78–83) | 82 (78–83) | 50 (2 of 5 runs) | 37 (31–38) | none ≥ 50 | 34 (30–37) | 27 (24–29) | 113 (110–116) | 76 (75–77) | 19 | 24,061 |
| line | 12,000 | 5 of 5 drawn | 92 (85–100) | 92 (85–100) | 59 (57–62) (4 of 5 runs) | 42 (42–43) | none ≥ 50 | 36 (35–36) | 35 (30–37) | 46 (43–50) | none ≥ 50 | 17 | 24,048 |
| line-series | 12,000 | 5 of 5 drawn | 101 (96–104) | 101 (96–104) | 58 (57–60) | 43 (32–45) | none ≥ 50 | 40 (36–41) | 36 (33–40) | 62 (55–65) | none ≥ 50 | 19 (18–19) | 28,040 |
| histogram | 12,000 | 5 of 5 drawn | 23 (22–24) | 23 (22–24) | none ≥ 50 | 6.4 (4.9–6.9) | none ≥ 50 | 5.2 (3.3–5.8) | 4.0 (2.5–4.4) | 4.6 (3.9–5.3) | none ≥ 50 | 8 | 256 |
| scatter | 100,000 | 5 of 5 drawn | 477 (474–483) | 477 (474–483) | 270 (267–273) | 173 (168–177) | 153 (148–156) | 161 (157–163) | 124 (123–126) | 919 (918–923) | 732 (729–733) | 85 | 200,049 |
| line | 100,000 | 5 of 5 drawn | 630 (623–634) | 630 (623–634) | 404 (398–406) | 237 (235–240) | 210 (208–213) | 218 (216–220) | 184 (182–185) | 272 (271–273) | 201 (200–202) | 105 | 200,045 |
| line-series | 100,000 | 5 of 5 drawn | 530 (526–532) | 530 (526–532) | 304 (300–306) | 203 (201–206) | 177 (176–180) | 178 (174–181) | 159 (157–160) | 317 (317–319) | 227 (225–228) | 103 | 204,040 |
| histogram | 100,000 | 5 of 5 drawn | 32 | 32 | none ≥ 50 | 16 (11–17) | none ≥ 50 | 16 (14–18) | 17 (14–18) | 15 (13–15) | none ≥ 50 | 23 | 256 |
| scatter | 1,000,000 | 3 of 3 drawn | 4,822 (4,675–4,959) | 4,822 (4,675–4,959) | 3,013 (2,935–3,161) | 1,531 (1,465–1,572) | 1,257 (1,202–1,295) | 2,030 (2,009–2,141) | 1,237 (1,229–1,281) | 47,206 (44,990–47,637) | 45,124 (42,828–45,493) | 914 (910–918) | 2,000,049 |
| line | 1,000,000 | 3 of 3 drawn | 12,618 (12,398–12,955) | 12,618 (12,398–12,955) | 10,636 (10,502–10,707) | 3,647 (3,571–3,695) | 3,228 (3,158–3,260) | 3,991 (3,912–4,114) | 3,635 (3,563–3,639) | 4,627 (4,566–4,652) | 3,788 (3,705–3,799) | 1,001 (1,001–1,244) | 2,000,045 |
| line-series | 1,000,000 | 3 of 3 drawn | 5,089 (5,086–5,176) | 5,089 (5,086–5,176) | 3,216 (3,214–3,239) | 2,590 (2,580–2,799) | 2,258 (2,247–2,461) | 2,069 (2,033–2,093) | 2,410 (2,382–2,448) | 3,321 (3,277–3,321) | 2,505 (2,465–2,506) | 1,120 (1,120–1,124) | 2,004,040 |
| histogram | 1,000,000 | 3 of 3 drawn | 141 (138–142) | 141 (138–142) | 130 (126–130) | 74 (69–75) | 73 (69–74) | 73 (70–74) | 74 (73–74) | 71 (66–74) | 70 (66–73) | 196 (196–197) | 256 |
