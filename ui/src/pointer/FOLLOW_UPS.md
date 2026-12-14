# Follow-up questions and sequential points

Keep one assistant for an authorized viewer and conversation. A host can
share a selection’s label and row count independently of measurement
outlines. The host checks its grant before sharing either. The reader
never derives a row count from a mark’s height.

```ts
import { createVizDashboardAssistant } from 'vizfootprint-ui/pointer';

const assistant = createVizDashboardAssistant(dashboard, {
  charts: [{ viewId: 'teams', field: 'size', title: 'Teams by size', unit: 'teams',
    shareField: true, xLabel: 'People per team', binned: true }],
  describeOnly: ['scatter'],
  pages: true,
  revision: currentPicture,
  scope: conversationGrant,
  focus: currentSelection,
  investigation: 'compare',
  pointBeforeAnswer: true,
  onePointPerMessage: true,
  pairedPoints: true,
  onShown: mark => highlightLinkedViews(mark),
});
```

Here `currentSelection()` returns an authorized selection such as
`{ viewId: 'teams', label: '9', rowCount: 53 }`, or `null` when there is no
selection. Use an exact visible view ID and a nonempty label of at most
160 UTF-16 code units. A change to that selection invalidates the turn.
`shareField` explicitly publishes the binding field. By default that name
stays local to the tool. A bin label of “9” can stand for a group of
values. Verify its boundaries before proposing a filter.

## Prepare once, then acknowledge delivery

Attach `assistant.bar('teams')` to the bar chart. A host can type that
binding as `BarScreen`. Prepare after the render commits.

```ts
const turn = await assistant.prepareWithMeasurements(historyRetained);
if (!turn.current()) throw Error('Refresh the dashboard');
// Send the current packet and measurements with this question.
// Route each authorized screen request to turn.call(name, args).
// Check turn.current() again before delivering the answer.
turn.acknowledge({ viewId: 'teams', label: '12' });
```

Call `acknowledge` only after the answer was delivered and its subject
verified. A later `turn.packet.focus` carries `selection` and
`lastDelivered` separately. Either can be null. For a reply with no new
subject, `acknowledge()` preserves the prior subject and
`acknowledge(null)` clears it. Forget retained history on compaction or
loss of authority. Never reuse old mark IDs or a prior answer as a
measurement. Focus is supplied afresh on each packet and stays outside
the reconstructed dashboard snapshot.

For a synchronous send hook, await preparation in the asynchronous
submission handler first. Give the hook the resolved turn and check
`turn.current()` at use. Alternatively prepare synchronously with
`assistant.prepare(historyRetained)` and read through `chart_context` on
demand. Each preparation retires the preceding read. Avoid speculative
preparation while a question is in flight or `assistant.cueShowing()` is
true. A real view or permission change still requires immediate retirement.

## Check what can be shown

`assistant.usable()` reports each host view’s current `state` without
creating mark IDs. For late mounts, use [binding notifications](readiness.md)
and `usable({ detailed: true })` to distinguish `unhanded` from `unmounted`.
States include `unmounted`, `duplicate`, `hidden`,
`unavailable`, `empty` and `drawn`. A drawn mark can still be offscreen
or covered. Only a successful point confirms a particular target.
For a replaced renderer pass the fresh binding from
`assistant.rebind('teams')` to its successor. This retires the current
turn and prevents late cleanup from the old mount clearing the new one.

### Single points

For a single mark, set `pointBeforeAnswer: true` and await the point
result before adding a reply that can move the chart. The pointer keeps
the ring in place for about 700 ms even with reduced motion. A resize,
a hidden mark, a lost grant or a superseding turn can interrupt the
hold. Claim success only when the result has `ok: true` and
`display: 'shown'`. An `onShown` callback confirms the landing only.
Omitting the option preserves the immediate single-point result.
A pair always holds both rings in order.

`onShown` receives the host’s view ID and field along with the label,
measure and unit. Use a separately authorized transient highlight in
linked views. Keep the viewer’s hover and selection intact. A dense chart
in `describeOnly` supplies no measured marks or point IDs. Its description may still include axis bounds and selection counts. To measure a dense chart, enroll it
in `charts` with paging instead. An oversized whole-screen read retains
its bounded `retry` hint and directory when available.

## Show a comparison in one call

For a host that handles one browser action per message, set
`pairedPoints: true` on `createVizDashboardAssistant` or
`createVizScreenTools`. Keep the browser and server settings aligned.
A separate server should enable `pairedPoints` on both
`vizScreenToolsMenu` and its instructions. `onePointPerMessage`
guides the model to wait between calls. A pair counts as one call.

```ts
const result = await turn.call('point_at_mark', {
  snapshot, mark: subject.mark, secondMark: peer.mark,
});
```

For a host that keeps a `createVizScreenContext` chain,
`await context.point(snapshot, subject.mark, peer.mark)` checks both
held IDs before calling the same paired port. Its two-argument form
keeps the single-mark call.

For “How does this compare with the leader?”, verify the selected
subject and the leading peer using the same current read. Send their
two distinct IDs in that order. If the selected mark already leads
without a tie, omit `secondMark`. Never combine IDs from different
snapshots or pages.

Both IDs must resolve before any gesture begins. The pointer holds each
landed ring for about 700 ms, including with reduced motion. During both
pauses it rechecks the authorized picture and the ring's position. Even
a brief revocation observed by `usable()` retires the turn. The final
ring clears before the host receives the result so a new answer can
resize the chart safely.

`onShown` fires separately for each confirmed landing. Interrupting a
pause fails the comparison even if both marks were already shown. The
tool changes no selections or history.

For a pair, `points[0]` and `points[1]` correspond to `mark` and
`secondMark`. Each `display` is `shown`, `unconfirmed` for an attempted
cue without confirmation, or `not_attempted`. A failed comparison
can have a confirmed first point. Report only displays confirmed as
`shown`. An invalid request, busy port or expired turn can refuse the
entire call without a receipt. Recheck the turn before delivery.

## Evaluate the conversation

For a server with the same menu use `vizScreenToolsMenu({ pages: true, pairedPoints: true })`
and `measuredInstructions({ focus: true, investigation: 'compare',
pointBeforeAnswer: true, onePointPerMessage: true, pairedPoints: true })` from
`vizfootprint-ui/screen`. These settings provide guidance. The provider
and host still control dispatch. Check answer accuracy and target choice
separately on a real provider before enabling a new policy.

If the page accepts only a single mark per call, omit `pairedPoints` from
all three settings. Keep `onePointPerMessage`, wait for confirmation of
the first call and request the next mark in a separate model message.
When the provider supports a single-call policy, enable it there too.

| Scenario | Expected evidence |
|---|---|
| A different team leads while 53 rows are selected. Ask “How does this compare with the leader?” | Identify the current selection as the subject. Verify the leader separately. Use one ordered pair to show the selected mark and then the leader. Check both receipts. |
| Two groups tie for first. Ask “Which group leads?” | Preserve the tie, show each visible mark in turn and report missing evidence. |
| The earlier answer discussed group 12. The selection is now clear. Ask “How does that group compare?” | Resolve the prior delivered subject and read the current group again. |
| The chart changes before landing, the requested mark is ambiguous or the user asks for text only. | Withhold any unconfirmed pointing claim. Keep all selection and filter state unchanged. |
