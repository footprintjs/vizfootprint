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
| line | 10,000 | 0.6 / 0.7 | 0.6 / 2.3 | 16.7 / 16.6 |
| scatter | 10,000 | 1.9 / 0.7 | 1.9 / 25.4 | 24.7 / 33.1 |
| line | 50,000 | 1.4 / 1.8 | 1.4 / 4.6 | 16.6 / 16.4 |
| scatter | 50,000 | 7.9 / 1.7 | 7.9 / 85.7 | 82.9 / 91.4 |
| line | 100,000 | 2.4 / 3.1 | 2.4 / 7.7 | 16.5 / 16.6 |
| scatter | 100,000 | 15.2 / 2.9 | 15.2 / 177.1 | 158.2 / 191.6 |

At 100,000 scatter points the worker shortened synchronous submission by 12.3 ms and added 33.4 ms to the presentation estimate. The local chart exposes its controls when it submits the draw commands. The worker waits for a completed bitmap. These measurements support trying the worker when submission blocks other work. Measure the full wait on your own device before choosing a renderer.
