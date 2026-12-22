# Kinds of edges

Edges of several kinds in one network, each kind with its own line, and a legend to press. **Experimental.**

```tsx
import { VizNetwork, edgeKinds } from 'vizfootprint/ui/network';

const kinds = edgeKinds({ field: 'how', looks: {
  van: { label: 'By van' },
  bike: { label: 'By bike', line: 'dashed', light: true },
} });

<VizNetwork nodes={shops} edges={trips} keyField="shop" edgeKinds={kinds} />
```

`field` is a column of the edge table, read from `NetworkEdge.row`. With the renderer, bind the `kind` channel on the edges layer and say `networkRenderer({ kinds: { van: { label: 'By van' } } })`. Keep `kinds` outside your component or in `useMemo`: a new one draws every edge again.

| file | its part |
|---|---|
| [kinds](kinds.ts) | which kind looks how, its words, and one line that stands for several rows. No React |
| [edgeKinds](edgeKinds.tsx) | the part the chart is handed: the look and the words of an edge, and the legend |
| [types](types.ts) | the options, one kind, and what the chart asks |

## Which line a kind gets

1. What you say in `looks` holds: `label`, `line` and `light`.
2. Every other kind takes the next line nobody claimed, in the order solid, dashed, dotted, dash-dot.
3. After four lines there is none left. Further kinds are solid, and the legend counts them: `5 kinds share the solid line`.
4. A cell with nothing to see in it is the entry `no kind given`. It is solid and stands last. White space and characters that draw nothing count as blank.
5. A cell that is no value (`NaN`, a list) is solid and stands just before that one.

**The order** is: the kinds in `looks`, then all others, sorted as [the groups](../groups/README.md) of the other charts are: numbers, dates, booleans, then text. The order of the rows does not matter. The renderer reads the kinds from the frame the host hands on (`RenderState.frame`), which covers the whole table. For that the edges layer binds one of its ends: `source`, `target` or the four positions. Where only the relations declare the ends, the kinds are those of the rows at hand. So a kind keeps its line when a filter takes rows away, and when a person steps back in time. Without the renderer, hand that list over as `names`, or name every kind in `looks`.

**The price of a sorted order**: a new kind that sorts first takes the first free line, and the kinds that you did not name move on by one. **The way out** is to name your kinds, in `looks` or in the renderer's `kinds`. An empty look is enough: `{ van: {}, bike: {} }`. A named kind never moves, and it keeps its line for itself also while no row holds it.

`looks` is a JavaScript object, and an object puts keys that are whole numbers first, from small to large. `{ b: {}, 2: {}, 1: {} }` is read as 1, 2, b. Where that order is not yours, give each kind its `line`. A date is named by its full ISO text, `2026-03-01T00:00:00.000Z`, and shown as `2026-03-01`.

Four lines, and this order, because other tools agree on it. The `strokeDash` range of Vega-Lite starts solid and then dashed, and its source says that four dashes work better than five. D3 has no scale of dashes, and visx passes a `strokeDasharray` on as it is.

## Thin is not faint

`light` draws a thinner line. It never makes a line see-through, because a faded edge already means that another view filtered it away. An edge can be both, and both can be seen. A selected or pointed edge gets thicker. A light one is then thicker than any line that is not selected, and thinner than a normal one that is. Colour says nothing about the kind: `colorOfEdge` is free for another fact. Where `colorOfEdge` or `edgeDashOf` answers for an edge, that answer is drawn, and the legend still shows the line of the kind.

## The legend

It is [the legend of the other charts](../legend/README.md) with a stroke for a swatch, inside the chart's SVG and under the drawing. A map that the chart lays out scrolls in a frame. There the legend is an SVG of its own, a little below the frame, and it stays when the map scrolls. An exported picture keeps it in both, and shows the whole map. It takes its rows from the height you gave, at most half of it. In a smaller chart the frame grows. On a map of boxes the path and the notes need room too. There the map itself keeps at least a quarter of that height, and the chart grows when that is not enough. A box of your page with a fixed height should then scroll. It shows thirty entries at most and counts the rest. Names, rows and boxes grow with the text scale of the theme. A name that is too long is cut, and whole in what is said. The sentence on a shared line is never cut.

With `emit`, the voice of the edges layer, an entry is a toggle button. A press selects that kind: a point on the column, recorded in the edges layer. The renderer passes that voice on. The legend is one more tab stop with the arrow keys inside. A press with Shift is a plain press: it selects that one kind and does not add it to others. A blank cell, or one that is no value (`NaN`, a list), has no value a selection can hold, so its entry cannot be pressed.

A press sends the value the rows hold: the number `7` and not the text. Two cases have no such value, and then the entry says why and sends nothing. No row at hand holds the kind now. Or two different values are written alike, `7` and `'7'`. An entry that is selected can always be let go of.

## In words

The kind is said with the edge: `Edge from flour to dough. Kind: By hand.` The assistant gets the names of the kinds as the domain of the `kind` channel, and `edgesPerKind` counts the edges in the same order. A context with `includeValues: false` leaves out the names and keeps the counts.

## One line for several rows

A drawing may put several rows on one line. `under(rows)`, on what `read` answers, takes the places of those rows in the list of edges. When every row has the same kind, it answers that `kind`, and the line has its look. When they are of several, it answers a look of its own, `several kinds`: two thin lines side by side, which CSS calls `double`. No kind of yours can have that line. The `words` then count each kind: `Several kinds: 3 By van, 1 By bike`. Edges with no kind count as one of them here. For no rows there is no kind, and the words are empty. The rule is `kindsTogether` in [kinds](kinds.ts).

[A map of boxes](../VizNetwork/README.md#going-inside-a-box) draws such lines. Its legend is the same on every map: the kinds of all edges, and then `several kinds` when there is more than one kind. That entry names no kind, so it cannot be pressed. When a kind is selected, every line that stands for an edge of it is drawn as selected, and its words say how many of them are. `edgesPerKind` counts every row the lines of the open map stand for. A line with a row your page did not pass on is plain and says nothing of kinds.

## Checks

`kinds.test.ts` holds the rule over 2,000 generated tables, in any order and with any filter, and `edgeKinds.test.tsx` holds every line of 300 generated networks to its entry. `onMap.test.tsx` mixes a layout, boxes, kinds, captions and arrows over 250 generated networks and exports each. `styles.test.ts` holds the widths, also of the two thin lines and their arrowhead. `session.test.tsx` presses the legend and the edges, goes back in time and replays on one real session. One browser test, `ui/gallery/edgeKinds`, looks at both drawings in light, dark and forced colours, scrolls the map and opens the exported picture.

Run `node_modules/.bin/vitest run ui/src/charts/edgeKinds` from the repository root.
