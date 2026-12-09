# window — the range of x and y a chart shows

One job: draw a view's window. The window is the range of x and / or y the
view shows, as the session serves it (`ViewInfo.window`; the act and its rules
are in [`../../../../src/session/README.md`](../../../../src/session/README.md),
"A view's window is a layout note"). A window filters nothing.

| file | owns |
|---|---|
| `chartWindow.ts` | `windowSpan`: one channel's window as positions on the axis (a number as it is, a date as its `Date.parse` epoch, as the charts place a date), or `undefined` when the axis cannot draw it; `isWindowed` |
| `WindowNote.tsx` | the words a zoomed chart says (`windowNoteWords`, also appended to the chart's accessible name) and the reset control |
| `WindowClip.tsx` | the clip: a nested `<svg>` over the plot box, only while a window is drawn |
| `index.ts` | the one door the charts import |

## Example

```tsx
<VizScatter data={points} xField="price" yField="rating" window={{ x: [60, 80] }} onWindow={(w) => host.navigate('scatter', w)} />
// draws x 60 – 80, says "zoomed in: showing x 60 – 80; nothing is filtered", and a "reset" that calls onWindow({})
```

Through the contract the host does nothing extra: `RenderState.window` reaches
the chart, and its reset is `callbacks.navigate({})`, which the adapter sends
as `window: { x: null, y: null }`.

## The rules

- **Which charts.** `VizScatter` draws x and y. `VizLine` draws x on a run of
  numbers or dates; it draws no y window (its value axis keeps its span) and a
  band has none. Their renderers declare `canPanZoom: true`. Every other chart
  is `canPanZoom: false`, and a host's `navigate` on it files the typed
  `navigate-unsupported` gap, as before.
- **Clipped, never dropped.** Every mark is still drawn, at the place the
  window's scale gives it; the ones outside the plot are hidden by the clip. A
  nested `<svg>` with `overflow="hidden"` clips without a `<clipPath>`, so no id
  is minted and two charts on one page agree on nothing (`../share`). The
  older `VizLine` prop `xDomain` is not a window: it drops the points outside it.
- **A zoomed chart says so.** At the plot's top right: `zoomed in: showing x
  60 – 80; nothing is filtered`, in each axis's own words (a line's dates as
  days). A window the chart cannot draw (dates on a number axis, a y on a line,
  an x on a band, a low end at or below zero on a log axis) is said, not
  hidden: `a window on y could not be drawn, so the whole range is shown`.
- **The reset.** Drawn only when the chart can record it (`onWindow`): a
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
