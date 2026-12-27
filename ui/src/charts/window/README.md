# window — the range of x and y a chart shows

One job: draw a view's window, and take a person's zoom on it. The window is
the range of x and / or y the view shows, as the session serves it
(`ViewInfo.window`; the act and its rules are in
[`../../../../src/session/README.md`](https://github.com/footprintjs/vizfootprint/blob/v11.10.0/src/session/README.md),
"A view's window is a layout note"). A window filters nothing.

| file | owns |
|---|---|
| `windowSpan.ts` | which window an axis draws, the one rule: `windowSpan` is one channel's window as positions on the axis (a number as it is, a date as the epoch of its moment by `momentOf`, the rule a range and the charts read a date by, so a date-time with no zone is UTC), or `undefined` when the axis cannot draw it; `windowRefusal` is why, in words (a date window the session takes inside one millisecond, `…00.0001Z` to `…00.0009Z`, is one: the axis places dates by the millisecond, and it says so). A file of its own, with types only from the session and one value, the date reader, so the pointer asks this rule and not a copy of it |
| `chartWindow.ts` | the folder's door to that rule and to the window's words: `windowWordsNow` (the core's words, and "not recorded yet" while a window waits for its record), `isWindowed` |
| `WindowNote.tsx` | the words a chart with a window says (the core's `windowShownWords`, `vizfootprint/session`, the one owner of a window's words; also appended to the chart's accessible name) and the reset control |
| `WindowClip.tsx` | the clip: a nested `<svg>` over the plot box, only while a window is drawn |
| `gestureSpan.ts` | the arithmetic of a gesture, pure: the span a zoom by `k` that holds one place under the pointer leaves, clamped to the whole range and to the narrowest window (`MIN_WINDOW_SHARE`). One rule for a wheel, a pinch, a pan and a key, on a linear and a logarithmic axis. It owns the tolerance too (`SPAN_TOLERANCE`, `sameSpan`): when two ends are one end |
| `useWindowGestures.ts` | a person's zoom: the wheel, the pinch, the pan and the keys, drawn live and recorded once when the gesture ends (`WINDOW_SETTLE_MS`) |
| `WindowKeys.tsx` | the plot's keyboard control: one tab stop that names the window and says its keys. It is the plot's box, so it carries the marker of a window that waits for its record (`data-vzf="window-waiting"`) |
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
holds the picture of the gesture until the record has it, and says meanwhile
that the window is not recorded yet.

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
  scatter or a line over numbers, dates or timestamps) adds its keyboard control and
  nothing else, and its root is a `group` (an image's children are
  presentational, so a root that holds a control cannot be one).

## Gestures

Provide `onWindow` to zoom a `VizScatter` (x and y) or a `VizLine` over
numbers, dates or timestamps (x). [instantWindow.ts](instantWindow.ts) owns
where a window of dates stands, so the live window, the record and the replay agree:

- **Every position is a plain date** (`2024-03-09`). The chart places each day at
  midnight UTC. A window starts and ends on whole days, is recorded as plain
  dates, and shows both of its end days. An arrow key moves it by one day at
  least. The wheel and the zoom keys make it at least one day shorter or longer.
  A wheel's small steps add up. What is drawn while it turns is what would be
  recorded there. A pan and a pinch go to the nearest days. Any of them that
  comes back to where it began records nothing. The shortest window is one day
  long, so the range needs more than two neighbouring days, or there is no
  shorter window to show. Where a host's own `domain.x` starts or ends inside a
  day, a window stands on the whole days within it.
- **Any position has a clock time.** A window is recorded as UTC ISO strings
  rounded to milliseconds, with at least one millisecond between its bounds.

The range must fit years 0001–9999. A recorded window is drawn as it was
written, also one with clock times on a line of plain dates, until a gesture moves it.

| gesture | what it does |
|---|---|
| the wheel with Ctrl or ⌘ held; a trackpad pinch | zooms about the pointer: the value under it stays under it |
| two fingers on a touch screen | zooms about the middle of the two, and moves with it. The chart holds both until they lift, also outside it. One finger is the brush's along the axis it reads, and the page's otherwise ([whose a finger is](../../../README.md#a-finger-that-scrolls-the-page-is-the-pages)) |
| a drag with Shift held | moves the window (a pan). A press with Shift is the pan's alone: a click selects and clears nothing |
| `+` or `=`, `-` or `_` on the keyboard control | zooms in, zooms out: half or double the span, about the middle of the plot |
| the arrow keys | move the window a tenth of its span along that axis |
| `0`, or the reset control on the chart | shows the whole range again |

A plain drag stays the brush: it selects, as before. A click stays the brush's
too, and so does a double-click, which is two clicks: a click on the plot
clears the brush, so a double-click that also reset the window would cost a
person their selection. It is not a reset here.

**The conventions followed, and where this differs.**

- **d3-zoom** (3.0.0, read from the installed source) for the arithmetic: a
  zoom holds the place under the pointer (`translate(scale(t, k), p0, p1)`),
  and a wheel event zooms by `2^(-deltaY × 0.002)` in pixels, `× 0.05` in
  lines, `× 1` in pages, ten times that with Ctrl held (`defaultWheelDelta`),
  which is how a browser reports a trackpad pinch. The end of a wheel gesture
  is d3-zoom's too: 150 ms after the last event (`wheelDelay`). Two
  differences: one wheel event never zooms by more than √2, so one notch of a
  mouse wheel with Ctrl held is a step and not a jump of 4×; and a double-click
  does nothing to the window, where d3-zoom zooms in by 2.
- **Plotly** (documented behaviour; not installed) for the page keeping the
  wheel (`scrollZoom` is off by default). The form the wheel takes here is
  **ECharts'** `zoomOnMouseWheel: 'ctrl'` (documented; not installed).
  Plotly's double-click that resets was not followed: here a click already
  means "clear the brush".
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
person who is zooming the chart. That holds over the whole chart, its margins
included: there the zoom is about the nearest edge of the plot. A chart that
takes no gesture (no `onWindow`, a bar, a single calendar date or a band) never
takes the wheel.

**One act per gesture.** The chart draws the gesture as it runs and calls
`onWindow` once, with the whole next window, when it ends: 150 ms
(`WINDOW_SETTLE_MS`) after the last wheel event or key, when the pointer of a
pan lifts, when a finger of a pinch lifts, at once for `0` or the reset
control. A pan that the browser cancels calls nothing and the picture goes
back. What is drawn while the gesture runs is not the record; the record
changes once, through the door an agent's `navigate` uses.

**While a button or a finger is down it is one gesture.** A key or a wheel in
the middle of a pan or a pinch is part of it. No timer is armed and none
fires while the pointer is down; the drag goes on from the picture the key
left, under the place the pointer stands at; and the one act is sent at the
release, or once the keys and the wheel have rested (150 ms after the last
one) if that is later. `0` in the middle shows the whole range as part of the
gesture.

**A gesture that ends where it began calls nothing**, and a zoom all the way
out is the whole range, not a window a hair short of it. A gesture divides and
multiplies floats, so a zoom in and back out lands a few last bits from where
it began. One rule owns the answer (`gestureSpan.ts`): two ends are one end
when they are within a billionth of the whole range of each other
(`SPAN_TOLERANCE`, in decades on a logarithmic axis). An end that close to the
whole range's end is that end; both ends there is the whole range, sent as
`{}`; and a gesture whose two ends are that close to the ones it began on is
not sent. Why a billionth: over 2000 generated round trips (the wheel in and
out, the keys, a pan there and back) the furthest landed about three parts in
10^12 of the whole range from where it began, and the smallest move a person
can make on purpose, one pixel of the narrowest window on a plot a thousand
pixels wide, is one part in 10^6. A billionth is hundreds of times clear of
both. A range that lies very far from zero for its length (1 000 000 to
1 000 001) holds floats coarser than that, and a round trip there drifted
about eight parts in 10^9: there the tolerance is 1024 float steps of the
range's larger end. The generated round trips miss zero times
(`gestureSpan.test.ts`, and through the charts in `windowGestures.test.tsx`).

**The limit this leaves.** That floor is wider than a small move once a range
is a hundred million times further from zero than it is long. On a whole
range of 100 000 000 to 100 000 001, zoomed to the narrowest window, a pan of
one pixel is taken as no move; on 1 000 000 000 to 1 000 000 001 so is an
arrow key: the picture moves while the gesture lasts, nothing is sent, and
the record is drawn again. At 1 000 000 to 1 000 001 no move is taken for
nothing. A host with data like that hands the chart values measured from an
origin near them.

**After the act.** If `onWindow` answers nothing, the chart draws the record
again at once (the brush's rule: a chart draws the range in force). If it
answers a promise, the chart holds the gesture's picture until the promise
settles, then draws the record. A window the session refuses therefore puts
the chart back. The chart does not say why: the adapter files the session's
sentence (`gaps`), which is where a host reads it. Another's act that moves
the record while a gesture runs drops the gesture: the record is drawn.

**A window waiting for its record says so.** Between the act being sent and
the promise settling, the picture is a window no record holds yet. The chart's
words then end `not recorded yet` (`showing x 30 – 50; nothing is filtered;
not recorded yet`, or `the whole range is shown; not recorded yet`), on screen,
in the chart's accessible name and in the keyboard control's, and the plot's
box (`.vzf-window-keys`) carries `data-vzf="window-waiting"` for a host to
style. There is no timeout: a promise that never settles says so for as long
as it waits, and the reset is still there. When the answer comes the words are
the record's.

**While a gesture runs** the chart says what it shows, in the same words, and
draws the reset, as for a recorded window. The reset then drops the gesture.

**The whole range and the narrowest window.** A window never leaves the whole
range the chart would draw with no window (its declared `domain`, or its
data's extent). It is never narrower than a thousandth of that range
(`MIN_WINDOW_SHARE`); on a logarithmic axis both rules run in decades. A window
an agent set narrower than that is not widened by a pan. A channel back on its
whole range is left out of the window sent, so a zoom all the way out is a
reset. A recorded window wider than the whole range (an agent may set one) is
drawn as recorded; a gesture begun on it is kept inside the whole range, so one
arrow key there sends `{}`.

**The keyboard control** is one tab stop over the plot (`role="application"`,
because its keys must reach the chart). Its name is the window it shows
(`Window of price and rating: the whole range is shown`), and its description
says the keys. It is never a pointer target. A control marked
`aria-disabled="true"` takes no key: the cockpit's read-only band marks every
control in its charts so and takes it out of the tab order, and its
`pointer-events: none` keeps the wheel and the pointer from the chart.

## Not yet

- **A linked window.** A link whose response is `navigate` hands a view the
  range another view selected (`navigateDomain`, `../../contract`). No chart
  draws it as a window yet: it needs words of its own in the core, a rule for a
  recorded window beside it, and an answer to what a person's zoom over it
  records.
- **No option to give the plain wheel to the chart**, for a page that does not
  scroll.
- The picture is redrawn on every event of a gesture; it is not held back to
  one draw per frame.
