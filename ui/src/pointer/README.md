# pointer — show an act where it happens

One job: **show** an act on screen. An arrow glides to the place, performs the
gesture (a press on a mark or a control, a drag across a range), and the act
lands at the press, so the picture and the record agree. A replay of a
recorded session, a guided tour, a tutorial and an agent whose steps a person
should see all need it.

It only shows. It never dispatches, holds no session and knows nothing of who
made the act: the host hands it a **placement** (plain data) and a `land`
callback, and lands the act itself when `land` is called. For an agent's tool
calls, `onScreen` does that joining (below, "A tool call on screen").

The renderer has its own entry, `vizfootprint/ui/pointer`. A server can import
the tool menu and instructions from `vizfootprint/ui/screen` without loading
the renderer. See [follow-up questions and sequential points](FOLLOW_UPS.md).

```ts
const { createPointer, placementOf } = await import('vizfootprint/ui/pointer');

const pointer = createPointer({ announce: (text) => (liveRegion.textContent = text) });
const stop = new AbortController();
const result = await pointer.play(
  { target: { on: 'chart', locate: port, question: { kind: 'range', channel: 'x', from: 3, to: 7, field: 'price' }, element: '[data-chart="scatter"]' }, gesture: 'drag', words: 'brush price 3 to 7' },
  (shown) => landTheAct(shown),               // called at the press, told how it went
  { signal: stop.signal, landOn: ['pressed'] }, // this act cannot be undone: land it only where it was pressed
);
// → { status: 'pressed', says: '…', landed: true, answer: <what landTheAct answered> }
pointer.dispose();                            // when the view goes: the layer it made leaves the page
```

## Let a teammate read a bar chart and point at it

Use `createVizScreenTools` when a person asks which bar is largest and wants
to see the answer in the chart they are already using. The caller gets
two tools. The connection is opt-in for each chart. The model never needs
pixels, a CSS selector, row IDs or permission to change the dashboard.

Create the port once per viewer in the browser. Attach its stable binding
to the **same** direct `VizBar` that receives the authorized aggregates.
Keep the port outside the render function. Import the UI stylesheet once.

```tsx
import 'vizfootprint/ui/styles.css';
import { VizBar } from 'vizfootprint/ui';
import { createVizScreenTools, vizScreenInstructions } from 'vizfootprint/ui/pointer';

const systemInstructions = vizScreenInstructions();
const screen = createVizScreenTools({
  charts: [{ viewId: 'requests', field: 'region', title: 'Requests by region', unit: 'requests' }],
  revision: () => currentViewerCanShare() ? currentPictureRevision() : null,
});

function Requests({ data }: { data: { category: string; count: number }[] }) {
  return <VizBar viewId="requests" field="region" data={data} screen={screen.bar('requests')} />;
}

const tools = screen.tools().map(tool => ({
  ...tool,
  execute: (args: unknown) => screen.call(tool.name, args),
}));
```

Pass the two descriptions and executors to the host's tool registry. A
server-side caller routes each call back to the authorized tab. Keep the
browser, viewer and conversation binding on the host. For a read, send
`chart_context` with `{}`. To point, send `point_at_mark` with just
`{ snapshot, mark }` from that same read. Only `ok: true` with
`display: 'shown'` means the pointer showed the mark. The ring is temporary.
Neither call selects, filters, scrolls or adds a history entry.

