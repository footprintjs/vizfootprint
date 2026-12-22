# locate — a chart says where a thing is on screen

One job: answer **"where on screen is this value, range or mark?"** from the
chart's own scales, at the moment a host asks. A guided tour, an annotation a
host places, a replay or an on-screen pointer that shows an act where it
happens, and a test all need it. Before this folder each chart's scales were
private, so such a host could only read the drawn marks back out of the page
and guess the scale from them.

The port's type lives beside the renderer contract
([`../../contract/locate.ts`](../../contract/locate.ts)); this folder is the
charts' side of it.

| file | owns |
|---|---|
| `answer.ts` | the answer in the chart's own SVG units: a chart describes its scales and marks as drawn (`PlotGeometry`), and `answerIn` applies them to a question; `findMark` is the usual mark lookup (drawn, not drawn yet, not drawn, no such mark), and `drawnBox` says a box with a side that is not finite is not drawn |
| `dateValue.ts` | a value asked on a date axis: a number is an epoch; a string only when it names a moment by the library's one reader of a date cell (`momentOf`, the rule a range compares its ends by and the charts place their rows by) |
| `inView.ts` | where a table row is, as a part of it a person can see (`rowInView`, a pure read): the frame's view below the header cells stuck to its top, and the first cell the view shows at least `MIN_PRESS_WIDTH` (24 px, WCAG 2.2's minimum target size) wide, else the widest part shown, cut to the view; `scrolled-out` when no part of the row is in the view vertically, `not-laid-out` when the frame has no room, `not-drawn` when no cell of the row shows. `revealRow` is the separate step the port's `reveal` runs: the least vertical scroll of the frame that shows the row whole (never sideways) |
| `scrolled.ts` | the same two steps for a mark in a frame that scrolls both ways, as a large network map does: `shownPart` reads, `bringIntoView` scrolls the least it takes. `portInFrame` puts both into a chart's port |
| `viewport.ts` | Map SVG units to viewport CSS pixels with `getScreenCTM` or the [shared viewBox transform](../../primitives/viewBox.ts). A zero-sized element has no map. |
| `press.ts` | Check the plot boundary (`insidePlot`) and reverse paint order (`topmostAt`). The [shared shape tests](../../../../src/interaction/contains.ts) handle rectangles, circles and even-odd ring fills. |
| [boundsIndex.ts](boundsIndex.ts) | `boundsIndex` finds the last drawn shape at a point. `categoryIndex` finds the first mark with a given name. For at least 128 marks, the third question (`BUILD_ON`) triggers an index build. |
| [boundsIndexGrid.ts](boundsIndexGrid.ts) | Narrow the search with the shared candidate grid. Fall back to scanning if the boxes overlap too much. Exact shape tests and paint order decide the hit in both cases. |
| [boundsIndexMap.ts](boundsIndexMap.ts) | `regionIndex` looks up names in the mapped regions but tests presses only against visible regions. It caches polygon bounds per region. |
| `useLocate.ts` | the chart's side of the port: `useLocator` attaches an answerer while the chart is mounted with a port and answers from its last COMMITTED render; `usePlotLocator` is the same for a chart drawn in SVG |
| `index.ts` | the one door the charts import |

## Example

```tsx
import { VizScatter, locatePort } from 'vizfootprint/ui';

const where = locatePort();
<VizScatter data={points} locate={where} />;

where.locate({ kind: 'value', channel: 'x', value: 12 });
// → { found: true, kind: 'position', point: { x, y } }   (viewport CSS pixels)
where.locate({ kind: 'mark', mark: { by: 'row', id: 'r7' } });
// → { found: true, kind: 'box', box: { left, top, width, height } }
where.locate({ kind: 'value', channel: 'x', value: 1e9 });  // far past the data
// → { found: false, reason: 'outside-domain',
//     words: "the x value 1000000000 has no place on screen: the value lies outside the scale's domain." }
```

## The questions and the answers

