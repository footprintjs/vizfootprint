# window — the range of x and y a chart shows

One job: draw a view's window, and take a person's zoom on it. The window is
the range of x and / or y the view shows, as the session serves it
(`ViewInfo.window`; the act and its rules are in
[`../../../../src/session/README.md`](../../../../src/session/README.md),
"A view's window is a layout note"). A window filters nothing.

| file | owns |
|---|---|
| `chartWindow.ts` | `windowSpan`: one channel's window as positions on the axis (a number as it is, a date as its `Date.parse` epoch, as the charts place a date), or `undefined` when the axis cannot draw it; `isWindowed` |
| `WindowNote.tsx` | the words a chart with a window says (the core's `windowShownWords`, `vizfootprint/session`, the one owner of a window's words; also appended to the chart's accessible name) and the reset control |
| `WindowClip.tsx` | the clip: a nested `<svg>` over the plot box, only while a window is drawn |
| `gestureSpan.ts` | the arithmetic of a gesture, pure: the span a zoom by `k` that holds one place under the pointer leaves, clamped to the whole range and to the narrowest window (`MIN_WINDOW_SHARE`). One rule for a wheel, a pinch, a pan and a key, on a linear and a logarithmic axis |
| `useWindowGestures.ts` | a person's zoom: the wheel, the pinch, the pan, the double-click and the keys, drawn live and recorded once when the gesture ends (`WINDOW_SETTLE_MS`) |
| `WindowKeys.tsx` | the plot's keyboard control: one tab stop that names the window and says its keys |
| `index.ts` | the one door the charts import |

## Example

```tsx
<VizScatter data={points} xField="price" yField="rating" window={{ x: [60, 80] }} onWindow={(w) => host.navigate('scatter', w)} />
// draws x 60 – 80, says "showing x 60 – 80; nothing is filtered", and a "reset" that calls onWindow({})
// a person's zoom calls onWindow once, when it ends, with the whole next window: { x: [64.2, 71.9] }
```

Through the contract the host does nothing extra: `RenderState.window` (and
`RenderState.windowNote`) reach the chart, and its reset is
`callbacks.navigate({})`, which the adapter sends as `window: { x: null, y: null }`.
A person's zoom goes through the same callback. A host drawing the charts
itself hands them `window`, `windowNote` and `onWindow` off the view row (the
studio desk, the demo agent and the gallery do). `onWindow` may hand back the
promise of the record (`onWindow={(w) => view.navigate(id, w)}`): the chart then
holds the picture of the gesture until the record has it.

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
  never starts a drag or clears a selection. It carries `data-vzf="window-reset"`,
  the hook the pointer presses for an agent's reset (`../../pointer`, `placementOf`).
- **A legend's counts do not move.** The legend counts the marks the chart
  paints (`../legend`, "Counts come from the marks the chart paints"). A point
  outside the window is painted and clipped, not left out, so it is counted:
  the counts are those of the data the chart shows under its own selection
  state, the same with and without a window (`windowedCharts.test.tsx`).
- **No window, no change.** Without one, and without `onWindow`, the markup is
  what it was, byte for byte. A chart that can record a window (`onWindow`, on a
  scatter or a line over a run of numbers) adds its keyboard control and
  nothing else, and its root is a `group` (an image's children are
  presentational, so a root that holds a control cannot be one).

## Gestures

A person zooms a `VizScatter` (x and y) and a `VizLine` on a run of numbers
(x) that were handed `onWindow`. No other chart takes a gesture.

| gesture | what it does |
|---|---|
| the wheel with Ctrl or ⌘ held; a trackpad pinch | zooms about the pointer: the value under it stays under it |
| two fingers on a touch screen | zooms about the middle of the two, and moves with it |
| a drag with Shift held | moves the window (a pan) |
| a double-click on the plot | shows the whole range again |
| `+` or `=`, `-` or `_` on the keyboard control | zooms in, zooms out: half or double the span, about the middle of the plot |
| the arrow keys | move the window a tenth of its span along that axis |
| `0` | shows the whole range again |

A plain drag stays the brush: it selects, as before.

**The conventions followed, and where this differs.**

- **d3-zoom** (3.0.0, read from the installed source) for the arithmetic: a
  zoom holds the place under the pointer (`translate(scale(t, k), p0, p1)`),
  and a wheel event zooms by `2^(-deltaY × 0.002)` in pixels, `× 0.05` in
  lines, `× 1` in pages, ten times that with Ctrl held (`defaultWheelDelta`),
  which is how a browser reports a trackpad pinch. The end of a wheel gesture
  is d3-zoom's too: 150 ms after the last event (`wheelDelay`). Two
  differences: one wheel event never zooms by more than √2, so one notch of a
  mouse wheel with Ctrl held is a step and not a jump of 4×; and a double-click
  resets where d3-zoom zooms in by 2.
- **Plotly** (documented behaviour; not installed) for the page keeping the
  wheel (`scrollZoom` is off by default) and for the double-click that resets.
  The form the wheel takes here is **ECharts'** `zoomOnMouseWheel: 'ctrl'`
  (documented; not installed).
- **Plotly** again for the pan: it documents Shift as the key that turns a
  drag into the other of its two drag modes (zoom and pan). Here the drag is
  the brush, so Shift makes it a pan. An axis drag was not taken: a drag begun
  on the margin is already the brush's. Vega-Lite (installed, read) pans with
  a plain drag and names no modifier by default, so it was not followed here.
- **Leaflet**, as web maps do, for the keys: `+`, `-` and the arrows. A key
  with Ctrl, ⌘ or Alt held is the browser's (its own zoom, its history) and is
  not taken.
- **visx** `Zoom` is not installed in this repository, so it was not read.

**When the wheel belongs to the chart.** Only with Ctrl or ⌘ held (a trackpad
pinch arrives so). A plain wheel is the page's: the page scrolls, and the chart
draws and records nothing. With the key held the wheel is always the chart's,
also at the end of its range, so the browser does not zoom the page under a
person who is zooming the chart. A chart that takes no gesture (no `onWindow`,
a bar, a line over dates or a band) never takes the wheel.

**One act per gesture.** The chart draws the gesture as it runs and calls
`onWindow` once, with the whole next window, when it ends: 150 ms
(`WINDOW_SETTLE_MS`) after the last wheel event or key, when the pointer of a
pan lifts, when a finger of a pinch lifts, at once for a double-click or `0`.
A gesture that ends where it began calls nothing. A pan that the browser
cancels calls nothing and the picture goes back. What is drawn while the
gesture runs is not the record; the record changes once, through the door an
agent's `navigate` uses.

**After the act.** If `onWindow` answers nothing, the chart draws the record
again at once (the brush's rule: a chart draws the range in force). If it
answers a promise, the chart holds the gesture's picture until the promise
settles, then draws the record. A window the session refuses therefore puts
the chart back, and the adapter files why (`gaps`). Another's act that moves
the record while a gesture runs drops the gesture: the record is drawn.

**While a gesture runs** the chart says what it shows, in the same words, and
draws the reset, as for a recorded window. The reset then drops the gesture.

**The whole range and the narrowest window.** A window never leaves the whole
range the chart would draw with no window (its declared `domain`, or its
data's extent). It is never narrower than a thousandth of that range
(`MIN_WINDOW_SHARE`); on a logarithmic axis both rules run in decades. A window
an agent set narrower than that is not widened by a pan. A channel back on its
whole range is left out of the window sent, so a zoom all the way out is a
reset.

**The keyboard control** is one tab stop over the plot (`role="application"`,
because its keys must reach the chart). Its name is the window it shows
(`Window of price and rating: the whole range is shown`), and its description
says the keys. It is never a pointer target. A control marked
`aria-disabled="true"` takes no key: the cockpit's read-only band marks every
control in its charts so and takes it out of the tab order, and its
`pointer-events: none` keeps the wheel and the pointer from the chart.

## Not yet

- **A line over dates takes no gesture.** Its window is drawn and reset as
  before; a gesture would have to write its bounds as dates under the one date
  rule, which is not done here.
- **A linked window.** A link whose response is `navigate` hands a view the
  range another view selected (`navigateDomain`, `../../contract`). No chart
  draws it as a window yet: it needs words of its own in the core, a rule for a
  recorded window beside it, and an answer to what a person's zoom over it
  records.
- **No option to give the plain wheel to the chart**, for a page that does not
  scroll.
- The picture is redrawn on every event of a gesture; it is not held back to
  one draw per frame.
