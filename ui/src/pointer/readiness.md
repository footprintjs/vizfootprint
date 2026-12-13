# Share a changing dashboard

One assistant owns a viewer's current chart bindings. Only grant charts and
descriptions that this viewer may share. Return `null` from `revision` while
access is unavailable. End the old scope and reset on a permission change.

## A page with no mark readers

```ts
const scene = createVizDashboardAssistant(dashboard, {
  charts: [],
  describeOnly: ['cloud'],
  revision: readAuthorizedRevision,
  focus: readAuthorizedSelection,
});
const turn = scene.prepare();
```

A scatter-only page can share committed descriptions and a selection. It has
an empty tool list and no instructions to point. `prepareWithMeasurements`
also returns `measurements.ok === false`. A chart's bounds and selected row
count cannot verify a measured value. Use `frames` and `facets` for those
separate grant types. The lower-level `createVizScreenTools` always requires
at least one registered mark reader.

## Observe a late mount

```ts
const assistant = createVizDashboardAssistant(dashboard, {
  charts: [{ viewId: 'teams', field: 'region', title: 'Teams', unit: 'people' }],
  describeOnly: ['cloud'],
  revision: readAuthorizedRevision,
});
const refresh = () => setChartStatus(assistant.usable({ detailed: true }));
const unsubscribe = assistant.subscribe(refresh);
refresh();
// Pass this stable binding to the chart's screen prop.
const screen = assistant.bar('teams');
```

Read once after subscribing. A microtask groups synchronous changes and
reports the committed state. Attach, detach or a replacement wakes the
subscriber even if the final state matches the previous one. An equivalent
repaint alone does not. Call `unsubscribe()` at cleanup. Call
`assistant.dispose()` when leaving the conversation.

- `unhanded` means the host has not yet requested a binding. Default
  `usable()` reports it as `unmounted` for compatibility.
- `unmounted` in detailed mode means a binding was handed out but has no
  attached reader. The call may have happened during server rendering.
- `hidden`, `empty`, `duplicate` and `unavailable` cannot confirm any
  display. `drawn` only means that a mark can be located. Verify the actual
  point receipt before claiming it was shown.
- `suspended` excludes the reader from measurements, paging and pointing.
  The committed description remains separately authorized. With all readers
  suspended, the next turn has no mark tools.
- An empty status list can mean no registered readers or unavailable access.
  Recheck on permission and dashboard changes. The listener observes binding
  events, not arbitrary external state or CSS changes.

A custom renderer calls `screen.changed?.()` after committing a new layout.
Use `assistant.rebind('teams')` when replacing the renderer. An obsolete
cleanup cannot remove its successor.

## Change the stage

Call `assistant.suspend('teams')` before leaving a shared chart out and
`assistant.resume('teams')` when it returns. Existing chart ordinals stay
stable. Repeating the same state is harmless. To replace the other permitted
descriptions use `assistant.reconfigure({ describeOnly: ['map'] })`. This
copies the supplied names and preserves the mounted chart bindings. An
invalid list drops the previous extra grant. Keep measured IDs out of the
list. Construct a fresh assistant if the set of measured definitions changes.

A change to suspension, a rebind or a reconfiguration retires old turns,
previous IDs and active cues. Verify `turn.current()` before delivering
results. `prepare()` supplies committed descriptions synchronously. Send
tools and guidance from that turn. For preloaded values await
`prepareWithMeasurements()` and check its result. Do not replace a pending
read with unverified measurements, poll for a fixed delay or assume that a
render has committed because a send callback fired.
