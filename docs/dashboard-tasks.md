# Dashboard tasks

Each request about dashboards, with the check that passed and the version that has it. This page is for contributors.

**[Dashboard foundations](#dashboard-foundations)** · 123 released · 0 remaining for release <!-- foundations -->

## Dashboard host checks

**11 groups released · 0 remaining**

These changes are in [7.0.0](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/CHANGELOG.md). Use matching core, UI, Studio and bridge versions. When upgrading, handle absent hover counts and check bookmark return values.
Start with the [screen assistant](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/pointer/FOLLOW_UPS.md), the [server entry](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/screen/README.md) or [chart proposals](../src/dashboardCharts/README.md).

| Request | Area | Check | Evidence or next step |
| --- | --- | --- | --- |
| 1 2 T9 | Focus & pointing | Released | Both live six-question runs passed. Independent browser checks show both targets only on a current comparison. Moving the chart or losing the first cue stops the second. |
| 3/A6 | One call at a time | Released | One page action showed two marks in order through a JSON checkpoint. Six ordinary questions passed with an actual model. One point call can contain two marks. Independent actions keep separate results. |
| G1 G16 G2 | Measurements | Released | The bounded directory survives eager refusal. A 315-mark description-only chart can sit beside the measured bar. Dense pages still require a complete read for ranking. |
| G6 G9 G10 G18 | Bindings | Released | Binding availability and cue cleanup passed. A permission change retires the sequence. Ambiguous labels and non-finite rows are rejected. |
| G12 G14 G15 G17 | Lifetime | Released | Scope and hover controls preserve the shared position. A changed selection or revoked access retires the turn. The guide covers synchronous hosts and active cues. |
| G3 G4 G7 | Server import | Released | Node loaded the screen entry while a hook refused React imports. Both ends shared the menu and instructions. A stale delta failed. All 34 import and package checks passed. |
| 4 R3 R5 R8 | Historical evidence | Released | A 53-row selection and second-table references survived reopen. Revocation and identical restore retired the pending reads. Rechecked both in an independent probe. |
| R2 R4 R6 R7 | Report presentation | Released | 72 focused Studio tests passed. The independent reader check rejected stale permissions and late static rendering. Authorized highlighting still reached both rows. |
| P1 P2 P3 P4 P5 B1 | Chart approvals | Released | 344 core and UI tests and 57 Studio checks passed across proposal, receipt and navigation behavior. Themed approvals distinguish pending, applied, declined, expired and unconfirmed. |
| G13 B3 | Chart compatibility | Released | The new require entry passed untransformed Jest 29 on Node 22 and 24. Signed comparison requests explain the nonnegative scale limit. |
| FH-1 FH-2 FH-3 | Time travel | Released | Numeric callback returns remain compatible. Explicit refusals keep the name. Visible steps, keyboard and scatter rebinding passed on Node 22 and 24. |

## Dashboard integration follow-ups

These changes are in [8.0.0](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/CHANGELOG.md). For version 10 and later, follow the [one-package migration](guide/upgrading.md#release-notes-and-upgrades). Handle `suspended` and `unhanded` in exhaustive checks. Custom screen ports need the new lifecycle methods. See [chart readiness](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/pointer/readiness.md).

| ID | Change | Status |
| --- | --- | --- |
| H1 | [Evidence-linked pointing](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/pointer/README.md) | Released |
| H2 | Selected mark IDs and complete ties | Released |
| H3 | Full refresh and retained subjects | Released |
| H4 | External selection metadata | Released |
| H5 | Description-only assistants | Released |
| H6 | Chart binding notifications and suspension | Released |
| H7 | Incomplete full snapshots | Released |
| H8 | [Server screen imports](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/screen/README.md) | Released |
| H9 | [Static figures, session options and note filters](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/studio/src/report/README.md) | Released |
| H10 | Labels for fields and row picks | Released |
## Dashboard foundations

**[Choose a chart from a question](../src/dashboardCharts/intent/README.md)** · Load `vizfootprint/dashboard-charts` on demand. Give `recommendChart` a goal and the fields in the current result. A trend defaults to a line. Your app can prefer points when connecting observations would be misleading.

**Execution and resource limits (F70–F75, local candidate).** [Choose where to compute](../src/execution/README.md) independently of [where to draw](../ui/src/dense/offscreen/README.md). See [execution costs](guide/reference.md#execution-costs). The simple synchronous APIs keep their behavior. [Limit memory fallback](../src/def/README.md#wasm-limits) for dashboards using DuckDB.

**Themes and rendering (F64–F69, 10.1.0).** [Try theme switching and line sampling](https://footprintjs.github.io/vizfootprint-demos/recipes/selections/#live). Pick a [high-contrast theme](../ui/src/theme/README.md#choose-a-higher-contrast-palette) and keep a [prepared plot](../ui/src/dense/README.md) while the colors change. The original `m4` setting is the budgeted envelope. Per-column M4 uses the new `m4-pixel` setting.

**Select and replay (F54–F63, 10.1.0).** [Try a selection and replay it](https://footprintjs.github.io/vizfootprint-demos/recipes/selections/). [Connect a chart](../ui/src/charts/nearby/README.md) to the same session that drives history. Nearest, radius, box and lasso report one accepted selection. Explore [dense plots](../ui/src/dense/README.md), [live updates](../src/live/README.md) and [interval bands](../ui/src/compose/xy/README.md).

**[Find nearby marks](https://footprintjs.github.io/vizfootprint/neighbors/)** · Pin a point, select a region and compare automatic search with a scan, a grid and a k-d tree. The [interaction guide](../src/interaction/README.md) shows how to load `vizfootprint/interaction` on demand and use it with a line, scatterplot or custom renderer.

**Accessible chart summaries and infographics (F49–F52, 9.5.0)** · [Add a table and polite updates](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/accessibility/README.md) to a chart. The reader and an authorized assistant share the same committed marks. [Show a proportion or comparison](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/infographic/README.md) with a keyboard-selectable observation and a short callout.

**History Binding (F44–F48, 9.5.0)** · [Replay the same investigation](https://footprintjs.github.io/vizfootprint-demos/recipes/binding/?history) in D3, visx, Highcharts or ECharts. [Build your own controls](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/history/README.md) with the time bar's navigation rules. [Read recent steps](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/src/session/historyPages/README.md) without copying the log.

**Context Binding (F38–F43, 9.5.0)** · [Bring your own chart](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/binding/README.md). Describe completed renders and optionally point to measured marks. [Compare four renderers](https://footprintjs.github.io/vizfootprint-demos/recipes/binding/) with the same data.

**Candlesticks and reference lines (F36–F37, 9.5.0)** · [Try five days of prices](https://footprintjs.github.io/vizfootprint-demos/recipes/prices/). Change Friday’s close and compare the mean and median. Point to a single opening price or to a guide. The [candlestick](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/candlestick/README.md) and [reference](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/reference/README.md) entries load separately.

**Try the nine examples (F27–F35).** In the [demo package](https://github.com/footprintjs/vizfootprint-demos), open **Map examples** from the gallery. Choose Ohio, zoom to it, then apply **Filter to view**. Replay to see which step changed the comparison. Try a different period, then preview a group of records without saving a new filter. The **Data size** example lets you compare routing decisions for different sizes without running a remote query.

After the demo package’s sibling and SDK setup, run these commands in that package. Both checks use Playwright Chromium.

```sh
SITE_BASE=/vizfootprint-demos/ npm run site:build
npm run maps:page
npm run maps:check
```

[Interactive maps](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/geo/README.md) · [Choose the execution engine](../src/data/regions/README.md) · [Reproduce the map benchmark](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/bench/geo/README.md)

[Compose measured marks](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/compose/README.md) · [Link records across charts](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/compose/links/README.md) · [Try the example](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/examples/composition/README.md)

[Studio workspace guide](../skills/vizfootprint/references/workspace.md) · Load `vizfootprint/studio/workspace` on demand for separate dashboards, a resizable split, linked evidence slides and assistant actions on the active sheet. Available in 9.0.0.

With a context provider, a chart publishes its description after React commits the render. Ask for a fresh measurement read on each question. The assistant can send changes only when the next request still contains the exact authorized base. If the base is missing, send a full update. See [live chart context](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/chartContext/README.md) and [retaining context between turns](../skills/vizfootprint/references/turns.md).

The first review tracked four context issues. The [6.4.0 release](https://github.com/footprintjs/vizfootprint/releases/tag/v6.4.0) fixed three. The [6.5.0 release](https://github.com/footprintjs/vizfootprint/releases/tag/v6.5.0) covers the remaining host example and six follow-ups. The table also tracks later work. The bookmark counts tasks awaiting a public release, including verified local fixes.

| ID | Status | Finding | Evidence or next check |
| --- | --- | --- | --- |
| F30 | Released | Region counts | 9.4.0. Region joins now omit unmatched keys from the automatic colour scale and withhold duplicate measurements. Count and metric zero have separate labels. |
| F31 | Released | Multiple map picks | 9.4.0. Sharjah and Dubai remain selected after reopening. Node 22 and 24 passed 48 UAE client and 43 host cases each. |
| F32 | Released | Shared map frame | 9.4.0. CDC Albers fit matched 51 paths and every pixel. The viewport updated only the map in context. |
| F33 | Released | Map navigation | 9.4.0. Pan, zoom, pinch, history and selection checks passed. An old pointer requires a new context. |
| F34 | Released | Spatial filters | 9.4.0. Box, lasso, radius and viewport filters passed pointer and keyboard checks. Routes and lassos passed 12,960 comparisons. |
| F35 | Released | Map execution adapters | 9.4.0. Memory, DuckDB-WASM and a SQLite host agreed on 1M records. Cancellation and incomplete replies covered. |
| F36 | Released | Candlesticks | 9.5.0. Four measured prices, unchanged closes, gaps and selection tested. |
| F37 | Released | Shared numeric references | 9.5.0. Fixed, mean and median guides tested on chart and frame domains. |
| F38 | Released | Context Binding | 9.5.0. Tested count changes, privacy and refusal of expired marks. |
| F39 | Released | Highcharts | 9.5.0. Tested single SVG series, redraw failure and destruction. |
| F40 | Released | visx | 9.5.0. Tested layout commits, stale refs and Strict Mode cleanup. |
| F41 | Released | D3 | 9.5.0. Tested keyed joins and interrupted transitions. |
| F42 | Released | ECharts | 9.5.0. Tested SVG scatter coordinates, hidden and ambiguous points. |
| F43 | Released | External chart examples | 9.5.0. Chromium verified 12 pointer targets and context updates across four renderers. |
| F44 | Released | History Binding | 9.5.0. Load the model, bookmarks and navigation independently. |
| F45 | Released | Indexed history | 9.5.0. Read ancestors in bounded pages and discard stale results. |
| F46 | Released | Time bar | 9.5.0. Shared visible steps, refusal and retry rules. |
| F47 | Released | Native and external charts | 9.5.0. A native bar and D3 replayed the same branches in Chromium. |
| F48 | Released | Four-renderer demo | 9.5.0. Chromium verified forks, replay and the on-demand reader in the companion example. |
| F49 | Released | Shared chart reader | 9.5.0. Both readers got 4 → 6 on fixed D3 axes. Scroll, horizontal units, omissions and focus during redraw passed on Nodes 22 and 24. |
| F50 | Released | Infographic blocks | 9.5.0. Icon arrays and comparison figures passed keyboard, unit and point-only checks. |
| F51 | Released | Accessibility benchmark | 9.5.0. 15 Chromium scenarios and a count check passed. Manual speech checks remain open. |
| F52 | Released | Shared reader demo | 9.5.0. At 320 and 1,120 px, the table and assistant agreed on measured zero, unavailable values and recovery. |
| F53 | Released | Nearby marks and region selection | 10.0.0. [The reference test](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/src/interaction/search/parity.test.ts) compares four strategies on 192 generated cases with duplicate coordinates, excluded points and ties. The comparison demo passed at 320, 390 and 1,420 px. The installed example passed on Nodes 22 and 24. |
| F54 | Released | Project gestures in SVG coordinates | 10.1.0. Eight transformed drags returned 20–80. Replaying after a resize restored the same keys. |
| F55 | Released | Preserve gaps and endpoints | 10.1.0. Both missing and log-excluded observations split the test line into two runs with four endpoints. |
| F56 | Released | Signed measures | 10.1.0. Negative and positive bars extend from zero. Invalid counts are disclosed. |
| F57 | Released | Stable mean | 10.1.0. Cancellation permutations agree with the profiler. Two 1e308 inputs retain a finite mean. |
| F58 | Released | Intraday axes | 10.1.0. Tests cover UTC labels, repeated local times, narrow axes and timestamp windows. |
| F59 | Released | Dense plots | 10.1.0. Tested 100,000 observations in SVG, Canvas and WebGL with a linked chart and context. |
| F60 | Released | Geometry and timestamps | 10.1.0. A scan and a packed tree found the same 512 hits across 300 queries. Time search kept ties. |
| F61 | Released | Accessible selection | 10.1.0. Keyboard and touch, typed keys, read-only views, incremental context and Studio replay passed locally. Manual speech testing is separate. |
| F62 | Released | Ordered data updates | 10.1.0. The feed waited for a missing version and retired a drag on the old plot. |
| F63 | Released | Custom XY layers | 10.1.0. A changed confidence bound updated the description at fixed scales. Point and edge tests passed. |
| F64 | Released | Theme consistency | 10.1.0. All five checks passed in focused tests. Narrow layouts and keyboard focus were checked in Chromium. |
| F65 | Released | Repaint without a layout pass | 10.1.0. Six palette states per renderer passed. One Canvas path build, one WebGL upload and link, selection retained. |
| F66 | Released | Prepared data and indexes | 10.1.0. Prepared snapshots reuse geometry and the pick index. Both Node versions matched 1,600 reference plots. |
| F67 | Released | Budgeted line sampling | 10.1.0. Each Node version passed 1,200 randomized bucket windows for order, exact source IDs, gaps and budget. |
| F68 | Released | Accessible presets | 10.1.0. Light and dark presets passed tests for label, focus and series contrast. The interactive demo switched presets at 320, 390 and 1280 px. |
| F69 | Released | Browser and device measurements | 10.1.0. The 764 chart updates, 180 paired updates and 80 live corrections completed. Apple Metal and emulated touch kept the selection. All three demo widths passed. |
| F70 | Released | DuckDB resource limits | Both Node versions passed 146 focused tests. Six bytes admitted and five refused in Chromium. 11.0.0. |
| F71 | Released | Plain JS execution adapters | Tested cancellation, queue limits, disposal and delayed completion. The local archive resolved 72 entries. 11.0.0. |
| F72 | Released | Background line projection | Real workers and direct plots matched for sorted and shuffled samples. 11.0.0. |
| F73 | Released | Background point index | Four query types matched a scan including ties. Three browser widths restored the same picks. 11.0.0. |
| F74 | Released | Automatic placement | Auto kept an ordered line inline at 100,000 rows and offloaded it at 150,000, with the index still local. 11.0.0. |
| F75 | Released | OffscreenCanvas | Twelve image pairs matched Canvas. Tested keyboard, fallback and stale frames. 11.0.0. |
| F76 | Released | Headless dense plots | The headless example ran in Node. Core and UI share one implementation. 11.0.0. |
| F77 | Released | Interaction rules | 543 focused tests passed. All 9,792 measured queries matched a full scan. 11.0.0. |
| F78 | Released | Shared numeric rules | 105 tests passed across dense plots, reference means, compensated sums and time ranges. 11.0.0. |
| F79 | Released | Runtime navigation | Thirteen session folders have guides and adjacent tests. The relocated assertions match their originals. 11.0.0. |
| F80 | Released | Dashboard definitions | 2,119 focused tests passed, including five existing interaction cases. 11.0.0. |
| F81 | Released | Session adapter | 414 adapter tests passed. SessionView now uses a small facade. 11.0.0. |
| F82 | Released | Small core modules | Retained the baseline of zero static cycles. Core imports checked independently of the UI. No production file exceeds 400 lines. 11.0.0. |
| F83 | Released | Thin chart adapters | 3,232 adapter and component tests passed. The architecture checks now need two fewer exceptions. 11.0.0. |
| F84 | Released | Lazy entries | All 751 prior UI names remain available. All eight built entry points checked against their declarations. 11.0.0. |
| F85 | Released | Package footprint | Removing duplicate source text from source maps reduced the archive. Both consumer profiles passed bundle checks. The isolated host ran without React on Node 22 and 24. 11.0.0. |
| F86 | Released | Integrated verification | Both the library and Studio passed their local suites with one configured skip in the library. Both reached 100% coverage on all four measures. Four demos passed at three widths. 11.0.0. |
| F87 | Released | Queue admission | 16 simultaneous jobs and a 40 MB replacement passed. Three extra controls preserved prior work when a replacement could not fit. 11.0.0. |
| F88 | Released | Worker startup | Three 60,000-point builds completed in slices after one blocked worker startup. No dispatched job was replayed. 11.0.0. |
| F89 | Released | DuckDB startup | Timed-out startup recovered within budget. Late handles closed once. Named array properties were refused and missing values kept their byte cost. 11.0.0. |
| F90 | Released | Keyboard focus | The busy control kept focus in both the worker success and Canvas fallback paths. All 90 dense checks passed on Node 22 and 24. 11.0.0. |
| F91 | Released | Unkeyed tables | The same row is selectable with a declared key. The unkeyed case explains the missing key and records no step. 11.0.0. |
| F92 | Released | Automatic placement | Policy tests keep ordered lines through 100,000 rows inline. Unsorted lines and point trees still use the configurable 50,000 threshold. 11.0.0. |
| F93 | Released | M4 semantics | Separated pixel columns from the budgeted envelope and retained the legacy alias. The dense tests cover both routes. 11.0.0. |
| F94 | Released | Spatial index | Static tree from 512 points. Both Nodes passed all four search families and the sparse-to-dense case. 11.0.0. |
| F95 | Released | Keyboard navigation | The focused control recovers after filtering. Both Nodes passed the search and keyboard suite. 11.0.0. |
| F96 | Released | Dependency guard | A TypeScript scan checks core modules, including type imports, lazy imports, re-exports and require. The negative controls are caught. 11.0.0. |
| F97 | Released | Design notes and migrations | Design notes moved from 35 forwarding paths into implementation guides. Updated the Studio setup, chooser, migration notes and controls. 11.0.0. |
| F98 | Released | Reproducible timings | Clean source 6bf18e5a. Two mixed runs and the 9,792-query matrix matched scans. All 332 records include their clean source revision. 11.0.0. |
| F99 | Released | Full integration | 32,285 library tests passed with one configured skip. Studio passed 872. Both reached 100% coverage. Four demos passed at three widths and both offline installs passed. 11.0.0. |
| F116 | Released | Go inside a box in the ready network chart | [A whole page to copy](../ui/src/charts/VizNetwork/README.md#going-inside-a-box), and [the same shop in Node](../examples/network-inside.mjs). `networkMaps` hands the chart the open map, and each press is one ordinary select through the chart's own `emit`. Random walks on random tables check every map against a second, slower way to it. A dashboard without `levels` keeps its record, its revision and its drawing byte for byte. One browser test walks in and out in light, dark and forced colours, on a phone and a desk. `npm run bench:inside` times a press. Released in 11.4.0. |
| F115 | Released | Kinds of edges in the ready network chart | [One guide](../ui/src/charts/edgeKinds/README.md): one column gives each kind of edge its own line and an entry in a legend to press. A kind keeps its line in a filter, a step back in time and a replay, held by 2,300 generated cases and one real session. Looked at in light, dark and forced colours, also with F113: on a map that scrolls the legend stays under it, and an exported picture holds both. Released in 11.4.0. |
| F114 | Released | Go inside a box of a network | For a drawing of your own: [a small shop](../ui/src/binding/network/README.md#going-inside-a-box) with a path on top and a list of faults that follows. A step inside is one ordinary select. Random gestures on random tables check every map against a second, slower way to it. A browser test reads the path in light, dark and forced colours, on a phone and a desk. The ready chart is F116. Released in 11.4.0. |
| F113 | Released | Boxes on a map the chart lays out | [One example to copy](../ui/src/charts/VizNetwork/README.md#boxes-on-a-map-the-chart-lays-out): two plain tables, `boxNode()` and `autoLayout(layered)`. 120 random maps keep every text and every line where it belongs. A real session on text and on number keys presses, goes back in time and replays to the same map, with nothing about places in the record. It takes the kinds of F115, over 250 generated mixes. One browser test looks at light, dark and forced colours. Released in 11.4.0. |
| F112 | Released | Arrows and pressable edges in the ready network chart | [One guide](../ui/src/charts/VizNetwork/README.md) for `VizNetwork`: a declared direction draws arrows, one prop makes edges selectable, two slots take your own SVG. Without them the chart keeps the bytes of 11.2.0, held by 480 generated cases. A real session presses, walks, goes back in time and replays to the same drawing. Released in 11.3.0. |
| F111 | Released | Draw your own network | [One short program](../ui/src/binding/network/README.md) from two tables to a drawing you can press, walk and hear. [Press one in D3 and on a canvas](https://footprintjs.github.io/vizfootprint-demos/recipes/network/#draw). [One browser test](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/demo/network/README.md) puts React, D3 and a canvas through the same mouse, touch and keyboard gestures, on text and on number keys. The recorded steps and the words match after each one. Released in 11.3.0. |
| F110 | Released | Roll up across a relation | `rollup` puts measures of another table's rows on each row they point at, along one declared relation. [Loans on books](../examples/roll-up.mjs). Generated tables check it against a loop over every pair of rows and against `aggregate`. A key held as two types is refused. Released in 11.3.0. |
| F109 | Released | Boxes inside boxes | A table declares [which columns say what a row is inside of](../src/def/README.md#levels-what-a-row-is-inside-of), and an assistant opens a box with an ordinary select. Generated tables check every map, line and pick against a second, slower way. A definition without levels keeps the bytes of 11.2.0. The drawings that open a box came with 11.4.0, in F114 and F116. Released in 11.3.0. |
| F108 | Released | Layouts by name | `layered` reads from top to bottom, `grid` in rows and columns, `stress` by distance. [One example of each](../examples/network-layouts.mjs). Generated networks check that no two nodes overlap and that only an edge of a circle points up. The positions of `stress` keep the bytes of 11.1.0. A layout of your own can fill in the public type `NetworkLayout`. A dashboard cannot name it yet. Released in 11.3.0. |
| F107 | Released | Direction of an edge | Relations declare which end is the source. [Two walks](../src/session/README.md#upstream-and-downstream) follow the edges upstream and downstream. [Try them on a small café](https://footprintjs.github.io/vizfootprint-demos/recipes/network/). Generated maps check that the rows kept are the edges walked. The three earlier walks keep the bytes of 11.1.0. Released in 11.2.0. |
| F106 | Released | First use and installation | Installed examples passed on Node 22 and 24. Review added checks for prepared bars, gaps, units and session replay. See the [starter imports](../README.md#choose-a-starting-point). 11.1.0. |
| F101 | Released | Conversation dashboard | [State and replay](../src/conversation/README.md) · [Studio grid](../studio/src/conversation/README.md). 11.0.0. |
| F103 | Released | Conversation evidence and chart intent | Active chat, failed refresh, supplied statistics and withdrawal have focused regressions. [Grid and Story](../studio/src/conversation/README.md) · [Chart recommendations](../src/dashboardCharts/intent/README.md). Tested on Node 22 and 24. 11.0.0. |
| F100 | Released | Goal-based chart suggestions | [Eight goals](../src/dashboardCharts/intent/README.md) use the existing encoding rules. UAE and CDC passed three live goals and one unsupported question each with Haiku. Both kept the same observations when switching from line to scatter. 11.0.0. |
| F27 | Released | Geographic replay | 9.4.0. Node 22 and 24 Chromium restored 2024 and the map at step 3 of 7. Missing observations, withdrawal and stale targets passed on synthetic geography. |
| F28 | Released | Shared data time | 9.4.0. Keyboard, touch, cancellation and replay passed on Node 22 and 24. An agent’s year change cancels a pending user preview. The trend keeps all years. |
| F29 | Released | Group previews | 9.4.0. All 74 focused checks passed per Node 22 and 24. Ambiguous or incomplete groups stay unlit. Ending a guide restores the viewer’s current focus. |
| F22 | Released | Semantic marks | 9.3.0. Each observation has one target. Keyboard, zero, missing, clipping and duplicate cases passed. Narrow charts keep the category and series visible on separate lines. |
| F23 | Released | Coverage of declared layers | 9.3.0. 60 checks per Node 22 and 24. Declared missing or conflicting charts retire the prior turn. Declare required views above loading boundaries. |
| F24 | Released | Authorized context changes | 9.3.0. Rebuilt 4 → 6 for one and four marks. Old targets expired. Withdrawal and history loss passed. An empty layer kept its sibling readable in Chromium. |
| F25 | Released | Linked identity | 9.3.0. Cues survive unchanged React renders and retire on changed values. UAE tests cover record matching, previews, one-step selections and replay on Node 22 and 24. |
| F26 | Released | Lazy composition | 9.3.0. Clean installs passed Node 22 and 24. Chromium checked a lazy glyph with a built-in bar, linked pointing, resize recovery and CDC replay. Facets passed 54 cases per Node. |
| V8 | Released | Distinguish size from frequency | 9.2.0. A numeric histogram resolves the highest occupied interval separately from the tallest bins. Exact leaders require an analysis read. |
| V12 | Released | Respect the requested subset | 9.2.0. The guide separates selected and previous subjects and requires verification of a linked view’s filter. |
| V10 | Released | Share finding argument checks | 9.2.0. Check the selected tool vocabulary on the server and the current mark, scope and permissions on the page. |
| V13 | Released | Ask before adding a chart | 9.2.0. The dashboard guide distinguishes comparison questions from explicit requests to add a chart. |
| V14 | Released | Continue analysis after pointing | 9.2.0. A verified display can supply fixed guidance. A separate notice discloses unconfirmed highlights. |
| F21 | Released | Rebuild measured updates | 9.1.0. Chromium followed a value from 4 to 6, removed the previous leader and pointed to the new one. A human selection survived pointing. A lost base required a full read. |
| W1 | Released | Dashboard sheets | 9.0.0. Chromium opened the CDC sheets on demand. Cases kept step 5 of 6 while Weekly stayed at step 4. |
| W2 | Released | Split layout | 9.0.0. In Chromium the divider moved 50 → 55 → 49%. A 375 px viewport showed one sheet. Opening a third tab and widening restored the split. |
| W3 | Released | Cross-sheet stories | 9.0.0. Two saved CDC maps highlighted independently. Slide replay left both live cursors unchanged. Different measures withheld the difference. |
| W4 | Released | Sheet-aware context | 9.0.0. All five scripted adapters found the same leader. The Analyst landed a selection, analysis and bookmark on Weekly. Cases stayed at step 6. |
| F16 | Released | Range layers | 9.0.0. Chromium located both equal bounds separately. Moving 5 → 6 updated only the range layer and one measured endpoint. |
| F17 | Released | Faceted scatter | 9.0.0. 55 checks passed per Node. In Chromium a 15 → 20 update replaced one reading and retired the stale pointer. |
| F18 | Released | Custom charts | 9.0.0. At 375 px Chromium retired the 4 ms target, pointed at 6 ms and kept zero distinct from omissions. Click, Enter and Space matched. |
| F19 | Released | First install | 9.0.0. Eleven imports bundled without a database exception. The installed engine produced a lazy chunk. Example and image links are versioned. |
| F20 | Released | Renderer comparison | 9.0.0. Both dependency sets passed on Node 22 and 24 with 48 stale targets refused. |
| VZ1 | Released | Keep the agent host in the private demo | A clean root install builds without AgentFootprint. Both alternate demo installs shared one engine and reader. The full root and Studio suites passed on Node 24. [Demo setup](guide/reference.md#demo-setup). Released in 8.2.0. |
| PTR2 | Released | [Single-point visibility](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/pointer/FOLLOW_UPS.md#single-points) | Held one highlight through the last check. Nine regression tests cover delivery, interruption and a newer turn. Released in 8.1.0. |
| C8 | Released | [External chart markers](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/examples/renderer-bridge/README.md) | Browser checks cover line and scatter points, renderer replacement and permission changes. Released in 8.1.0. |
| C9 | Released | [Smaller host setup](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/examples/host-walkthrough/README.md) | The installed walkthrough used one chart recipe and the current turn’s checked measurements. Decline, approval, pointing and replay passed. Released in 8.1.0. |
| M1 | Released | [Size-aware calculations](../src/data/calculation/README.md) | Node 22 and 24 passed the route, SQL and comparison tests. A million-row query returned one aggregate row. Released in 8.0.0. |
| PTR1 | Released | [Paired highlights](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/pointer/FOLLOW_UPS.md) | 149 tests passed per Node version. Both rings hold for 700 ms and clear before the host can move the chart. Released in 8.0.0. |
| CTX1 | Released | Faceted charts | 6.4.0. Filtering four points across two panels down to one point updated just the grid. |
| CTX2 | Released | Picture revisions and viewer permissions | 6.4.0. Selecting a map region sent 430 bytes of description instead of 1,485. Changing the dataset or losing the base forced a full read. |
| CTX3 | Released | Measurements at fixed axes | 6.4.0. Changing a value from 4 to 6 invalidated the old answer and updated the measurement even though the description stayed unchanged. |
| CTX4 | Released | Follow-ups in two host applications | 6.5.0. The [education example](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/demo/education/README.md) passed 41 tests on each Node version. A live follow-up reused eight freshly checked rows. A second host merged after 6,927 seeded and 6,112 SQLite checks. |
| F1 | Released | Charts hidden after first render | 6.5.0. [Collapsing a frame](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/examples/frame-foundations/README.md) to zero width or height retired the picture. Reveal registered once and rejected the stale pointer. |
| F2 | Released | Independent axis scales | 6.5.0. At 320 px the two-axis notice fits in 49 px. Chromium verified the visible warning, accessible name and each layer’s side, field and unit. |
| F3 | Released | Decorative overlays | 6.5.0. Click, drag, keyboard and pointer checks matched with and without a decoration. Overlay text remains accessible. |
| F4 | Released | Lazy chart imports | 6.5.0. The [lazy chart example](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/entries/README.md) mounted, hid and reopened at 240 px high. A delayed bar and a main-entry bar shared one dashboard and updated only the changed title. |
| F5 | Released | Renderer and chart responsibilities | 6.5.0. Seven [layer policy modules](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/contract/layers/README.md) and three [line modules](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/charts/line/README.md) own the extracted logic. All 18 line rendering comparisons matched on Node 22 and 24. |
| F6 | Released | Unchanged chart work | 6.5.0. One title change kept 31 of 32 [inspector snapshots](https://github.com/footprintjs/vizfootprint/blob/v12.1.1/ui/src/chartContext/README.md) stable. A synchronous 16-panel redraw published once. Snapshots and deltas matched across 2,500 seeded operations per Node version. |

**Historical loading baseline.** Before 10.0.0, in a minified ES2022 browser build with esbuild 0.28.1, importing only `createDashboardContext` through the full UI entry cost 73,417 gzip bytes. Building the store source alone cost 750 gzip bytes. Both measurements exclude React, React DOM, optional DuckDB and styles. The second figure is an experiment. For available imports see the [library index](../src/library.md).

When a task changes, update its row with the latest check and any remaining work. Record the release version when it ships. Run `npm run docs:generate` and `npm run docs:check` to refresh and verify the summary.
