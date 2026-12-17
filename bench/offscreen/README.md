# Measuring Canvas and OffscreenCanvas

From the repository root, build the package and install the Playwright Chromium headless shell. Run `node bench/offscreen/run.mjs`. The script prints JSON lines and closes its browser. It bundles the public [dense chart](../../ui/src/dense/README.md) entry, serves the built worker at its default URL and intercepts all browser requests locally.

For each line and scatter workload at 10,000, 50,000 and 100,000 input rows, the page prepares two 800 × 320 plots. The peak moves between 30% and 70% of the horizontal range. The version stays the same. The line includes two gaps around a singleton. No sampling is requested.

The runner mounts local Canvas and [worker Canvas](../../ui/src/dense/offscreen/README.md) once per workload, then alternates the update order. It records the initial mount separately, discards two warmups and reports nine replacement samples and their medians per renderer. The mount includes the worker startup on the worker path. Later workloads can reuse modules already loaded on that page.

All three durations start immediately before the React update and exclude generating rows, preparing the plot and building its pick index.

- `launchMs` measures synchronous submission through the React commit, including preparing the transferable buffers for a warm worker.
- `readyMs` ends when the chart accepts interaction with the new picture. The worker path waits for the bitmap to reach the visible canvas.
- `presentMs` ends at the second animation frame callback after readiness. This measures a presentation opportunity, including scheduling delays. It cannot determine when a physical display changed.

Before printing a comparison the runner checks the requested renderers, one worker per mounted worker chart, focus retention on both redraws, matching keyboard picks and two full RGBA images. Each image must include the new peak and exclude the prior peak. Pixel reads follow all timed replacements to avoid changing the Canvas backend during measurement. A fallback, stale picture, mismatch or page error fails the run. Use the same browser and host when comparing measurements.

## Results on 17 December 2026

[Raw samples](results/2026-12-17.jsonl) came from headless Chromium 149.0.7827.55 on Node 24.21.0. Each cell gives medians in milliseconds in **local Canvas / worker Canvas** order. Across these six workloads all 12 image pairs matched byte for byte and both charts picked the same ID and version.

| Mark | Input rows | Submit | Interactive | Presentation opportunity |
| --- | ---: | ---: | ---: | ---: |
| line | 10,000 | 0.8 / 0.6 | 0.8 / 1.9 | 16.7 / 16.6 |
| scatter | 10,000 | 1.2 / 0.4 | 1.2 / 14.6 | 16.7 / 25.0 |
| line | 50,000 | 1.2 / 1.4 | 1.2 / 3.8 | 16.6 / 16.6 |
| scatter | 50,000 | 4.8 / 1.0 | 4.8 / 44.0 | 49.1 / 49.1 |
| line | 100,000 | 2.2 / 2.6 | 2.2 / 6.7 | 16.6 / 16.6 |
| scatter | 100,000 | 9.5 / 1.9 | 9.5 / 94.4 | 91.7 / 99.9 |

Each comparison also kept the same keyboard control focused while the peak moved.
A quick submission can still leave a long wait for the next usable frame.
Measure that wait on the target device before choosing a renderer.
