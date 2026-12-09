# window — the range of x and y a chart shows

One job: draw a view's window. The window is the range of x and / or y the
view shows, as the session serves it (`ViewInfo.window`; the act and its rules
are in [`../../../../src/session/README.md`](../../../../src/session/README.md),
"A view's window is a layout note"). A window filters nothing.

| file | owns |
|---|---|
| `chartWindow.ts` | `windowSpan`: one channel's window as positions on the axis (a number as it is, a date as its `Date.parse` epoch, as the charts place a date), or `undefined` when the axis cannot draw it; `isWindowed` |
| `WindowNote.tsx` | the words a chart with a window says (the core's `windowShownWords`, `vizfootprint/session`, the one owner of a window's words; also appended to the chart's accessible name) and the reset control |
| `WindowClip.tsx` | the clip: a nested `<svg>` over the plot box, only while a window is drawn |
| `index.ts` | the one door the charts import |

## Example

```tsx
<VizScatter data={points} xField="price" yField="rating" window={{ x: [60, 80] }} onWindow={(w) => host.navigate('scatter', w)} />
// draws x 60 – 80, says "showing x 60 – 80; nothing is filtered", and a "reset" that calls onWindow({})
```

Through the contract the host does nothing extra: `RenderState.window` (and
`RenderState.windowNote`) reach the chart, and its reset is
`callbacks.navigate({})`, which the adapter sends as `window: { x: null, y: null }`.
A host drawing the charts itself hands them `window`, `windowNote` and
`onWindow` off the view row (the studio desk, the demo agent and the gallery do).

## The rules

- **Which charts.** `VizScatter` draws x and y on number axes (a scatter places
  numbers only, so a window of dates is said as not drawn). `VizLine` draws x
  on a run of numbers or dates; it draws no y window (its value axis keeps its
  span) and a band has none. Their renderers declare it: the scatter
  `canPanZoom: true` (x and y), the line `canPanZoom: { x: true }`, so a host's
  `navigate` naming y on a line is refused at `bindRenderer` with the typed
  `navigate-unsupported` gap (`../../contract/panZoom.ts`). Every other chart
  is `canPanZoom: false`, as before. The session does not read the capability:
  a window it accepts is the range the view was ASKED to show, and a chart that
  cannot draw it says so.
- **Clipped, never dropped.** Every mark is still drawn, at the place the
  window's scale gives it; the ones outside the plot are hidden by the clip. A
  nested `<svg>` with `overflow="hidden"` clips without a `<clipPath>`, so no id
  is minted and two charts on one page agree on nothing (`../share`). The
  older `VizLine` prop `xDomain` is not a window: it drops the points outside it.
- **A chart with a window says so, and never says "zoomed in"** (a window
  wider than the data is not a zoom). At the plot's top right: `showing x
  60 – 80; nothing is filtered`, the bounds as the core says them (two bounds
  are never one number, d3-format's `precisionRound`; a rounded bound carries
  `about`, `about 1.23457 – 100`; a date as written, time and all). When no mark falls inside the window: `…; no mark falls inside this
  window`. A window the chart cannot draw (dates on a number axis, a y on a
  line, an x on a band, a low end at or below zero on a log axis) is said, not
  hidden: `a window on y could not be drawn, so the whole range is shown`. The
  view's `windowNote` (a recorded window not applied, and why) is said too.
- **The reset.** Drawn only while a window is drawn and the chart can record it (`onWindow`): a
  `role="button"` pressed by a click, Enter or Space, carrying
  `.vzf-axis-group`, the class the brush already leaves alone, so pressing it
  never starts a drag or clears a selection.
- **A legend's counts do not move.** The legend counts the marks the chart
  paints (`../legend`, "Counts come from the marks the chart paints"). A point
  outside the window is painted and clipped, not left out, so it is counted:
  the counts are those of the data the chart shows under its own selection
  state, the same with and without a window (`windowedCharts.test.tsx`).
- **No window, no change.** Without one the markup is what it was, byte for
  byte.

## Not yet

No gesture sets a window: no wheel, drag-pan, double-click or key. A window is
set by an agent or a host (`navigate` with `window`), and a person can reset
it.
