# Charts

[Select nearby marks](nearby/README.md) with a pointer, keyboard or authorized command. Follow context changes and replay a selection by row key.

The React charts draw the data and encodings a caller supplies. For example, give the bar a count for each category. If a linked view highlights part of a bar, pass the separately computed highlighted count in `highlight`.

```tsx
import { VizBar, VizTheme } from 'vizfootprint/ui';
import 'vizfootprint/ui/styles.css';

<VizTheme>
  <VizBar field="region" data={[{ category: 'East', count: 3 }]}
    highlight={[{ category: 'East', count: 1 }]} />
</VizTheme>
```

`VizTheme` is the root the stylesheet looks for. Outside a root (it, a cockpit, or an element of yours with `className="vzf"`) a chart has no colours and no layout. One root around a whole page is enough.

A bar counts rows until you say what it measures. Give it a `measure`, and the chart is named by it and its values carry the unit: `measure={{ field: 'delayed_share', label: 'Share delayed', unit: '%' }}` is named `Share delayed by region` and writes `13.3%` over a bar. A unit that is a word stays out of the plot and is said in each bar's name and tooltip (`3,775 flights`). A bar drawn through the renderer contract is told the same way: `barRenderer({ countField: 'delayed_share', measure: { … } })`.

For a signed change, pass `measure={{ field: 'change', unit: 'ms' }}` and a datum such as `{ category: 'A', count: -5, rowCount: 1 }`. The bar starts at zero and extends downward. The separate `rowCount` tells hover how many rows it represents. A fixed measurement domain includes zero and clips the visible bar at the plot edge. The chart warns about clipped measurements and withholds them from screen tools. Without `measure`, a negative row count leaves an empty slot and a warning.

