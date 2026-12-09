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
| `answer.ts` | the answer in the chart's own SVG units: a chart describes its scales and marks as drawn (`PlotGeometry`), and `answerIn` applies them to a question; `findMark` is the usual mark lookup (drawn, not drawn yet, not drawn, no such mark) |
| `viewport.ts` | from SVG units to viewport CSS pixels: the element's screen matrix (`getScreenCTM`) where there is one, otherwise its box, `viewBox` and `preserveAspectRatio` by the SVG rule; an element of no size has no map |
| `useLocate.ts` | the chart's side of the port: `useLocator` attaches an answerer while the chart is mounted with a port; `usePlotLocator` is the same for a chart drawn in SVG |
| `index.ts` | the one door the charts import |

## Example

```tsx
import { VizScatter, locatePort } from 'vizfootprint-ui';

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
| `{ kind: 'value', channel, value }` | a position: along the channel, the value's place (a band's slot middle); across it, the edge the axis is drawn on (the plot's floor for `x`, the y axis's side for `y`) |
| `{ kind: 'range', channel, from, to }` | a box: the range along the channel (whole slots on a band), the whole plot across it |
| `{ kind: 'box', x, y }` | a box: one range on each channel |
| `{ kind: 'mark', mark }` | the drawn mark's own box: by `row` id (the id the hover port speaks), by `category` (a bar), by `bin` (a histogram bin's `x0`) |

Every place is in viewport CSS pixels, the space `getBoundingClientRect` and
`clientX`/`clientY` use, so a host needs no knowledge of the chart's SVG
offset or viewBox. It is read when asked: after a scroll or a resize, ask
again.

**Never a guess.** A value outside the domain is not clamped to the edge, and a
mark that is not drawn has no box. The answer is then `found: false` with one
reason of ten (`NoPlaceReason`) and a sentence naming what is missing:
`not-mounted`, `no-plot`, `not-laid-out`, `not-answered`, `no-scale`,
`not-placeable`, `outside-domain`, `no-mark`, `not-drawn`, `not-drawn-yet`.

## Which chart answers what

| chart | x | y | marks |
|---|---|---|---|
| scatter | number (linear or log) | number (linear or log) | a point, by a row id in its `rowIds` |
| line | band, number (linear or log), or date (ISO string or epoch) | number (linear or log) | a point, by a row id it is taken over: its dot, or the vertex itself (a box of no size) where no dot is drawn |
| histogram | number (linear or log), or date edges | count | a bin, by `x0` or a row id; an overlaid (grouped) histogram answers no bin |
| bar | band of categories | count | a bar, by category or a row id; a grouped band is the box round its drawn bars |
| table | none | none | a row, by its id field's value: the row element's own box |

A point past the slices drawn so far (`../markLayers`) is `not-drawn-yet`; a
point a logarithm or a window left out is `not-drawn`. A chart refused for room
has `no-plot`, and one that takes no room on the page is `not-laid-out`.

The box plot, heatmap, map and network do not answer yet: their marks are not
on the same two-scale geometry, so a port handed to them stays `not-mounted`.
Through the renderer contract no first-party renderer passes a port on yet.

## Why it is built this way

- **The convention.** A question is answered as ECharts answers
  `chart.convertToPixel({ xAxisIndex: 0 }, value)` and Observable Plot answers
  `plot.scale('x').apply(value)`: the chart's own scale applied to a data value,
  then carried to the page as a browser carries an SVG point
  (`getScreenCTM`). A band places a category at its slot, as a D3 band scale
  does.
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
  and this folder imports nothing but the port, the scales and React
  (`../../layers.test.ts`, rule 4).

## Desk controls a host may point at

The controls a tour or a pointer most often shows carry stable data hooks:

| control | hook |
|---|---|
| step back / step forward (`TimeTravelBar`) | `[data-step="back"]`, `[data-step="forward"]` |
| name a bookmark at the cursor | `[data-vzf="bookmark-open"]` |
| previous / next bookmark (present mode) | `[data-bookmark="prev"]`, `[data-bookmark="next"]` |
| a bookmark on the rail | `[data-bookmark-dot="<commit id>"]` |
| a commit on the rail | `[data-commit="<commit id>"]` |
| return to now / play | `[data-vzf="return-now"]`, `[data-vzf="play"]` |
| the selection chips | `[data-vzf="selection-chips"]`, one chip per `[data-view="<view id>"]` |
| a chip's remove button | `[data-vzf="selection-clear"]` inside its chip |
| clear all selections | `[data-vzf="selection-clear-all"]` |
| a linked phrase's seek | `[data-vzf-seek]` |

A host locates such a control with `getBoundingClientRect` and asks
`seenAt` whether it can be seen.