| question | answer |
|---|---|
| `{ kind: 'value', channel, value, field? }` | a position: along the channel, the value's place (a band's slot middle); across it, the edge the axis is drawn on (the plot's floor for `x`, the y axis's side for `y`) |
| `{ kind: 'range', channel, from, to, field? }` | a box: the range along the channel (whole slots on a band), the whole plot across it |
| `{ kind: 'box', x, y, xField?, yField? }` | a box: one range on each channel |
| `{ kind: 'mark', mark }` | the drawn mark's own box: by `row` id (the id the hover port speaks), by `category` (a bar, a box plot's box, a map's region, a legend entry; with an optional `field`), by `bin` (a histogram bin's `x0`), by `cell` (a heatmap's cell: `{ by: 'cell', x, y, xField?, yField? }`, each side one value or a range `[from, to]`) |

Every place is in viewport CSS pixels, the space `getBoundingClientRect` and
`clientX`/`clientY` use, so a host needs no knowledge of the chart's SVG
offset or viewBox. It is read when asked: after a scroll or a resize, ask
again.

**A pure read.** Asking moves nothing (no scroll, no focus), so a tour, an
annotation or an agent tool that asks never moves the person's page. The port's
separate `reveal(question)` step is the one that may: a chart with a view of
its own to scroll (the table's frame) hands `useLocator` a revealer beside its
answerer, and the pointer calls `reveal` once, before its first ask, never at
the press.

**Never a guess.** A value outside the domain is not clamped to the edge, and a
mark that is not drawn has no box. The answer is then `found: false` with one
reason of twelve (`NoPlaceReason`) and a sentence naming what is missing:
`not-mounted`, `no-plot`, `not-laid-out`, `not-answered`, `no-scale`,
`not-placeable`, `outside-domain`, `no-mark`, `not-drawn`, `not-drawn-yet`,
`other-field`, `scrolled-out`.

| reason | sentence after "… has no place on screen:" |
|---|---|
| `not-mounted` | no chart is answering this port |
| `no-plot` | the chart draws no plot |
| `not-laid-out` | the chart takes no room on the page |
| `not-answered` | this chart does not answer that question |
| `no-scale` | this chart draws no scale on that channel |
| `not-placeable` | the scale cannot place that value |
| `outside-domain` | the value lies outside the scale's domain |
| `no-mark` | this chart holds no such mark |
| `not-drawn` | this chart holds the mark but did not draw it |
| `not-drawn-yet` | the mark is not drawn yet |
| `other-field` | the chart does not show that field there |
| `scrolled-out` | the mark is scrolled out of the chart's view |

- **A recorded place is true only on the view it was made on.** A range
  brushed on `x` while `x` showed `price` means nothing once `x` shows
  `weight`: the same numbers would be found where the act never was. So a
  value, a range or a category may name its `field`, and the chart answers it
  only where the channel (or the band) shows that field; elsewhere, or on a
  channel that shows no field (a count axis), the answer is `other-field`,
  before the value is read. A question without `field` is answered as before.
  A box and a cell name one field per channel (`xField`, `yField`); either may
  be left out. Each chart says which field each channel shows: scatter `xField` /
  `yField`, line `dateField` / `valueField`, histogram `field` on x, bar `field`
  on its band, heatmap `xField` on its buckets and `yField` on its rows, box
  plot `xField` on its band and `yField` on its values, map `regionField` for
  its regions (no channel shows it: a geometry says it with `categoryField`); a
  count axis names none. A geometry handed to `locateInPlot` says it
  with `field` on a channel. The line's y says `valueField` though it draws
  the MEAN of that field per date: its units are the field's, so a value or a
  range of `valueField` is placed on that axis in the field's own units.

- **No place holds a number that is not finite.** A datum whose value is NaN or
  infinite is drawn at no place, so its mark is `not-drawn`. Every answer also
  leaves through one exit (`locatePort().locate`), which turns any place
  holding NaN or an infinity into no place, whoever answered, and an answer
  that is no place at all (an answerer written before a kind of question
  existed may hand back nothing for it) into `not-answered`.
- **A mark's box is where a press acts** (`press.ts`, the one owner, applied by
  `answerIn` to every chart drawn in SVG). A host presses the middle of the box
  it is given, so two rules hold for every mark:
  - *inside the plot*: a mark whose middle lies outside the plot (drawn past a
    frame's domain) is `outside-domain`. The plot is widened by 2 px
    (`EDGE_REACH`), the most a mark drawn 1 px inside its slot reaches past it;
  - *on top*: where marks can overlap, a mark is answered only when it is the
    last drawn that holds its middle (`topmostAt`, asked through the geometry's
    `onTop`); otherwise `not-answered`. A scatter or line dot under a later
    dot, a heatmap bucket drawn under a later one, a box plot box under the next box in a slot narrower than a box, a
    network node under a later node, a map region whose middle is a lake, the
    sea or a neighbour.
- **A table row is a cell a person can see.** A row in a wide table is wider
  than its frame, so the row's whole box has a middle that may be scrolled out
  sideways: a pointer shown there, or a press there, lands where nobody sees it.
  The table answers a part of the row in view (`inView.ts`), read where the
  row is now: the view is the frame's client area below the header CELLS that
  stick to its top (the stylesheet makes each `th` sticky; the `thead`'s own
  box scrolls away with the rows, so it is never what is measured), and the
  place is the row's first cell shown at least `MIN_PRESS_WIDTH` wide (24 px,
  WCAG 2.2's minimum target size, so a half-pixel sliver at the frame's edge
  is never the place), else the widest part shown, cut to the frame. A row
  above, below or wholly under the header is `scrolled-out`; a frame with no
  room is `not-laid-out`; a row in view none of whose cells shows is
  `not-drawn`. Bringing the row in is the port's `reveal` (`revealRow`): the
  frame's least vertical scroll that shows it whole, as `scrollIntoView({
  block: 'nearest' })` moves; the page and the sideways scroll are never
  moved.
- **A legend entry is where a press on it acts** (`../legend`). A chart whose
  legend takes a press (a scatter with `selectGroups`) hands its geometry a
  `legend` (`LegendGeometry`: the colour field, each entry's box, the drawing's
  box), and a category its marks do not answer is answered by the entry that
  picks it: the entry's box, though it stands outside the plot, because entries
  never overlap and a press at the middle lands on the entry. A question that
  names another field is `other-field`; a group cut into "and N more" is
  `not-drawn`, and so is an entry whose middle lies past the drawing's edge; a
  group the chart does not hold is `no-mark`. A legend that takes no press is no
  place: the chart answers `not-answered`, as before.
- **Only what is on the page answers.** The answerer is taken when React
  commits a render, never while it renders: a render React throws away or holds
  back (a transition that suspends) is not on the page, so it does not answer.
  `port.locate` does not throw for a built-in chart.
- **A scale the chart did not draw is not a scale.** An empty histogram draws no
  bin and no edge, so both its channels answer `no-scale` (unless a frame
  declared the domain).
- **A date is placed only when it is a date.** On a date axis, `2024-02-30`,
  `March 3, 2024` and `2024` are `not-placeable`: they name no moment by the
  library's one reader of a date cell (`momentOf`), which the charts place
  their rows by. A lenient parser would roll the first to 1 March and read the
  others wherever the engine reads them.
- **Outside text is quoted by the library's one rule** (`quote`,
  `vizfootprint/def`): in a sentence, invisible and direction characters are
  escaped and a long id is cut at 40 characters with its length said.

## Which chart answers what

| chart | x | y | marks |
|---|---|---|---|
| scatter | number (linear or log) | number (linear or log) | a point, by a row id in its `rowIds`; a colour group, by category, at its legend entry when the legend takes a press (`selectGroups`) |
| line | band, number (linear or log), or date (an ISO date that exists, or an epoch) | number (linear or log) | a point, by a row id it is taken over: its dot, or the vertex itself (a box of no size) where no dot is drawn |
| histogram | number (linear or log), or date edges; none when it holds no bin | count; none when it holds no bin | a bin, by `x0` or a row id; an overlaid (grouped) histogram answers no bin |
| bar | band of categories | count | a bar, by category or a row id (in a grouped band, the one bar whose datum names the row); a grouped band, asked by category, is the box round its drawn bars |
| table | none | none | a row, by its id (read as the hover reads it: `1` is the row `'1'`): a part of the row in view, its first cell the frame shows a press wide, cut to the frame (`rowInView`); `scrolled-out` until `reveal` scrolls the frame vertically to it |
| heatmap | number (linear or log), or date edges; none when it holds no bucket | band of rows; none when it holds no row | a cell, by its bucket `[x0, x1]` and its row: the rect drawn for it, an empty cell too (a press there acts) |
| box plot | band of categories; none when it holds no box | number or date; none when it holds no box | a box, by its category: the rect from its first quartile to its third |
| network | none | none | a node, by its id (`{ by: 'row' }`): its circle |
| map | none | none | a region, by its name (`{ by: 'category' }`): the box round its path |

A heatmap cell is found by the bucket a press on it selects: a range that spans
several buckets, or part of one, is `no-mark`, one outside the axis
`outside-domain`, a bucket a logarithm could not place `not-drawn`, and a
single value or a range of rows names no cell. A network's links take no press,
so they are no mark; a node's or a region's position is a layout or a
projection, not a scale the chart draws, so a value there is `no-scale`.

A point past the slices drawn so far (`../markLayers`) is `not-drawn-yet`; a
point a logarithm or a window left out is `not-drawn`. A chart refused for room
has `no-plot`, and one that takes no room on the page is `not-laid-out`.

Through the renderer contract no first-party renderer passes a port on yet.

## Why it is built this way

- **The convention.** A question is answered as ECharts answers
  `chart.convertToPixel({ xAxisIndex: 0 }, value)` and Observable Plot answers
  `plot.scale('x').apply(value)`: the chart's own scale applied to a data value,
  then carried to the page as a browser carries an SVG point
  (`getScreenCTM`). A band places a category at its slot, as a D3 band scale
  does. A heatmap cell is a band slot on each axis (D3's and Vega's heatmap:
  a bucket column by a row band), a box plot's box the rect from its first
  quartile to its third (visx's `BoxPlot`, Vega-Lite's `boxplot`), a region the
  box round its path (D3's `path.bounds`), tested at its middle by the
  even-odd ray crossing D3's `polygonContains` uses.
- **The same prop pattern as hover.** A host makes one port and hands it to a
  chart (`locate={port}`), as it does `hover={hoverPort(…)}`. The chart
  attaches when it mounts and detaches when it unmounts; the last chart
  attached answers. A renderer, a layer adapter or a custom chart answers
  through the same port with `port.attach(locator)`; one drawn in SVG can hand
  its geometry to `locateInPlot` and answer exactly as the built-in charts do.
- **It costs nothing when unused.** A chart given no port attaches nothing,
  keeps nothing and never reads its scales for this; its markup is the same
  with or without a port. A chart given one reads its scales only when asked.
- **"Can it be seen there?" is not the chart's question.** Inside the window,
  not covered by another element: ask `seenAt(element, point)`
  ([`../../onScreen`](../../onScreen/README.md)). No chart imports that folder,
  and this folder reads the port, the scales, React, the shared grid and three
  named rules of the definition door, `quote`, `momentOf` and `rowIdText`
  (`../../layers.test.ts`, rule 4). The grid adapter reads `createBoundsCandidates`
  from `vizfootprint/interaction`. The press adapter uses that entry’s shape
  tests. A map follows the rendered even-odd fill while a [lasso](../../../../src/interaction/ring.ts)
  includes every boundary. The chart retains the final hit test and draw order.
- **A row is asked by the one reading of a row id.** `{ by: 'row', id }` is
  read by `rowIdText` (`namesRow`), as each mark's own ids were, so a host in
  plain JavaScript that asks for the number `7` finds the row the hover names
  `'7'`; an id that names no row (`NaN`, `true`, a number past 2^53 - 1 from
  zero) finds `no-mark`. The type still says `id: string`.

## Desk controls a host may point at

The controls a tour or a pointer most often shows carry stable data hooks:

| control | hook |
|---|---|
| step back / step forward (`TimeTravelBar`) | `[data-step="back"]`, `[data-step="forward"]` |
| name a bookmark at the cursor | `[data-vzf="bookmark-open"]` |
| the rail (a slider) | `[data-vzf="timeline"]` |
| a step on the rail | `[data-commit="<commit id>"]` |
| a bookmark flag on the rail | `[data-bookmark-flag="<commit id>"]` |
| return to now / present (stop presenting) | `[data-vzf="return-now"]`, `[data-vzf="present"]` |
| previous / next bookmark in the slideshow | `[data-slide="prev"]`, `[data-slide="next"]` |
| the selection chips | `[data-vzf="selection-chips"]`, one chip per `[data-view="<view id>"]` |
| a chip's remove button | `[data-vzf="selection-clear"]` inside its chip |
| clear all selections | `[data-vzf="selection-clear-all"]` |
| a linked phrase's seek | `[data-vzf-seek]` |
| the condition panel (`ColumnFilter`), its column select, its button, its condition in force, its clear | `[data-vzf="column-filter"]`, `[data-vzf="column-filter-column"]`, `[data-vzf="column-filter-add"]`, `[data-vzf="column-filter-in-force"]`, `[data-vzf="column-filter-clear"]` |
| a column the condition panel offers | `option[data-field="<field>"][data-type="<declared type>"][data-conditions~="<comparison>"]` inside its column select, only while the panel can land a condition (not `readOnly`, with `onEmit`) |

A host locates such a control with `getBoundingClientRect` and asks
`seenAt` whether it can be seen.
