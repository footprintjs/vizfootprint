# What does pointing add to two bar charts?

These are historical measurements. Use the [two pinned configurations](README.md#run-from-local-packages) to check a newer release. Each new run records installed versions and archive hashes alongside the measurements. The original results below predate that metadata and the separate line and scatter checks.

On December 12, 2026, adding read and point controls to this eight-bar example added **11,459 to 12,843 bytes** of compressed JavaScript. All three implementations pointed at the requested bar even when labels and numbers repeated. Choose a renderer for the chart you need. These results apply to the example and its controls, and do not predict download sizes or response times for a different dashboard.

## Paired runs

Each arrow runs from the keyboard-selectable page to the same page with the screen tools and their controls enabled. Sizes include the shared HTML and CSS. Times below are milliseconds in Chromium 149.0.7827.55 with Node 24.21.0 as the build host.

| Example | Page bytes, gzip | Added bytes | Ready, median | Select, p95 | Point, p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| VizBar | 155,763 → 167,222 | 11,459 | 60.10 → 62.10 | 16.7 → 16.9 | 16.6 |
| visx | 90,705 → 103,133 | 12,428 | 39.65 → 37.90 | 17.1 → 17.2 | 17.8 |
| Highcharts | 134,520 → 147,363 | 12,843 | 67.20 → 68.00 | 17.7 → 17.3 | 17.8 |

[Node 22 results](results/renderer-bridge-22.16.0.json) and [Node 24 results](results/renderer-bridge-24.21.0.json) include separate HTML, CSS and JavaScript bytes and paired differences. Both builds produced the same compressed sizes. Load medians varied across runs. For example, connecting the visx example cost 3.05 ms in the Node 22 run and its median was 1.75 ms faster in the Node 24 run. Six fresh load pairs per renderer are too few to resolve a difference that small.

The [runner](measure.mjs) serves assets from memory. Ready requires fonts, two animation frames and eight focusable bars that pass browser hit testing. Interaction timing covers the key event through two animation frames, a proxy for a paint opportunity. It excludes a network round trip, model response and the physical display.

## What passed

Across both runs and all three renderers, Enter and Space selected or cleared the expected bar **288 times out of 288**. All **144 timed pointers** and **30 scenario checks** hit their intended mark. In all **24 stale cases**, the tool requested fresh context after a redraw, resize, filter or permission change. These are read and point tests. The separate [installed host walkthrough](../host-walkthrough/README.md) checks that declined and outdated chart proposals record zero steps before a fresh approval adds the chart.

## What reached the model

Each example produced 871 bytes of chart context. With the same generated IDs, all three produced identical requests. With independent IDs, the [Claude token counter](https://platform.claude.com/docs/en/build-with-claude/token-counting) estimated 342, 349 and 348 input tokens respectively for one question plus the displayed data on Claude Haiku 4.5 (`claude-haiku-4-5-20251001`). These three samples used the same eight bars. The difference came from opaque identifiers. There was no generation and no billing measurement. A conversation with system instructions, history and tools will have a different total.

[Reproduce the browser checks](README.md#run-from-local-packages) with the local VizFootprint archive. The browser runner makes no provider calls. Its output includes the normalized context digest so you can check parity independently.