For [a two-mark comparison](FOLLOW_UPS.md#show-a-comparison-in-one-call)
opt in with `pairedPoints: true` and pass `secondMark` on the same call.
The pointer checks the pair and displays the marks one at a time.
The default tool accepts only the single mark.

To lead the eye to a bar, [enable a moving pointer](GLIDE.md) with
`glide: true`. Pass `signal` to stop a cue when a turn is cancelled.
The default and reduced-motion presentations show the ring immediately.
Set `showCursor: true` to leave the assistant arrow on the verified mark
during the highlight, with or without a glide. It vanishes with the ring.
Neither option moves the system pointer or changes a selection.

If the host supplies a fresh measurement read, pass the `turn.system`
returned by `prepareWithMeasurements` alongside its matching tools. For a
pausing page with a paired port, use the [same settings](FOLLOW_UPS.md) on
both sides, including `onePointPerMessage: true` and `pairedPoints: true`.
A host preparing its own measured packet can call `measuredInstructions`
with those options. For a model that requests its own read, use
`vizScreenInstructions` with the matching options. The fixed
`visualAnswerInstructions` string is only general guidance. It does
not describe page pauses or authorize changes to a chart.

Optionally append `systemInstructions` to the model's system message when
registering both tools. This fixed text works without a browser. It contains
no chart or conversation data and changes no tool permissions. The host
supplies the authorized conversation on each turn. For “show me that one”,
use the conversation to identify the subject, then find it again in a fresh
read. Ask which bar if several match. For “keep only that one”, a host
offering only these two tools should explain it cannot filter. A separate
session port can offer changes with its own approval flow. A temporary ring
also leaves the viewer's hover alone.

The optional flags on `vizScreenInstructions` add guidance only. Set a flag
to `true` when the host provides that capability. No flag registers a tool.

| Flag | Host support |
|---|---|
| `focus` | The current turn includes an authorized selection and the last delivered subject, when known. |
| `pointBeforeAnswer` | Hold one verified highlight for about 700 ms before the tool returns. Await the result before rendering an answer. See [timing and cancellation](FOLLOW_UPS.md#single-points). |
| `pairedPoints` | The port accepts a second mark from the same read in one comparison call. |
| `onePointPerMessage` | Ask for one screen call per model message and a result before the next call. |
| `hover` | A session port with `gestures: ['hover']` and the default `viz.hover` name. The host provides the on-screen response. |
| `proposeSelection` | A separate action that requires the viewer's confirmation before changing a selection or filter. |
| `notes` | A session port with `notes: true` and the default `viz.note` name. Cite verified session references. |
| `story` | A host story builder that can confirm a save separately from a note. |
| `changes` | A host that serves `createVizScreenContext` results through the same `chart_context({})` call. Only pass `retained` when the model's next prompt contains the entire chain through that snapshot. Otherwise omit it for a full picture. |

For custom or API-safe names, leave the corresponding named flags off and
supply the host's own wording. For a changes reply, use [applyMeasurementUpdate](../screen/README.md#follow-a-measurement)
to rebuild current values and replace every pointing ID, even for bars whose
values stayed the same. Discard the base if the helper returns `undefined`.

### When to give the model data

For a question such as “anything unusual here?”, describing a read tool
does not guarantee that the model will call it. The host can require
`chart_context` as the first tool or run it before asking the model. In
the second case, include the real result as current, untrusted chart data
and record that the host initiated the read. Tell the model the read has
already run for this question. Avoid a second copy of the same result.

Use the registered charts for an overview. Load other data only for a
specific question. Compare values within a chart. Equal totals in different
charts cannot establish a shared event, timing or cause. If a derived
difference matters, calculate it from the verified values and record the
inputs and result together. If the host has no comparable historical
baseline, describe the current differences without diagnosing an anomaly.

### Smaller follow-ups

Start with full reads. If the host knows exactly which messages survive in
the next model prompt, keep one context per viewer and conversation. Use
the same two schemas and validate arguments against them before routing.
For example, the host can supply these executors for the port above.

```ts
import { createVizScreenContext } from 'vizfootprint/ui/pointer';

const context = createVizScreenContext(screen);
const instructions = vizScreenInstructions({ changes: true });

function forTurn(scope: string, retained?: string) {
  return {
    chart_context: () => context.read({ scope, ...(retained && { retained }) }),
    point_at_mark: ({ snapshot, mark, secondMark }: {
      snapshot: string; mark: string; secondMark?: string;
    }) => context.point(snapshot, mark, secondMark),
  };
}
```

Only the host calls `forTurn`. Change the private `scope` when the
conversation, viewer, dataset or permission changes. Keep the chart's
`revision` current on every interaction. Provide `retained` from the
**actual next prompt**, never from tool arguments or a saved chat ID.
After summarization, a failed delivery or any doubt, call `context.reset()`
and omit `retained`. On teardown also call `screen.dispose()`.

The helper reads the mounted charts every time. It sends a full answer when
chart metadata changes or a delta would save fewer than 64 UTF-8 bytes.
This byte threshold is a heuristic. Measure the complete prompt with the
target tokenizer, including instructions and retained turns. A short
conversation or a single bar can be cheaper with plain full reads.

### Choose one binding per view

Use the same view ID in the registration and on the chart. Each view has
one mounted reader. Both the screen port and the dashboard assistant below
provide these bindings.

| What to share | How to attach it |
| --- | --- |
| Ungrouped `VizBar` totals, including zero | `screen={screen.bar(id)}` uses the chart's category locator. A zero-height bar has no box to point at. |
| Individual `VizBar` rectangles, including groups | `markScreen={screen.marks(id)}` identifies each painted bar. A zero-height rectangle counts as omitted. |
| `VizLine`, `VizScatter`, `VizMap`, `VizNetwork` | `screen={screen.marks(id)}` reads drawn dots, measured regions or node degrees. Lines without dots have no dot targets. |
| `VizHeatmap`, `VizHistogram`, `VizBoxPlot` | `screen={screen.marks(id)}` reads supplied cells, bin counts or category counts. Overlaid histogram groups are unsupported. |
| `VizTable` | Use `screen={screen.marks(id)}` and `screenColumns={{ label: 'name', measure: 'count' }}`. Both cells must be visible, with a finite numeric measure. |

The optional bridges use the host's renderer. Call
`attachHighcharts(screen.marks(id), chart, Highcharts.addEvent)` for one
settled categorical SVG bar or column series. For a single line or scatter
series, enable individual SVG markers and pass `{ marks: 'points' }` as the
fourth argument. This shares the category or numeric x as the label and y
as the measure. Use a distinct label and x per point. Destroying the chart
detaches it. For visx, keep `const refs = attachVisx(screen.marks(id))`
stable per chart. Bind `ref={refs.root}` on the SVG and use
`innerRef={refs.bar({ key, label, measure })}` on each approved `Bar`
or `innerRef={refs.point({ key, label, measure })}` on each drawn `Circle`.
The [renderer comparison](https://github.com/footprintjs/vizfootprint/blob/v13.1.0/examples/renderer-bridge/README.md)
(source checkout only, `examples/renderer-bridge/`) runs the same two
bar charts through all three renderers and tests line and scatter points
in both external renderers in Chromium.
These bridges supply mark measurements only. They do not create dashboard
descriptions for external renderers or inspect arbitrary SVG or canvas.

The words beside the arrow and the table beside a chart write a measure as an
amount, `3,775`. Add `plain: true` to a mark whose measure is a place on an
axis, such as a year, and it is read out with its plain digits. Highcharts
scatter points carry it already. Add `mean: true` to a mark whose measure is a
mean you worked out, and it is read out rounded, `3,775.33`, as a line's dot is.
The number an assistant receives never changes: it keeps every digit.

### Prepare an assistant turn

For compact guidance, deterministic point plans and a single optional
evidence decision, see [show evidence before answering](finding.md).
The [provider comparison](finding-pilot.md) records the tradeoffs.

Use `createVizDashboardAssistant` to combine the [dashboard description](../chartContext/README.md)
with the two screen tools. Create one instance per viewer and conversation.
Mount the authorized charts inside `DashboardContextProvider` with this
`dashboard`, the displayed `cursor` and a changing `dataVersion`. Pass
`assistant.bar(id)` or `assistant.marks(id)` to the chart as above.

```ts
import { createDashboardContext } from 'vizfootprint/ui';
import { createVizDashboardAssistant } from 'vizfootprint/ui/pointer';

const dashboard = createDashboardContext({ includeValues: false, includeHover: false });
const assistant = createVizDashboardAssistant(dashboard, {
  charts: [{ viewId: 'requests', field: 'region', title: 'Requests by region', unit: 'requests' }],
  revision: () => currentViewerCanShare() ? currentPictureRevision() : null,
  scope: () => currentViewerCanShare() ? conversationAccessId() : null,
  investigation: 'compare',
});

// Once per question, after the chart commit
const turn = await assistant.prepareWithMeasurements(completeHistoryRetained);
const { system, tools, packet, measurements } = turn;
```

Send `packet` and `measurements` with the question, keeping them out of
the fixed system text. Route the advertised tools to `turn.call(name, args)`.
Check `turn.current()` before sending, after waits and before displaying
the answer. If false, discard the answer and prepare against the new view.
A shared hover is part of the view, so with `includeHover` left on, a person
who moves the mouse over a chart while the model answers makes the turn stale.
Call `turn.acknowledge()` only after delivery. Pass true on the next question
only if the model receives **both** complete chains. After compaction or
uncertain delivery use `prepareWithMeasurements()` for fresh full reads.

The private `scope` identifies one viewer, conversation, dataset and grant.
Keep it stable across selections and history movement. Each gesture still
advances `revision` so an old pointer cannot land. Either callback can deny
access with `null`. Omitting `scope` uses the more conservative revision for
both checks. Dispose on sign-out. Advance `dataVersion` on a data refresh.

A fixed axis can have no description changes while a measured value changes.
Each question therefore reads the marks again. The two packets independently
choose a full or incremental representation. An unsuccessful measurement
read carries a reason. Use bounded tool pages when available or report
the missing evidence. Never reuse values from the previous turn to fill it.
The host must independently validate browser inputs before trusting them.

For descriptions first and values only on demand, use the synchronous
`assistant.prepare(completeHistoryRetained)`. It exposes the same tools.
All new turns retire old mark IDs. The [host example](https://github.com/footprintjs/vizfootprint/blob/v13.1.0/skills/vizfootprint/examples/chat.mjs)
demonstrates both paths.

The optional investigation (`compare`, `trend` or `distribution`) changes
guidance only. Preparation refuses omitted or unapproved views. Use
`describeOnly: ['scatter']` to share that view’s description without a
measurement reader. Keep those IDs out of `charts`. Review the packet's
metadata separately. `includeValues: false`
limits the description, while `chart_context` still shares approved
measurements. Use a fresh tool read for values.

See [focus and tied leaders](focus.md) for current chart and mark links, table selections and retaining only an acknowledged subject after compaction.

See [changing dashboards](readiness.md) for an assistant with no mark tools,
late mounts, suspended charts and changes to description grants.

### Layered charts

Give the frame and each visible layer distinct view IDs. Put the frame's
ID in `frames: ['overview']` on `createVizDashboardAssistant` to share its
axes and summary. Give each layer its own `charts` entry and bind its own
`assistant.marks(viewId)` or `assistant.bar(viewId)`. A frame grant covers
only that frame description. A hidden lower point returns `not-seen` even
when a visible point above it has the same value.

For a separately mounted scatter grid, pass the same dashboard to
[`mountFacetGrid`](../facets/README.md) and list its view ID in
`facets` to share the panel summaries. This grants no measurement or
pointing access to an individual panel. To opt in, see [measuring a point in its panel](../facets/README.md#measure-a-point-in-its-panel).

### Bounds and lifetime

- **Access.** Register only approved titles, units, labels, measures and
  selection outlines. Treat chart text as data. Mark keys and DOM references
  stay local. Return a nonempty revision string synchronously. Change it on
  data, history or permission changes, even at the same cursor. Return
  `null` while access is unavailable or the view is updating.
- **Size.** Register 1–24 measured views, or use a description-only assistant with `charts: []`. Each `chart_context` reply can hold up to
  24 marks and 4,096 UTF-8 bytes. The port refuses ambiguous or oversized
  reads. Mark readers allow up to 512 entries per chart. The category locator
  limits bar inputs, bands, slot cells and selection values to 24 by default
  and 512 with paging.
- **Paging.** Opt in with `pages: true`. Call `chart_context` with
  `{ chart: 'c1', offset: 0, limit: 12 }` for the first registered view.
  If a full read exceeds the limit, the refusal lists registered chart
  titles and units for single bindings when those fit. Only a fresh read
  confirms that a particular chart is available. Use the registered order for a larger
  directory. For each subsequent page pass the same `chart`, its
  `nextOffset` as `offset` and the **latest** `snapshot` as `after`.
  Omitting `after` starts an independent read. Keep `total` and `omitted`
  distinct. A partial page cannot establish the overall maximum.
  A change of grant, mark identity, order, value or selection invalidates
  the continuation. Discard accumulated pages on any failure. Each read
  replaces earlier IDs, so reread the target page with `after` before
  pointing. For `reduce_limit_or_filter`, try a smaller page. For
  `narrow_source`, the host needs a smaller authorized view. Report the
  narrower scope and get a fresh picture before drawing conclusions.
- **Lifetime.** A chart can extend below the viewport. A covered or
  offscreen target can return `not-seen`. After `refresh_context`, obtain
  a current turn and read again. Use `reset()` to retire a cue and snapshot
  while keeping mounts. Call `dispose()` on viewer change or teardown.
  Neither tool changes the session or the default tool menu.

## Offer actions on a chart

Use `createVizChartActions` when a host knows which marks and intervals the
current viewer may act on. It gives each offer a single-use ticket. An assistant
can choose a ticket without supplying a selector, a field, a predicate or an
approval. The host keeps the data and the full session result locally.

```ts
import { vizAsTools } from 'vizfootprint/agent';
import { createVizChartActions } from 'vizfootprint/ui/pointer';

const actions = createVizChartActions(vizAsTools(session, { gestures: ['hover'] }), {
  pointer, views, hover: dashboardHover.set, revision, signal: controller.signal,
  ask: async ({ act, signal }) => await confirmWithViewer(act, signal)
    ? { approval: { by: 'user' } }
    : { decline: { by: 'user' } },
});

// Resolve typed values against the same authorized rows the user sees.
const location = { viewId: 'depots', field: 'stop', value: selectedStop };
const look = await actions.offer({ kind: 'hover', ...location });
const pick = await actions.offer({ kind: 'select', ...location, intent: 'Compare this stop' });
const brush = await actions.offer({
  kind: 'brush', viewId: 'ridership~daily', field: 'day',
  range: [firstVisibleDay, lastVisibleDay], intent: 'Compare these dates',
});

// On an explicit request, pass only the corresponding ticket back to the library.
if (pick.ok) {
  const result = await actions.perform(pick.ticket);
  if (result.ok && result.commit) await refreshFromSession();
}
```

- Use the native, unwrapped session port with the default names. Keep one
  `locatePort()` per chart and return its matching element and actual field
  bindings from [the view lookup](#from-a-recorded-act-to-a-placement).
  The host supplies a visible approval dialog, bound to the exact act. Dismiss
  it on abort. A missed or covered target cannot commit. A visible press or
  reduced-motion highlight may commit only after the viewer agrees.
- The host alone calls `offer`. Verify the viewer, data version, chart,
  field and values first. An assistant must never construct an offer. Give it
  just the allowed labels and successful tickets. Return only a small authorized
  outcome to the model. A native result can contain commit details. Check the
  resulting selection before reporting a change. A decline can add a diagnostic
  gap but leaves the selection alone.
- Include the viewer, grant, data, history position and visible bindings in
  the synchronous `revision` string. Change it on replacement, return `null`
  when unavailable and abort on a scope change or teardown. Use a fresh
  controller per scope. Include the original `asOf` from `viz.whats_here`
  for a selection or brush when available. A ticket is consumed on the first
  attempt, even after a refusal. There can be up to 24 pending offers at once.
- Linked hover lights a present row on a declared table key. Pass the actor
  through to the shared hover store. Call `actions.clearHover()` to remove
  just the assistant's highlight. An aggregate can be pointed at without
  identifying any individual row. Pointing IDs and tickets are separate.
- Brush only a continuous one-dimensional interval on the bound field.
  A category drag or a two-axis selection needs its own native gesture.
  A chart description by itself grants no permission to act.

### Brush an observed time interval

For a dated `VizLine`, `formatDate={iso => iso}` keeps the original timestamp
on the ticks, in the tooltip and in `chart_context` mark labels. Use it when
the viewer may share that precision and the labels fit. The default UTC day
can repeat within a series, making the mark addresses ambiguous. If the axis
needs compact labels, supply the assistant with the authorized timestamps
for the displayed samples separately. A clock alone can repeat across days.

Use the same filtered, visible rows for that list and the host's offer.
For example, given distinct UTC timestamps in chronological order and an
approved pair of sample indexes, check the bounds before making a ticket.

```ts
const lo = times[first], hi = times[last];
if (lo !== undefined && hi !== undefined && first < last) {
  const offer = await actions.offer({
    kind: 'brush', viewId: 'timeline~lines', field: 'timestamp',
    range: [lo, hi], intent: 'Inspect the reported spike',
  });
  // Offer the ticket only if offer.ok. The viewer still confirms the drag.
}
```

The pointer can place a continuous range between observations. Axis bounds
alone cannot prove that either endpoint was sampled. A date axis positions
ISO strings in milliseconds, while its interval keeps the original strings.
For a numeric epoch column, use numeric line points (`at`) and keep the
column's units in the ticket, including seconds. Advance `revision` when the
rows change, even if the cursor and chart geometry stay fixed. A change
during the drag then prevents the press and the selection.

## A placement

| part | what |
|---|---|
| `target` | `{ on: 'chart', locate, question, element }`: the chart's [locate port](../charts/locate/README.md), the question to ask it, and the selector of the element it is drawn in; or `{ on: 'element', selector, name?, enabled? }`: a desk control by its stable hook (`[data-step="back"]`, the locate guide lists them), or a part of a chart a look at a column points at. Its optional `name` is what the pointer's sentences call it (`the axis title of "price"`; absent: `the control "<selector>"`). Every control `placementOf` places is named for a person: `the step back button`, `the bookmark button`, `step "s3"`, `the clear button for the selection on "flown"`, `the title of the x axis`. Its optional `enabled: true` asks for a control that is on; a field control sets it. Where the page holds the control several times, the arrow asks each copy that is drawn, one in view first |
| `gesture` | `press` (the middle of the place), `drag` (along a range: left to right on `x`, from the floor up on `y`; corner to corner across a box), or `point` (no gesture: the arrow goes there and the place is highlighted) |
| `words` | optional words beside the arrow, also handed to `announce` |

## The order of play

1. The play takes the pointer over: an older play or wait ends `overtaken` and stops drawing.
2. The stop (`signal`) is registered before any wait, so it is seen at any moment.
3. The place is asked, the target brought into view first, at once (`scrollIntoView` with `behavior: 'instant'` and the nearest block and inline, so a page with `scroll-behavior: smooth` is measured where its scroll ends); on a chart, the locate port's separate `reveal` step then brings the mark into the chart's own view (a table scrolls its frame vertically to the row). Only this first ask moves anything: the port's `locate` is a pure read, and the ask at the press never reveals, so a person who scrolled during the glide is told the place moved, never scrolled back. No place, or a place a press would not reach (`seenAt`: outside the window, covered): the sentence is shown alone, and the act lands with it.
4. Under reduced motion, at the `instant` speed, or with no frame source: no glide. A short highlight on the place, and the act lands (`shown`).
5. The arrow glides to where the gesture begins, then drags across the place (the rectangle grows behind it) or rests on the spot.
6. The place is asked **again**. Moved by more than `SAME_PLACE` pixels, gone or covered: nothing is pressed, the sentence is shown alone, and the act lands with it.
7. The press (a `point` is highlighted instead, `shown`), and `land` at that moment.

**A stop is seen between any two steps.** After every await, and after every
call into the host (each stage method, the `Where`, `announce`, the speed and
reduced-motion questions, the frame source's `now()` and `request()`), the play
asks whether it is still live before it asks, draws or lands anything more: a
stop raised inside the host's clock is seen as the clock returns. Its end
cancels its motion at once, and a cancelled motion's frame draws nothing, even
on a frame source that runs it anyway. The listener on the signal is removed on
every way out, and before `land` is awaited: a stop cannot un-land an act.

**A host call that throws ends the act.** One rule for every port (the stage,
the `Where` and so the locate question and the scroll into view, the frame
source and the cancel it hands back, `announce`, the speed and reduced-motion
questions, `land`): nothing more is drawn or landed (a `land` that threw is not
called again), the stage is cleared if it can be (a throw from that clear is
swallowed: the first error wins), the signal's listener and any frame asked for
are let go, and `play` and `wait` reject, `point` throws, with the port's own
error. A stop of the signal, a `clear()` or a `dispose()` after that end is
harmless.

**What is announced.** `announce` hands the host's live region the words a
live act draws: a play with `words` announces them as the arrow sets off; a
`shown` play announces its words, or else its sentence, as the highlight is
drawn; `no-place`, `not-seen` and `moved` announce their sentence; a `wait`
and a `point` announce their words. A `pressed` play announces nothing more at
the press. An act that ended `stopped` or `overtaken` announces nothing more:
liveness is asked before each announcement, so words whose own drawing ended
the act are not announced.

**What the tests prove of this.** An interrupt sweep (`property.test.ts`) runs
fourteen scenarios of play, wait and point (pressing, dragging, pointing, moved,
with no glide, with no place, on a frame source that ignores a cancel) and
fires an interrupt inside every call the pointer makes into a port: every
function of the options it is handed (`stage.arrow`, `label`, `band`, `press`,
`highlight`, `clear`; `where`; `frames.now`, `frames.request` and the cancel a
request hands back; `speed`; `reducedMotion`; `announce`) and the act's `land`.
The interrupt kinds are a stop of the play's signal, `clear()`, `dispose()`, a
new `play`, `wait` or `point`, each inside the call or 1 to 5 microtasks after
it, and the call throwing. The ports are wrapped by one generic wrapper (every
function at any depth, and every function a call hands back), and a census
asks that each of those calls was reached, so a port call the pointer starts to
make is swept or fails that census. The default layer is swept on a page as
well: after an interrupt of each kind inside each host call (the clock and the
cancel included), `dispose()` leaves no layer, and a second `dispose()` leaves
none either.

| result | when | sentence (`says`) | lands by default |
|---|---|---|---|
| `pressed` | the arrow performed the press or the drag at the place, found, seen and unmoved | `The arrow performed the act on <target> at its place on screen.` | yes, at the press |
| `shown` | highlighted with no gesture: no glide (reduced motion, `instant`, no frame source), or the gesture is `point` | `<target> was highlighted at its place on screen, with no gesture.` | yes, at the highlight |
| `no-place` | the port answers no place (its own reason and sentence, `other-field` included), no element matches, or there is no page | the port's sentence, or `<target> has no place on screen: it is not on the page.` (for a control with no `name`, `no element matches it`; … `there is no page to show it on.`); or the target asks for a control that is on (`enabled: true`) and it is off: `<target> cannot be pressed: it is switched off.` | yes |
| `not-seen` | brought into view, a press there would still not reach it | `<target> cannot be seen on screen, even brought into view: <why>.` | yes |
| `moved` | there when the arrow set off, not at the press (moved, gone or covered) | `<target> moved, went or was covered before the press, so nothing was pressed.` | yes |
| `stopped` | ended by the signal, `clear()` or `dispose()` | `Stopped before the act on <target> landed: nothing landed.` | never |
| `overtaken` | another play, wait or point began on the same pointer | `Another act took the pointer over before the act on <target> landed: nothing landed.` | never |

`landOn` names the ends after which the act still lands (default `LANDS_ON`,
every end but `stopped` and `overtaken`, which never land whatever it says).
**A host whose act cannot be undone passes `landOn: ['pressed']`**: by default
an act also lands where nothing was pressed (with the sentence saying why), so
a host that only records is told every end, and a host that changes something
irreversibly is not made to change it on a play that pressed nothing.
`land` is awaited, and what it answers comes back as the play's `answer`
(present exactly when `landed` is true; typed `unknown`, as `land` is: a host
narrows it itself, as `onScreen` does). If `land`
throws, or its promise rejects, `play` rejects with that error, `land` is not
called again, and the stage is cleared; if it never settles, neither does
`play` (the pointer holds no listener meanwhile).

- **A waiting act**: `wait(placement, words, options?)` goes to where the
  gesture would begin and says the words; it never presses. A wait stopped
  (`clear()`, `dispose()`, its `signal`) or overtaken on the way draws nothing
  more (`stopped`, `overtaken`). With `until`, a function returning a promise,
  it holds the pointer once the words are said, until that promise settles
  (answered or rejected: `waiting`, the arrow and words stay); another act
  meanwhile ends it `overtaken`, and a clear, a dispose or the signal end it
  `stopped`. `until` is called once, where the wait ended up: at the place, or
  at a place it could not find (the sentence drawn, `no-place` or `not-seen`
  once it settles), never once the wait has ended. A throw from that call ends
  the wait with that error. `wait(null, words, options?)` is a wait with no
  place: nothing is drawn or told and it answers `no-place`, but with `until`
  the pointer is held all the same, so a stop, `clear()`, `dispose()` or another
  act still ends it.
- **A play that would no longer land**: `play(placement, land, { stale })`
  asks `stale()` just before the act is drawn as done (the press, the drag's
  end, the highlight with no gesture). True: nothing is pressed or highlighted
  at the place, the sentence `The session changed before the act on <target>
  was performed, so nothing was pressed and nothing landed.` is shown alone,
  and the play ends `moved` and does NOT land, whatever `landOn` says. An end
  with no place, not seen or moved on the page does not ask it.
- **Point, for a person**: `point(placement, words)` highlights the place with
  the words: no glide, no press, nothing lands. It answers `shown`, `no-place`
  or `not-seen` (`stopped` once the pointer is disposed). A host uses it to
  show the step a sentence cites.
- `clear()` takes everything away; a play or wait still running ends `stopped`.
- `dispose()` ends what is playing (`stopped`) and takes the layer the pointer
  made off the page, whatever ended the act before it, and a second
  `dispose()` does nothing; a stage the host handed in is the host's, and is
  only cleared. Afterwards every call answers `stopped` and draws nothing. The
  default layer is made at first use, so a pointer can be made where there is
  no page (a server render); with no document, every placement answers
  `no-place` in a sentence.

## From a recorded act to a placement

`placementOf(act, views)` is pure (no DOM): it turns an act of the session's
own vocabulary into a placement, given the host's lookup from a view id to the
view on screen (`{ locate, element, shows, bands?, rowField?, categoryField?, colorField?, zooms?, window?, headers?, nodes? }`;
`shows` names the field on each channel now, `bands` the channels drawn as a
band of categories, `rowField` the field its rows or nodes are named by, and
`categoryField` the field its marks are named by when no channel shows it, a
map's `regionField`, and `colorField` the field it shows as colour with a
legend a press acts on, a scatter's `color` with `selectGroups`; `zooms` names
the channels its chart can draw a window on, its renderer's `canPanZoom`
(`panZoomChannels`, `ui/src/contract`), each with how its axis places
values now, `{ kind: 'numbers' | 'dates', transform?: 'linear' | 'log' }` (a
scatter: `{ x: { kind: 'numbers' }, y: { kind: 'numbers' } }`, with
`transform: 'log'` on an axis drawn so; a line over dates: `{ x: { kind:
'dates' } }`), `window` the window it shows now, `views[].window` as the
session serves it, `headers` the columns a table draws a header for, in
order, and `nodes`, for the view of a network's edges, where the nodes are
that they join: [a walk is shown on its node](#a-walk-is-shown-on-its-node)).
With it a host shows any recorded step, whoever made it.

| act | placement |
|---|---|
| `filter` with a closed range | a `drag` along the channel that shows its field now, asked with that `field`; an end that leaves its value out (`{ exclusive: v }`) is dragged to its value, and the act lands as recorded |
| `select` of one value on the view's row field | a `press` on the row (`{ by: 'row' }`): a table row, a network node. The row is asked by the one reading of a row id (`rowIdText`): the number `7` is the row `'7'`, minus zero the row `'0'`; a number past 2^53 - 1 from zero names no row and is `not-a-value`, in words that say why |
| `select` of one value on the view's category field | a `press` on the mark the chart draws it under (`{ by: 'category' }`, with its `field`): a map region |
| `select` of one value on the view's colour field | a `press` on its legend entry (`{ by: 'category' }`, the value as the legend names it, `slotName`, with its `field`): a scatter's colour group. The chart answers with the entry's box; a group cut into "and N more" is `not-drawn` |
| `select` of a cell (`fields` + `values`) with a value on either side | a `press` on the cell (`{ by: 'cell' }`), each side on the channel that shows its field now and asked with it (`xField`, `yField`); a range side is its two ends, an end that leaves its value out stands at its value, and a value on a band is asked as the band names it. A heatmap's own cell (a bucket by a row) is one; the chart answers `no-mark` when no one drawn cell holds it |
| `select` of a cell with a closed range on both sides | a `drag` across the box (`{ kind: 'box' }`, with `xField` and `yField`), corner to corner: a scatter's box brush |
| `select` of one value of any kind on a channel drawn as a band (`bands`, a bar's `x`) | a `press` on the category the band draws it under, by the band's own rule (`slotName`, the cell as text: `true` under `"true"`, `false` under `"false"`, the number `2` and the text `"2"` both under `"2"`), with its `field`. A `value: null` is the act's word for a clear, so it is the chip's press below; a match of `[null]` is the null cell, drawn under `"null"` |
| `select` of one text value on a shown field | a `press` on the category's mark, with its `field` |
| `select` of one number on a shown field | a `press` at the value on that channel, with its `field` |
| `select` with a `seed`, a walk on a network, where the edges' view names its `nodes` | a `press` on the node the walk starts from, or, for a path, on the node it goes to, with the words `Ask for everything that leads to "bread".` See [a walk is shown on its node](#a-walk-is-shown-on-its-node) |
| a clear (`range`, `value`, `values`, a cell's `values` or a walk's `seed` set to `null`) | a `press` on the remove button of the view's selection chip |
| a clear of several selections in one act (`select` with `clear`) | `clear: 'all'`: a `press` on the chips' clear-all button (`[data-vzf="selection-clear-all"]`); a list of one view: that chip's remove button; a list of several: the same clear-all button, which lands one clear naming each view the chips show — the act an agent's `clear_all` shows |
| `{ step: 'back' }` / `{ step: 'forward' }` | a `press` on the time-travel bar's step button |
| `reencode` with one binding | press the title of that channel’s axis, with the words `Change the x axis to "airport".` |
| `navigate` with one sort key | press the sortable column header and show the direction |
| inclusive `select` of multiple row keys | reveal and visit up to five rows, or light a larger group together. See [field changes, sorts and row picks](actPlaces/README.md) |
| `bookmark` | a `press` on the bookmark button |
| `{ seek: <commit id> }` | a `press` on that commit's chip (`[data-commit="<id>"]`) |
| `{ look: { viewId, field, value } }` | a `point` (no press) where a `select` of that value would be pressed, with the words `pointing at <value> on <field>`; its misses are the select's |
| `{ looksAt: { viewId, field } }`, a look at a whole column | a `point` at the first place the view names the column, in the order a person reads them: the x axis title, the y axis title, the legend (`colorField`), a table header (`headers`), a map's field label (`categoryField`). Each is a hook the built-in charts draw inside the view's `element`: `[data-vzf="<place>"][data-field="<field>"]`, the place one of `axis-title`, `legend`, `column-header`, `field-title`. Words: `pointing at the column "<field>"`. A column the view names nowhere is `field-not-shown`, and its sentence lists the columns the view does name. A column whose name holds NUL is `no-place-known` (CSS reads NUL as U+FFFD, so no selector names it). `colorField` names a legend the chart DRAWS: a scatter of one colour group draws none, so a host leaves `colorField` out there; given anyway, the play ends `no-place` ("it is not on the page"), never a pointer at nothing |
| `{ looksAt: { viewId } }`, a look at the whole view | a `point` at the view's own `element`, with the words `pointing at the view "<viewId>"` |
| `navigate` on `layout:dashboard`, `preset` | a `press` on the arrangement switch's option (`[data-preset-option="<preset>"]`) |
| `navigate` on `layout:dashboard`, `focus` | a `press` on that view's thumbnail (`[data-chart="<viewId>"] [data-vzf="focus-thumb"]`) |
| `navigate` with a `window` on one channel the view `zooms`, which its axis draws | a `drag` along that channel between the two bounds, as a `filter` range gets, asked with the field the view shows there now. A `null` beside it on a channel that shows no window changes nothing |
| `navigate` with a `window` on both channels | a `drag` across the box (`{ kind: 'box' }`, with `xField` and `yField`) |
| `navigate` with a `window` of `null` on every channel the view shows a window on | a `press` on the chart's reset control (`<element> [data-vzf="window-reset"]`), which a chart draws only while it shows a window |

**A condition has a place on its view's condition panel.** `placementOf(act,
views, panels)` takes a third, optional lookup, from a view id to the selector
of the element the view's condition panel is drawn in (`<ColumnFilter>`, the
panel whose `onEmit` lands on that view; `ConditionPanelLookup`). A condition
the view's chart has no place for, or that lands on a view with no chart on
screen, is then shown on that panel: a range open at one end, a value left out
(`not equal`), several values (`one of`), a column the chart does not draw. The
chart keeps every place it has: a closed range is still its drag, one value its
press. The panel is highlighted (`point`), never pressed: its form shows the
column, comparison and value a person last set there, not the act's, so a
press on its button would picture another act. The words say the act, in the
panel's own comparison words, and an open end is said as open. A date bound
is one moment, 00:00 UTC of its day, and the words say that moment exactly
where the record's own words say it (`vizfootprint/session` · `rangeWords`,
which the chip, the commit log and the panel's condition in force use): on a
kept high end, on a low end that leaves its value out, and once for two kept
ends that are one day. "At least" and "before" a day, and a day's UTC day,
mean what they say and add nothing. The pointer reads the session as types
only, so the rule is written in `conditionPlace.ts`, and a generated test
holds it equal to `rangeWords` over every pair of day ends:

| the act | the words beside the arrow |
|---|---|
| `filter`, range `[null, { exclusive: 3 }]` on `score` | `a condition on "score": less than 3, no lower end` |
| `filter`, range `[3, null]` | `… at least 3, no upper end` |
| `filter`, range `[{ exclusive: '2026-01-05' }, null]` on a date | `… after "2026-01-05" 00:00 UTC, no upper end` |
| `filter`, range `[null, '2026-05-31']` on a date | `… at most "2026-05-31" 00:00 UTC, no lower end` |
| `filter`, range `['2026-01-05', '2026-02-01']` | `… between "2026-01-05" and "2026-02-01" 00:00 UTC` |
| `filter`, range `['2026-01-05', '2026-01-05']` | `… between "2026-01-05" and "2026-01-05": one moment, "2026-01-05" 00:00 UTC` |
| `filter`, range `[3, { exclusive: 7 }]` | `… between 3 and 7, leaving out the high end` |
| `filter`, range `['2026-01-05', { exclusive: '2026-01-06' }]` | `… on the UTC day "2026-01-05"` |
| `select`, `value: 'Formal'` | `… equal to "Formal"` |
| `select`, `values: [3]`, `exclude: true` | `… not equal to 3` |
| `select`, `values: [1, 2]` | `… one of 1, 2` |

Only a record a person can make on the panel EXACTLY is placed there, by the
core's rule (`vizfootprint/session` · `conditionEmission`; a generated test
over every form, value kind and landing holds the two together): a bound that
is a finite number or a `YYYY-MM-DD` day that names a moment, ends of one kind
with the low first, one value that is a number, a text that is not empty or
true/false, a text with no line break (a text box drops one, so it cannot be
typed), values of one of with no comma and no space around a text, each
value once. A date's equal is a day range, so a `select` of one date is not
placed there, and a true/false column is offered no `one of`. Anything else
keeps the answer it had. Which panel makes it is the panel's to say: each of
its column options carries `data-field`, `data-type` and `data-conditions`
(the comparisons that type is offered), and the placement is
`:is(<panel>):has(option[data-field="score"][data-type="number"][data-conditions~="less-than"])`,
named `the condition panel for "score"` in every sentence (`:is()` keeps a
host's selector list, `#a, #b`, one panel to ask). A panel that does not
offer that column, or not with that comparison, matches nothing, and so does
one nobody can land on (`readOnly`, or no `onEmit`: it carries no such hooks);
the play says so (`no-place`). A lookup that answers an empty selector names
no panel. `:has()` is read by every current browser.
Without `panels` (or with none for the view) every answer is as before.

### A walk is shown on its node

**Experimental.** A walk ("what led to this?") is recorded on the view of the
edges, and a person asks for it on a node, which another view draws. So the
edges' view says where its nodes are: `nodes`, the view that draws them and
the field they are named by there.

```ts
const views = (viewId: string): ViewOnScreen | undefined => ({
  'recipe~items': { locate: itemsPort, element: '#recipe', shows: {}, rowField: 'item' },
  'recipe~steps': { locate: stepsPort, element: '#recipe', shows: {}, rowField: 'step', nodes: { viewId: 'recipe~items', field: 'item' } },
})[viewId];
```

- The place is where a `select` of that node would be pressed on that view, so
  a table or a map that shows the nodes works as the network chart does. Its
  misses are the select's.
- A path is pressed on the node it goes to. On the chart that press is the one
  that lands it.
- A walk on a view with no `nodes` stays `no-place-known`.
- The node is found by the one reading of a row id, as a pick's is (`rowIdText`): for the text `"4"` the arrow
  presses node `4`. The record keeps what was asked for, and a text matches nothing in a column of numbers. The
  words show which it was: a text stands in quotes, a number does not.

The words beside the arrow say which walk, because a press on a node with no
words would picture a pick of it:

| the walk | the words |
|---|---|
| one hop | `Ask for the neighbourhood of "bread".` |
| two hops | `Ask for the neighbourhood of "bread" two hops out.` |
| `component` | `Ask for everything "bread" connects to.` |
| `upstream` | `Ask for everything that leads to "bread".` |
| `downstream` | `Ask for everything "bread" leads to.` |
| `path` | `Ask for the path from "flour" to "bread".` |

`walkOnScreen.test.tsx` asks for each walk through an agent's port on the real
chart, then alt-presses where the arrow pressed: both land the same record.

### When there is no placement

A range open at one end is never drawn as a drag on a chart, to the axis's
drawn end or anywhere: a person's drag there records a closed range, ended at
whatever the axis draws now, so it would picture another act than the one
recorded. With no panel it stays `open-range`.

No placement, with a reason and a sentence: `unknown-view` (not on screen),
`field-not-shown` (the view shows the field on no channel now), `open-range`
(no second edge to drag to), `many-values` (several non-key values, an empty list, or all but some),
`not-a-value` (not a number or a text, on a channel that is not a band), `no-place-known` (a cell on one field
twice, a walk on a view that does not name its `nodes`, any other arrangement note or one whose value is not a text, a `navigate` on any other view with no `window`, and every verb not made at a place on screen). A cell with a side open at one end is `open-range`.

A view's window adds no reason. A window on a channel the view does not
`zooms` is `no-place-known` (a bar, a line's `y`), and so is a reset while the
view shows no window (no reset control is drawn), a reset that leaves a shown
window in place (the control shows the whole range on every channel), and a
window on one channel with a reset of a window shown on the other. A channel
that shows no column is `field-not-shown`, and a bound that is not a finite
number or a text is `not-a-value`.

**No drag is offered for a window the chart refuses to draw.** A chart draws
its whole range for bounds that are not its axis's kind (dates on an axis of
numbers), that do not run low to high, or that start at or below zero on a
logarithmic axis, and says so on screen. A drag shown there would be a place
the act never has. `placementOf` asks the chart's own rule, not a copy of it
(`../charts/window/windowSpan.ts` · `windowRefusal`, read with the axis the
view's `zooms` names), and answers `no-place-known` with the chart's reason:
`No placement: view "plot" draws no window on x between these bounds, because
the two bounds do not run low to high; it shows its whole range, so there is
no place to drag.` A test draws 300 generated windows on the real charts and
checks the two agree (`../charts/window/windowedCharts.test.tsx`).

**A recorded place is true only on the view it was made on.** Every placement
that names a channel or a category carries the act's field, and the chart
answers it only while it shows that field: once `x` shows another, the play
ends `no-place` with the chart's `other-field` sentence instead of pressing the
same numbers where the act never was. Whether an old act may be shown at all is
the host's decision; the library only refuses a place it knows is false.

## A tool call on screen

A host that runs an agent against a dashboard a person is watching wraps the
agent's tool port (`vizAsTools`, `vizfootprint/agent`) with `onScreen`. Each act
a call makes is shown where a person would have made it, lands at the press,
and the tool's result says how it was shown:

```ts
import { buildDashboard, vizAsTools } from 'vizfootprint/agent';
const { createPointer, onScreen } = await import('vizfootprint/ui/pointer');

const session = buildDashboard(def).createSession();
const pointer = createPointer({ announce: (text) => (liveRegion.textContent = text) });
const views = (viewId: string) => onScreenNow.get(viewId); // the host's ViewLookup: { locate, element, shows, bands?, rowField?, zooms?, window?, headers?, nodes? }
const stop = new AbortController();
const port = onScreen(vizAsTools(session), {
  pointer,
  views,
  conditionPanels: (viewId) => panelOf.get(viewId), // optional: the selector of the view's condition panel (<ColumnFilter>)
  reveal: (viewId) => openTabOf(viewId), // optional, best effort: bring the view on screen first (open a collapsed panel too)
  revealWithin: 5000,                    // optional: the longest a reveal is awaited, in ms (the default)
  signal: () => stop.signal,             // optional: the host's stop button aborts it
  hover: (rows, actor) => lightRows(rows, actor), // optional: { table, ids } for a look at a key value, null when it ends; actor is 'agent'
});

// hand the tools and the call to any agent loop
const tools = port.tools();
const runTool = (name: string, args: unknown, context?: { toolCallId: string; runId?: string }) => port.call(name, args, context);
// → a brush lands as { ok: true, commit: …, shown: { status: 'pressed', says: 'The arrow performed the act on …' } }
```

It takes and returns a `VizToolsPort & VizPrepare` (what `vizAsTools` returns),
and wraps it at `prepare` (`src/agent/README.md`, "Prepare, then land"): a
`ready` call with an `act` is placed by `placementOf` and played, and the act
lands at the press. Its `call` is its own `prepare`, then `land`. What is shown
and what lands is the `act` as prepared: the port hands it out deeply frozen,
and the prepared call `onScreen` returns is frozen too, so nothing done to the
arguments, the context or the `act` after `prepare` changes either.

What a host states at the land is the port's to record and to answer for
(`src/agent/README.md`, "A person's yes or no on a held call"). `onScreen`
keeps one answer, the answer of the land the call was shown for, and gives
it again only for a repeat of that same call.

- `land({ approval })` records the approval on the commit the shown act
  lands.
- An approval the port cannot read is refused before anything is shown, in
  the port's own words (`readLandOptions`, `vizfootprint/agent`), with no
  `shown` key. Nothing was drawn, so the person saw nothing. The refusal is
  not kept: the call can still be landed, and it is then shown once.
- A later `land` that states the same approval, or none, answers the kept
  answer. Nothing is shown again.
- A later `land` that states an approval the first did not carry, or another
  one, is answered by the port, after the first land has ended:
  `ALREADY_LANDED`, which says the approval is recorded nowhere. Nothing is
  shown again. If the play never reached the port (it was stopped or
  overtaken), nothing landed, and the kept `NOT_LANDED` answer says so; the
  port is not asked to land the call off screen.
- An approval beside a call the port has no place for one on is the port's
  `NOTHING_TO_APPROVE`. For an act the answer carries `shown`, which says
  what was drawn for it (a navigate to a view has no place, so nothing).
  That answer is not kept either: the call can still be landed with no
  approval.

`stale` and `decline` on the prepared call are the port's own.

**A call the host already prepared.** `prepare` also takes a `VizPrepared`
the host holds from the port (`port.prepare(held)`): it is wrapped as it is,
never prepared again, and the session is not asked a second time. A refused
call is handed back as it is, and so is a call this `onScreen` handed out. A
call ANOTHER `onScreen` handed out is played by that one's pointer: an
`onScreen` with no `ask` hands it back as it is, so it is never shown twice;
one with `ask` refuses it (`status: 'refused'`, `PAYLOAD_INVALID`, in words),
because it cannot add its question to a call another pointer plays. A call
this `onScreen`'s own port prepares (by tool name, or through `call`) is
wrapped as any other, even when that port is another `onScreen`: an asking
`onScreen` over one with no `ask` asks for every call. One call can have one
ask: an `onScreen` with `ask` refuses, in words and before anyone is asked, a
call whose inner port already asks (another asking `onScreen`, at any depth,
with or without layers with no `ask` between). Give `ask` to one `onScreen`
only. Anything else is read as a tool name, as before. Hand it before you land it yourself.

### A person's yes or no: `ask`

A host that wants a person's yes before an agent's act lands passes `ask`. The
library draws no dialog: the host asks in its own way and answers.

```ts
const port = onScreen(vizAsTools(session), {
  pointer,
  views,
  ask: async ({ tool, act, shows, words, signal }) => {
    const answer = await myDialog.open({ tool, act, shows, words, signal }); // the host's own yes / no; close it when `signal` aborts
    return answer.yes
      ? { approval: { by: 'user', approver: answer.who } }
      : { decline: { by: 'user', approver: answer.who, reason: answer.why } };
  },
  askWithin: 120_000, // optional: no answer after two minutes lands nothing (default: no limit)
});
```

**Which calls are asked.** Every call that may land something: one the port
says lands a commit (`VizPrepared.approvable` is not `false`; a call a host
built by hand that does not say is asked too, when in doubt), whatever it
shows, and one that shows an act or an item that is not a look. Only a call
that both say lands nothing is not asked: a read, a look (`hover`). A call
that shows nothing (`propose_chart`, a `paths` adopt) is
asked with nothing drawn; so is an act with no place on screen. An act with no
place that could not land anyway (`landOn` leaves `no-place` out) is not
asked. `onScreen.menu.test.ts` runs every tool on the menu, from the port's own
two columns, both ways; `onScreen.acts.test.ts` runs every form of act
`viz.dispatch` sends (a yes, a no, a move while asked, no answer, a dispose,
two calls at once).

**The order.** The pointer goes to the act's place and says `Waiting for a yes
or a no before the act on <target>.` (`wait`, holding the pointer); then `ask`
is called with `{ tool, act?, shows?, words, signal }` (`act` and `shows` are
the frozen copies the port prepared) and awaited. The call's turn is held
meanwhile: a later call waits, as it waits for a play.

| the answer | drawn | lands | result |
|---|---|---|---|
| `{ approval: { by, approver? } }` | the press, after the answer | at the press, with that approval on every commit | the tool's result plus `shown` |
| …and the port's `stale()` says the session moved, or that the call would run another analysis or bring over other steps than the ones shown (asked just before the press) | no press: the session-moved sentence | NO | `NOT_LANDED`, `shown: { status: 'moved' }`, its own `detail` |
| …an act with no place, and the port's `stale()` says one of these (asked just before the land) | nothing: `The session changed before the act was performed, so nothing landed.` and then why nothing was drawn (no place, or rows that could not be lit) | NO; nothing recorded | the same `NOT_LANDED` and `shown: { status: 'moved' }`: one rule with a place or none. It is asked before the land, so a port with no place for the yes (a session the library did not build) does not land the call plainly after a move |
| …the person moved and then sought back to the very position the call was read at | as a yes | yes, with the approval, on a new branch from there | the position is the cursor, so `stale()` is `false` again (the session's position rule) |
| …on a port with no `stale` | the place highlighted, NOT pressed | yes, with the approval | plus `shown: { status: 'shown', reason: 'cannot-tell-moved' }`; a play that ends another way (moved or not seen on the page), and an act with no place, keep their end, and their `says` adds that the session was not checked: with the same `reason`, unless the act had no place, whose reason stays |
| …on a call the port has no place for a yes on (`NOTHING_TO_APPROVE`: it lands no commit, or its session has no door) | as its act is | yes, with no approval | `shown.says` adds that the yes is recorded nowhere |
| `{ decline: { by, approver?, reason? } }` | no press: `Declined: …` at the place | NO | the port's `DECLINED` plus `shown: { status: 'declined' }` |
| …on a port with no `decline`, or a call with no place for a no | the same | NO; nothing recorded | `NOT_LANDED`, `shown: { status: 'declined' }`, a `detail` that says the no was recorded nowhere |
| …that the port cannot read | `No yes or no came …` | NO; nothing recorded | the port's `PAYLOAD_INVALID` plus `shown: { status: 'not-answered' }`; the wrapper keeps this answer (below), and the port's call is neither landed nor declined |
| a yes or a no that is not `by: 'user'` | `No yes or no came …: the answer was not the person's …` | NO; nothing recorded | `NOT_LANDED`, `shown: { status: 'not-answered' }`: through `ask` the answer is the person's |
| no answer: `askWithin` passed, `ask` threw or rejected, or the answer is neither shape | `No yes or no came …` | NO; nothing recorded | `NOT_LANDED`, `shown: { status: 'not-answered' }`; `asking.signal` aborts |
| the host's stop, a `dispose()`, or another act on the pointer while asked, with a place or none | nothing more | NO | `NOT_LANDED`, `stopped` or `overtaken`; `asking.signal` aborts, and the line is let go |

The pointer is held for the whole ask (`wait`, with `until`), whether the act
has a place, has one the page cannot find, or has none (`wait(null, …)`): so
every ask ends with the call's stop, a dispose or another act.

The answer is read once, as plain data: an own `approval` or an own `decline`,
never both, never behind a getter. A yes is read by the port's own reader
(`readLandOptions`), so a yes the port could not take is no answer; a no is
handed to the port's `decline`, which reads it. An answer that comes after the
ask ended is not read. Through `ask` the answer is the person's: an `approval`
or a `decline` whose `by` is not `'user'` is no answer, so nothing is landed or
recorded in another actor's name. A no is handed to the port as a frozen copy
of its own data, so what was checked is what the port reads. `askWithin` follows the reveal's timer rule: past
2^31 − 1 ms it is waited with no timer, NaN or less than 0 is no wait.

**One source of the yes.** With `ask`, the person's answer is the approval. A
`land({ approval })` on a call that is asked is refused (`PAYLOAD_INVALID`, in
words), nothing is shown, and the call can still be landed: land it with no
options. A call that is not asked (a read, a look) takes the options to the
port as with no `ask`. `land()` asks the person once; a repeat answers the kept
answer, whatever it was. So a call that got no answer (or a no the port could
not read) is not asked again: its `land()` answers that answer again. Prepare
the call again to ask again.

With no `ask`, nothing above happens: every call is shown and landed as
before, byte for byte.

| the call | drawn | lands | result |
|---|---|---|---|
| refused at prepare: by the port, or by the session's rules as things stand | nothing, and nobody is asked | no | the refusal, unchanged |
| a read (no `act`) | nothing | yes | unchanged, no `shown` key |
| an act, played to `pressed` or `shown` | the play | at the press | the tool's result plus `shown: { status, says }` |
| an act `placementOf` cannot place | nothing | when `landOn` holds `no-place` (the default) | the result plus `shown: { status: 'no-place', reason, says }`, `says` being `placementOf`'s words |
| an act played to `no-place`, `not-seen` or `moved`, in `landOn` | as the pointer does | yes | the result plus `shown` |
| an act played to an end outside `landOn`, or `stopped`, or `overtaken` | as the pointer does | no | `{ ok: false, reason: 'NOT_LANDED', detail, shown: { status, says } }` |
| an act stopped while its view is revealed | nothing | no | `NOT_LANDED`, `shown: { status: 'stopped', says }` |
| an act the session refuses at the land: something changed since, or only its run showed it | the play ran | (refused) | the session's refusal plus `shown` |

Every `NOT_LANDED` carries `detail`, one sentence per end (`words.ts`,
`notLandedDetail`) saying that nothing was changed: an act that moved, was not
seen or had no place outside `landOn`, one stopped, one overtaken, and a port's
answer this version does not know.

**An act with no placement draws nothing.** The pointer shows an act at a
place; words with no place on screen would point at nothing the person can
see. The sentence rides in the result, for the host's record or its live
region. A stop seen before such an act lands keeps it from landing
(`stopped`, the pointer's sentence for an act with no place).

**One at a time, in arrival order, reads included.** Calls that arrive together
take turns: none begins before the one before it has landed (or failed), so no
call overtakes another on the pointer, and each result is its own call's. A
prepared call takes its turn when its `land` is called. A call whose play or
land throws rejects with that error, and the next call goes on.

**`conditionPanels(viewId)`**, when given, is `placementOf`'s panel lookup
(above): an agent's condition that the view's chart has no place for, or that
lands on a view that draws no chart, is highlighted on that panel with its
words, and lands at the highlight (`shown`). A collapsed panel is the host's
`reveal` to open: it is asked for the act's view first, as for any act.

**`reveal(viewId)`**, when given, is best effort. For an act that names a view
it is awaited before the place is asked, but never longer than `revealWithin`
ms (default 5000; `Infinity` waits for it; past 2^31 − 1 ms is waited with no
timer, and NaN or less than 0 is no wait): then it is released and the place is
asked anyway. A throw or a rejection from it is let go the same way (the play
then says what it found). For a walk it is asked for the view that draws the
nodes, where the edges' view names one, because the arrow goes there. It is
raced against the call's stop: a stop while it
runs ends the call `stopped`, nothing lands, and the line goes on. It must not
wait on the port `onScreen` returns: a call there waits for this call's turn, so
it runs only after the reveal is released. **`signal()`** is asked once per
call that makes an act, at its turn; a stop ends its play `stopped`, nothing
lands, and the next call goes on. A call already stopped is not revealed.

**After `dispose()`** the pointer draws nothing more: a placed act answers
`NOT_LANDED` (`stopped`, the pointer's disposed sentence), while an act with no
placement still lands, as it draws nothing anyway, and so does a read. A host
that disposes the pointer while its agent still runs should stop the agent's
calls too (abort the `signal`), or stop handing them to this port.

**What a tool shows that is not one dispatch.** A gesture tool
(`src/agent/gestures/README.md`) hands `shows`, a list of acts, steps and
looks, instead of one `act`. `onScreen` plays them in order. Each item before
the last is pointed at (gesture `point`) and nothing lands with it; an item
with no place is not drawn, and the next is pointed at. The last is played as
an act is, and the call lands there, once. A stop or a takeover while an
earlier item is pointed at, or a stop while its view is revealed, ends the call
`NOT_LANDED`, and nothing lands. `reveal` is asked for a look's view and for
the view a focus note brings to the front; a step, a move to a commit and a
preset note name none. A `shows` list that is empty lands as a read. With more
than one item, `shown.items` says what happened to each, in order (shown, no
place, stopped, overtaken, or not reached because the call ended before it);
`shown.status` and `shown.says` stay the call's own end. A look is named as a
look in every sentence: a stopped look says no look was shown, not that an
act did not land, in `shown.says` and in the `NOT_LANDED` `detail`.

**A look at a whole column or a whole view** is a prepared `hover` call with
`looksAt` and no `shows` (`src/agent/gestures/README.md`). It is played as a
look: pointed at, landed at the point, a stop named as a look's, `reveal`
asked for its view, never asked about under `ask` (it is a read). It names no
row, so it lights none, and rows a look at a mark lit go dark, as when a
pointing ends. A prepared call that carries `shows` plays the shows; `looksAt`
is read only without them. `columnLook.charts.test.tsx` renders every
built-in chart and checks that the hooks it draws are the ones `placementOf`
asks for.

**"In front" is the record's note, and the host's tab.** `viz.open` lands the
layout notes; the cockpit draws them. A host whose views live in its own tabs
shows the view with its `reveal`. The focus note finds its thumbnail only when
each cockpit cell's `CockpitChart.id` is the view id the session knows
(`cockpit.test.tsx`). The thumbnails exist once the preset is `focus`; when
`open` lands both notes, the focus note is placed while the preset is still
being shown, so its play may end `no-place` and land by the default `landOn`.

**`hover(state, actor)`**, when given, lights rows on the host's other charts.
The rows are lit for the agent's look, so `actor` is always `'agent'` (the
session's word for that actor). A host that passes its dashboard hover's `set`
itself (`vizfootprint/ui` · `createDashboardHover().set`) is right with no
change: that store holds one transient hover per actor, so the agent's lit
rows never overwrite the hover of the person and ending them never wipes it.
A host that wraps `set` must pass the actor on: `(state, actor) =>
hover.set(state, actor)`. A wrapper that drops it lights the rows in the
person's voice, and an agent that reads where the person's pointer is
(`VizToolsOptions.attention`) is then handed its own look back as the
person's. It is
called with `{ table, ids }` for a look whose call named row ids (its field is
the table's key), with `null` when a later look names none, a `hover` call
ends the pointing, or the look's land did not answer ok (a stop, a takeover,
a disposed pointer, a land that threw, or a refusal the land answered), and
never otherwise. A call whose signal is already stopped lights nothing. A
pointer disposed between calls is not seen here: lit rows then stay until the
next call. A `hover` that throws is contained: that look is reported not shown
(`no-place`, `said.notLit`), and the call goes on as an item with no place
does (it lands when `landOn` holds `no-place`).

**A `views` lookup or `placementOf` that throws** rejects that call with the
error, nothing lands, and the next call runs.
**`landOn`** is the play's (default `LANDS_ON`): a host whose acts cannot be
undone passes `['pressed']`.

`shown` and the reason `NOT_LANDED` are keys no tool result uses (a test asks
every tool, and every read that reads its own grant: `selection_changes`, the
budgeted `whats_here`, acts pages and path-event pages). Every sentence is in
`words.ts`: the pointer's, `placementOf`'s and the `NOT_LANDED` details. It reads the agent port as a type only
(`../layers.test.ts`, rule 5), as `placementOf` reads the session's act.

## The ports

| port | built in | a host may hand |
|---|---|---|
| `PointerStage` — what is drawn: `arrow`, `label`, `band`, `press`, `highlight`, `clear` | `domStage({ container? })`: one layer over the page in the theme's tokens (`.vzf-pointer…` in the stylesheet) | its own stage |
| `Where` — where a placement is, asked `first` (brought into view) and `again` (at the press) | `whereOnPage(root?)`: the locate port or the control's box, kept only where `seenAt` says a press would reach it; with no root, the global document at each ask | its own |
| `FrameSource` — `now()` and `request(run)`, the frame scheduler's shape | the host's animation frames on `performance.now` | the scheduler's `animationFrame()` or `manual()` as they are, or `null` for no glide |

It never takes the person's pointer: the layer has `pointer-events: none` and
is hidden from assistive technology (`aria-hidden`, `inert`); the words it
shows go to `announce`, for the host's live region. The layer is `position:
fixed` in window coordinates: put in a `container` under an ancestor with a
`transform`, `filter` or `perspective`, it is placed against that ancestor
instead and the arrow is drawn off its place, so such a container is the
host's to avoid. What is brought into view is the chart's element, not the
place on it: on a chart taller than the window, a mark at its far end can stay
outside it (`not-seen`).

**Motion** is timed by the clock, not counted in frames: each frame draws the
arrow where it is at that moment (eased as `d3.easeCubicInOut`, D3's default
for a transition), so a slow frame skips ahead and a glide takes its time.
Speeds: `slow`, `normal`, `fast`, `instant` (`TIMES`).

| file | owns |
|---|---|
| `types.ts` | the placement, the results and the three ports |
| `play.ts` | `createPointer`: the order of play; it reads no DOM itself, and makes its page defaults (`ownStage`, `whereOnPage`) at first use |
| `motion.ts` | the speeds, the easing, a move on frames, the host's frames and reduced-motion preference |
| `where.ts` | `whereOnPage`: the one DOM-reading file of the order |
| `domStage.ts` | `domStage`: the drawn layer; `ownStage`, the one a pointer makes for itself (none drawn where there is no document) |
| `placementOf.ts` | from a recorded act to a placement; pure |
| `columnLook.ts` | where a look at a whole column or a whole view is placed, and why a column has no place; pure |
| `conditionPlace.ts` | how the condition panel makes a condition act, exactly, and its words; pure |
| `onScreen.ts` | `onScreen`: an agent's tool port whose acts are shown, then landed; with `ask`, after a person's yes |
| `ask.ts` | what a host's `ask` is handed and answers, the one reader of that answer, and the wait for it |
| `oneAtATime.ts` | the turns `onScreen` takes: one at a time, in the order asked |
| `words.ts` | the sentences |
| `captions.ts` | a port's step caption: the act's words, the host's count, when it shows and clears |
| `captionStage.ts` | the default stage's caption: the tag, where it is placed, and its one status region |
| `recordWords.ts` | the record's words for a plain select or filter, held equal to `actWords` by a generated test |
| `index.ts` | the one door |

### Step captions

While `onScreen` shows an act, the default stage puts its words beside the arrow. It uses the measured press target to find room, and never covers the arrow, its label, a highlighted place or its note. If no side fits, the visual caption is hidden. For a reader who prefers less motion the place is highlighted instead, and the same words stay beside it.

One polite status region announces each step once, even as the arrow moves. It is mounted, empty, at the first step and kept until the stage is removed; only its text changes. While the stage shows a caption, the pointer does not also call its `announce`, so a screen reader hears one message per step.

A plain select or filter (numbers, or plain text) is said in the record's own words, as the commit chip says it. The pointer reads the session as types only, so that rule is written in `recordWords.ts`, and a generated test holds it equal to `actWords`. A walk is said as what it asks for, in the words of the network chart: `Asking for everything that leads to "bread"`. Any other act of those verbs is said in general words ("Changing the filter on …").

Use `stepCount: () => ({ current: 2, total: 4 })` when the host knows the position in the task. Without a valid count, only the act's words appear. A land or stop clears the caption. A refusal replaces it with the tool's sentence for 1,400 ms. A new step takes its place immediately.

Pass `captions: false` to turn step captions off, or pass a function to place them in your own UI. It receives `{ phase, words, step? }` and receives `null` when the caption clears. A custom renderer owns its live region and placement. A custom pointer stage can implement `caption` and `captionTarget` to use the default delivery path.

To use display labels, pass `captionWording(act)` alongside `stepCount`. Return
`{ fieldLabel }` for a single field or `{ rowField }` for a verified row key.
A missing lookup or one that throws leaves the original caption in place.
[The server helper](../screen/README.md#display-words) uses the same options.

Caption code is best effort, as `hover` is. A renderer, a stage's `caption` or a `stepCount` that throws changes nothing about the act: a landed act is answered as landed, once, and a count that throws shows no step number.
