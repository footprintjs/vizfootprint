# Point at marks in existing charts

The same two charts run in [VizBar](native.jsx), [Airbnb visx](visx.jsx) and [Highcharts](highcharts.js). In each example the host owns selection, keyboard input and viewer access. The screen tools can read the displayed measures and briefly point at one. Initially the two West bars have different values. One control makes them equal and adds a tie within Returns.

[See the measured page sizes, keyboard timings and pointing checks](MEASUREMENTS.md).

The [line and scatter example](points.jsx) also runs in visx and Highcharts.
Two samples have the same latency. The check targets the second sample,
then replaces its SVG marker at the same position with the same value.

## Run from local packages

Use Node 22 or 24, npm and a Playwright 1.61.1 Chromium installation. Build the core and UI archives from the same checkout as this example. To use a local Chrome executable instead, set `CHROME` to its full path.

```sh
node examples/renderer-bridge/smoke.mjs /path/to/core.tgz /path/to/ui.tgz
node examples/renderer-bridge/smoke.mjs /path/to/core.tgz /path/to/ui.tgz --matrix=current
```

Use the same core and UI archives for both runs. Each command creates a temporary project, installs the archives and [pinned example dependencies](matrix.mjs) with strict peer checks, compiles [the public TypeScript caller](contract.tsx), runs Chromium, prints JSON and removes the project. The `installed` section records the matrix, installed versions and SHA-256 of each archive. No server, model, external dataset or published Viz package is needed. The renderer libraries stay in the example install. Use your own Highcharts license as applicable.

| Matrix | visx shape and scale | Highcharts | FootPrintJS | Foottrace |
| --- | --- | --- | --- | --- |
| `matched` (default) | 3.12.0 | 12.6.2 | 14.0.0 | 2.2.0 |
| `current` | 4.0.0 | 13.1.1 | 15.0.0 | 3.3.1 |

Both use React 18.3.1. The default retains the original renderer versions and engine floor. Use `current` with a core archive that accepts FootPrintJS 15. Compare sizes within each run. The two matrices change both the renderer dependencies and the host engine.

For an interactive page append `native`, `visx` or `highcharts` to the command. Try this with the keyboard alone.

1. Tab to **Read charts** and press Enter. Tab to **Point to first leader** and press Enter again. The ring lands on West in Returns, leaving focus on the button.
2. Turn on **Tie values**. Both West bars now show 12, as does South in Returns. Shift+Tab back to read. The answer names both leaders. Pointing picks the first in display order, West in Returns.
3. Turn on **Hide West**. Pointing with the old result asks for fresh context. Read again and point to South. Revoking access clears an active highlight and blocks new reads.
4. Tab to a bar. Press Enter to select and Space to clear. The Highcharts example supplies its own keyboard buttons on the SVG marks. It disables Highcharts’ separate accessibility module.

## Bind a chart

The [host](dashboard.js) registers each approved chart with `createVizScreenTools` from `vizfootprint-ui/pointer`. In your application, change `revision()` whenever the viewer, grant, data or history changes. Return null while access is unavailable. Dispose the tools when the viewer leaves. The example advances the revision and calls `reset()` on filter, tie, resize and access changes. **Change sales** deliberately keeps the revision stable to test the independent picture check.

**Highcharts** uses the mounted single-series categorical SVG column or bar chart.

```js
const stop = attachHighcharts(tools.marks(viewId), chart, Highcharts.addEvent);
```

Use string categories and a distinct x position per point. Attach after the initial draw. The adapter follows render events and detaches on destroy. Call `stop()` to stop sharing earlier. The adapter reads each point’s own graphic, category, y value and selection. It skips hidden, null and out-of-range points in the current series window. A pending value update requires redraw. Use settled charts with animation disabled. Stacked, boosted, grouped and custom transformed plots are outside this example.

**visx** uses the React refs of the SVG and its actual Bar rectangles.

```jsx
const refs = useMemo(() => attachVisx(screen), [screen]);
return <svg ref={refs.root}>
  {rows.map(row => <Bar key={row.id} {...geometry(row)}
    innerRef={refs.bar({ key: row.id, label: row.category, measure: row.count })} />)}
</svg>;
```

Pass `tools.marks(viewId)` as `screen`. Bind only the visible bars you intend to share. Supply distinct keys and labels and, if drawn, the current `outline` of each bar. Keys and element references stay in the browser. Unmounting the root detaches the reader.

## Bind line or scatter points

**Highcharts** needs one settled `line` or `scatter` series with visible individual SVG markers. Set `marker.enabled` to `true` and disable animation. The opt-in below shares each point’s string category or numeric x as its label and y as its measure. Use it only when those values are approved for sharing. Keep x values and labels unique within a chart. The adapter refuses a series with a missing marker for an in-range sample.

```js
const stop = attachHighcharts(tools.marks(viewId), chart, Highcharts.addEvent, { marks: 'points' });
```

**visx** uses the same stable refs and SVG root as the bar example. Bind one `Circle` for each approved sample. Leave the connecting `LinePath` unbound.

```jsx
<Circle cx={x(sample)} cy={y(sample)} r={6}
  innerRef={refs.point({ key: sample.id, label: String(sample.seconds), measure: sample.ms })} />
```

The [point checks](pointChecks.mjs) run in the default smoke command at 375 px. The `points` results cover four renderer and chart combinations. They check the exact hit element, refusal of a stale pointer after replacement, a fresh hit, revoked and restored access, and teardown. The bar timing measurements below exclude these separate checks.

## Reading the benchmark

The [browser checks](checks.mjs) traverse real controls with Tab and Shift+Tab. Each renderer must land five highlights on the expected Returns bars at 1050 and 375 px, preserve focus and selection, retire four stale targets, and refuse an obstructed target. The runner also checks paging, teardown, clipped Highcharts columns and a delayed redraw. Any failed check stops the run. The context digest replaces the fresh snapshot and its prefix in mark IDs with zeros so you can compare the remaining bytes. These checks count stale pointers only. No session writes or model calls occur.

A fluid SVG can fit the phone before the browser delivers `resize`. The [resize check](resize.mjs) arms before each viewport change and waits for both the browser event and the two SVG widths. On the phone it then verifies the old highlight has cleared and the old point requires a fresh read. Back on desktop it verifies focus and selection. These checks run outside the timing samples.

- **Size** reports minified JavaScript in bytes before and after gzip at level 9. Add the separately reported shared HTML and CSS for the application total. The HTML includes its stylesheet and script references. Plain draws both charts with keyboard selection. Connected adds the screen tools and demo controls.
- **Browser tasks** use [six fresh page pairs](measure.mjs) per renderer in one browser, alternating which arm loads first. Chromium serves the same HTML and CSS and the chosen bundle from memory. Ready runs from navigation start through load, font readiness and two animation frames. All eight bars must be reachable by hit test and tabbable. This excludes network and browser launch. Six samples make ready p95 the slowest load.
- **Interaction** starts at the trusted keydown timestamp. Two animation frames later the focused bar must have the requested pressed state, or the highlight must hit the exact target. This allows a paint opportunity without measuring physical display latency. Each page toggles Returns West twice with Enter and Space. Each connected page also reads once and points four times. A passing run records 24 selections per arm and 24 point checks per renderer. The paired deltas subtract the plain observation from its connected counterpart at the same pair and key position. All p95 figures use nearest rank.
- **Scripting** lists separate read, immediate point and forced-layout redraw timings. Median and p95 summarize 30 batch means of ten calls each after five warmup batches.

Keep the JSON and the archive hashes with your measurements. Local differences on eight bars depend on the browser, display cadence and machine load. Avoid general speed rankings.