To let a teammate read and point at an ungrouped bar, pass `screen={tools.bar('requests')}` with the registered `viewId="requests"` and category field. The tool reads the rendered count and outline directly. The [two-tool example](../pointer/README.md#let-a-teammate-read-a-bar-chart-and-point-at-it) shows how to share the chart and retire its snapshot.

The [chart index](index.ts) exports the bar, line, histogram, box plot, scatter, heatmap, map, network and table components, plus the frame and encoding picker. [Bar props](barProps.ts) describe the data and event callbacks. The [highlighted counts guide](share/README.md) explains how a missing count differs from zero, and the [table guide](VizTable/README.md) covers sort and layout decisions.

For fixed measurements in conversation panels, pass [`measurement`](measurement.ts) to a line, scatter, histogram or bar. Keep the field bindings and units consistent with the supplied result. The axes remain labeled and do not offer an encoding picker. See the [percentile example](VizLine/README.md#plot-a-supplied-statistic). A histogram takes the admitted `view.bins` directly, so the displayed counts and keyboard intervals use the same edges as the validated observations.

The [line-end labels guide](lineEnds/README.md) describes how to label a series at its last drawn end.

The [line series selection guide](lineSelection/README.md) covers picking a plotted series by its data value with a mouse or keyboard.

Read the [renderer contract](../contract/README.md) to mount a chart on a session and route its emissions. Read the [primitives guide](../primitives/README.md) to reuse an axis or gesture in a new chart.

An axis prints the label and unit a person declared for its column. Hand the chart the column projection (`columns`, the session's `ColumnView` list) and a column declared `{ label: 'Mass', unit: 'kg' }` is titled `Mass (kg)` on its axis and in the chart's name, the way Vega-Lite writes an axis `title`. With nothing declared the markup is what it always was. A declared title longer than its axis is cut the way a slanted tick is (its head and an ellipsis), and the whole title stays in a `<title>` and in the axis button's name. A caller's own `xLabel`, `yLabel` or `label` still wins. The words come from one owner, [axisTitle.ts](axisTitle.ts) over the library's `columnTitle`. A chart drawn through the renderer contract is handed the same words as `fieldLabels` (`RenderState.fieldLabels`, protocol 2.3), which the six charts take as an optional prop of that name and read for the titles per field (a field's entry there wins over its entry in `columns`, a field it does not name is still titled from `columns`, and a caller's own words win over both); a host fills the state with [`renderFieldLabelsOn(columns, table, encodings)`](fieldLabels.ts), beside `renderHoverOn`, so one view prints the same axis words whichever way it is mounted. A label or unit that holds a right-to-left word or a hidden direction control is isolated by `columnTitle` (U+2068 … U+2069, invisible), so it cannot turn its unit round; a plain title is unchanged.

A frame with a shared y span draws a target on its last bound layer. For example,
a per-layer guide can still show one shared y span; its target omits `layerId`.
For separate local scales name the bound layer. Histogram bins and targets
use the same linear count scale, with zero at the baseline.

For two y axes, the [frame](VizFrame.tsx) places the first `ownY` layer on the left and the second on the right.
The stock renderer supplies a caution for independent scales. It wraps beneath the x axis and is part of the
frame's accessible name. The caption grows with the text. If very long names need more than half the frame,
the note can be focused and scrolled. A shared scale drawn twice needs no caution.

The frame's dashboard `details.yScales` reads `independent` or `shared`. The keys `leftLayer`, `leftField`,
`leftUnit` and their right-side counterparts name the two bindings. The `caution` key carries the same notice
when present. For custom render callbacks, supply `yChannel: { field: 'temperature', unit: '°C' }` on each
layer and pass the independent-scale caution as `words` on the frame. Undeclared fields and units stay absent.

Use `overlay` for a note or decoration over the plot. Presses and brushes go through the decoration to
the marks underneath. Give meaningful notes an accessible name and omit focusable controls from this slot.
To draw interactive marks above other marks, supply another data layer.

A scatter can name individual points from their source rows with `labelField`.
See [scatter point labels](scatterLabels/README.md) for the React and renderer options and how crowded points are handled.

A chart given too little width or height to draw its plot readably is refused in words naming only the side that is short and the least size that draws (`this scatter plot is 320 px wide and 63 px tall, too short to draw its plot readably — give it a height of at least 86 px at this width.`), never drawn with marks at no size, a negative one or mirrored, or with its axis labels on each other. Every chart asks [one owner](refusal/README.md), along both axes, with its own tick rule.

A mounted frame collects every chart notice (outside-axis, pointer-crowding, logarithm and zero-guide) in [one warning list](frameWarnings/README.md). For example, two point layers with the same warning share one entry that names both layers. Static HTML carries the original mark warnings until hydration. A plain view drawn by its renderer has the same list, and `warningPlacement: 'badge'` puts either one behind a button in the chart's corner.

A [window](window/README.md) is the range of x (a line) or of x and y (a scatter) a view shows: the marks outside it are clipped at the plot's edge, never dropped; the chart says so on screen and offers a reset. A person zooms a scatter and a line over a run of numbers by hand (Ctrl or ⌘ with the wheel, a pinch, a drag with Shift held, keys), and each gesture is one recorded act. The reset is the control on the chart and the `0` key; a double-click is two clicks, as before.

Use `dots="ends"` on a line to mark the ends of each continuous run. See [line markers](lineDots/README.md) for gaps, singletons and the stock renderer options.

A [line legend](lineLegend/README.md) can show selected series names or be hidden while every series stays drawn. A scatter coloured by a group draws [the legend](legend/README.md) the line draws: each group, its count of points, `n of m` under a selection made elsewhere, cut at a stated bound, and with `selectGroups` a press that selects the group.

A press on a histogram bar lands the bin rule as a range, `[x0, { exclusive: x1 }]`, and `[x0, x1]` on the bar with the highest edges, whatever order the host gave the bins in. So a press selects the rows the bar counts when the host counted them as the library's `equalWidthBins` and d3-array's `bin` do: `[x0, x1)`, the last bin closed. A bar says "click to clear", and is `aria-pressed`, only when its press would clear: when the range in force is the range its press lands. A bar drawn inside a wider range, or inside a closed range recorded before this rule, is outlined but not pressed, and its press selects that bar alone.

A press on a heatmap cell lands the same rule on its binned side, `[[x0, { exclusive: x1 }], y]`, and `[[x0, x1], y]` on the column with the highest edges, whatever order the host gave the cells in; the other side is the row's own value. Every cell inside the cell in force is outlined: its row is the y value in force and its column lies inside the x range in force, by position, each end placed at its value. A cell says "click to clear", and is `aria-pressed`, only when its press would clear: when the range in force is the range its press lands. So a cell in force recorded as a closed range, by an agent or before this rule, or a range wider than one column, is outlined on every cell it covers, and a press on one of them selects that cell alone.

A date is read by the library's one reader of a date cell (`momentOf`, through `epochOf` in `../primitives/scales.ts`), the rule a range compares its ends by: a date-time with no zone is UTC, and `Jan 5 2020` or `2024-02-30` names no moment. So a bar, a dot and a brush stand where a range selects, in every zone, and tick labels are UTC days. A line counts the dated points it cannot place and says so (`undatedNote`, in the warnings and the accessible name); a point whose x cell is missing (`null` / `undefined`) is counted apart, in the doors' words (`noValueNote`: "has no value to draw").

Known limit, for the histogram and the heatmap: a bucket the chart cannot place (an edge that is not a date it can read, or one at or below zero on a logarithmic axis) is not drawn, so it is not a bar or a column, and the last DRAWN one is the one whose press keeps its top edge.

A selected histogram bin wears an ink outline. A bin that counts nothing draws a bar of no height, which a browser does not draw, stroke and all, so its selection is a 4 px outline on the baseline ([`selectedBin.tsx`](selectedBin.tsx)); its words and axis still say zero.

Give a bar `groupField` and a datum per category and group, and it draws the groups side by side in each band; give a histogram `groupField` and a bin per edge pair and group, and it overlays each group as an outline step. The renderers do the same when the view binds `group`. See [groups](groups/README.md) for the order, the limit and what each one says.

Use `scatterRenderer({ brushAxis: 'y' })` when a drag should select a range on the vertical axis, and `brushAxis: 'xy'` when it should select a box. The same setting works on `<VizScatter>` and on a point layer in `layeredRenderer`. On one axis, both drag directions emit one interval on the currently bound numeric field, with the lower data value first. A box emits ONE `cell` on the two bound fields, `[x, y]`, each side `[lo, hi]` with the lower data value first: the same clause an agent's `select` with `fields: [x, y]` lands. A movement shorter than four SVG units along an axis the brush measures clears the selection. An omitted axis, an explicit `'x'` or any other value uses the horizontal brush, exactly as before. These are d3-brush's `brushX`, `brushY` and `brush`, and Vega-Lite's interval `encodings: ['x']`, `['y']` and `['x', 'y']`.

A brushing chart draws the range its own selection holds. The histogram, the line on a run of numbers or dates, and the scatter read their own clause from the `selection` they are handed at every render, through [one owner](../primitives/rangeInForce.ts) (`inForceOn`). A range an agent set, a restored session, a step back or forward and a clear are all drawn as the record holds them, and a drag is drawn only while it lasts. A range that reaches past the axis is cut at the plot's edge with a dashed end and `data-continues` names that end; an end that leaves its value out is drawn as a hollow circle and `data-excludes` names it; a range the chart cannot draw is said in its accessible name. A scatter draws a `cell` on its two fields as a box. A line over a band reads its match as outlined slots, so it keeps no band after a drag.

The same charts, given `onEmit`, have a keyboard path, as a multi-thumb slider: each end of the range is a thumb and its own tab stop (two for a range, four for a scatter's box), named by the axis's declared title and saying the bound the record holds, even past the drawn axis. An arrow moves a thumb one step (what the drag snaps to: a bucket edge, a data date, a slot, or else a hundredth of the axis), Page Up and Page Down ten, Home and End to its limits, which follow the other thumb; a value is written in the axis's own format, to the precision of one step. Moving a thumb is a preview; Enter lands it as the same act a drag lands, keeping a bound not moved as recorded, and lands nothing when nothing changed; Escape puts back the range in force; Delete or Backspace clears it, as a tap on the plot does. A range in force partly or wholly past the drawn axis (or a scatter's window) keeps its thumbs: an end past the axis moves from where it is, by the same step, in data units, says "beyond the drawn axis", and lands the bound it says in the record's own type (on a run of dates, the data's own date; on a histogram, the bucket edge); the recorded range is never cut to the axis. A key range the chart makes nothing of (a run span that covers no value, a histogram range that covers no bucket) lands nothing: the preview stays and the live region says why. A range wholly past one end is drawn as a dashed marker at that end. Keys can land a range narrower than the 4-unit drag a pointer needs. With nothing in force the path is one button, "Select a range of …", that starts a preview. A chart without `onEmit` has no path, and still draws the range in force. A chart with the path is a `role="group"`, so its controls are reachable. See [the keyboard brush](../primitives/brushKeys.tsx).

A scatter, line, histogram or bar that draws no mark (no rows, every row filtered out, or every cell missing or unreadable) draws no tick on an axis it has no domain for: it keeps its frame and axis titles, says why in the middle of the plot, and adds the same words to its accessible name ("scatter of y against x — nothing is drawn: no rows"). A domain the host gives (`domain`, or a recorded window) is still ticked when it is a span: two different finite numbers, both above zero on a logarithmic axis. The histogram is the exception: its ticks are its bin edges, so with no bin it draws no tick even over a host domain. The name and the note say one sentence. A scatter's own extent comes from the points it draws, so a row it does not draw stretches no axis. A mark at a position that is not a number is never drawn: a bar whose count is missing or not a finite number draws no bar and no label, a scatter point whose coordinate is missing or not a number draws no circle, and a line's value that is missing or not a finite number is no part of its mean, so a position left with none breaks its path (d3's `line.defined`); the chart counts these rows whether or not it draws, in one sentence in the doors' words, said alike in its name, its margin note and a frame's warnings, a missing cell ("no value to draw") apart from one that cannot be placed as a number. A host that drew the rows through the marks doors passes what they left out as `undrawn` (`UndrawnRows`), and the note says it in the doors' words. See [nothing drawn](../primitives/nothingDrawn.tsx).

The scatter and the line keep their marks in [three layers](markLayers/README.md): all the marks, the selection and the hover. A hover or a selection change writes only the marks whose look changed, and past 10,000 points the marks are drawn in slices over several frames while the chart says, in its name and in the picture, how many are drawn. Their optional `draw` prop sets the slice rule, the scheduler and the clock.

The scatter, line, bar, histogram and table take part in the contract's coordinated hover through [one owner](hover/README.md); a table row is a mark of one row, named by its id (text, or a number no further than 2^53 - 1 from zero or a bigint, read as its text: `1` and `1n` are the row `'1'`). Give each datum its rows' ids in `rowIds`, one entry per row, and pass `hover={hoverPort(keys, onHover)}`: a mark whose rows the host is hovering wears an outline (dashed unless every one of its rows is hovered), and the pointer or keyboard focus on a mark calls `onHover` with its ids, then `null` when nothing is pointed at or focused.

Every built-in chart answers a host that asks where something is on screen through [one port](locate/README.md). Pass `locate={port}` (`locatePort()`), then ask `port.locate({ kind: 'value', channel: 'x', value: 12 })`, a range, a box, or a mark by its row id, category, bin or cell (a heatmap cell by its bucket and row, a box plot's box by its category, a network node by its id, a map region by its name): the chart applies its own scales at that moment and answers in viewport CSS pixels, or says in words why there is no place (a value outside the domain, a mark not drawn yet). A chart given no port does no work for it and draws the same markup.

Every built-in chart also marks where it names a column, so a host's pointer can show a look at a whole column there: `data-vzf` with `data-field` on the axis titles (`axis-title`, the scatter, line, bar, histogram, heatmap, box plot and a layered frame's merged axes where every layer draws one column), on a legend (`legend`, the scatter's colour field, the line's series field), on a table's headers and on the Sheet's (`column-header`), and on a map's field label (`field-title`). The network names no column, and neither does a grouped bar's or histogram's group key (its press selects the category, not the group). These are DOM hooks, as a D3 chart is selected by its class names; [the pointer](../pointer/README.md) asks for them, and `../pointer/columnLook.charts.test.tsx` renders every chart to check that they agree.

## A column name is any text

The table reads a row's key and cells by the library's reading law (`../contract/rowValues.ts` · `cellOf`).
