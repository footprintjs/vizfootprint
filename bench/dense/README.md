# Dense chart checks

[Performance results and methodology](../../PERFORMANCE.md) · [Selections](../execution/results/selection-2026-12-17.jsonl) · [Live data](../execution/results/stream-2026-12-17.jsonl)

Run these local fixtures from the project root after building core and UI.
Use the same Chromium executable for comparisons. Both commands print JSON
lines and close their isolated browser when finished.

```sh
node bench/dense/run.mjs
node bench/dense/stream.mjs
```

The first command changes the inherited palette six times on SVG, Canvas
and WebGL. It checks pixels, retained selection, one Canvas path construction,
one GPU upload and one program link. It also changes a snapshot during a drag
and compares a selection overlay with a forced base redraw on 100,000 points.
The two charts must agree on the source ID before a timing counts.

The second command updates a budgeted envelope line in a live table. Click or tap the spike
once. Each subsequent version moves it between the minimum and maximum.
Each update must preserve the highlight, expose the current version in chart
context, retain the gap and reject the old snapshot. Runs cover a 100,000-row
desktop and an emulated touch viewport with 12,000 rows. After four warmups,
each case records 20 corrections. Receive, prepare and submit are synchronous
durations. Total ends at the second frame callback after submission, a proxy
for display latency. Use the reported renderer to distinguish hardware from
software. Touch emulation measures the test host, not a physical phone.

On macOS with Chrome installed, `VZF_METAL=1 node bench/dense/stream.mjs`
requires an actual Apple Metal WebGL renderer and fails on software fallback.
Timings depend on machine, load, browser and refresh rate.
