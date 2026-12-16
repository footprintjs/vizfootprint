# One active assistant for several visible sheets

Create one coordinator per workspace and bind each sheet during resource setup.
Supply a different dashboard context, reader and session per sheet. The
coordinator uses the dashboard assistant from `vizfootprint-ui/pointer`.

```ts
import { createDashboardContext } from 'vizfootprint-ui/context';
import { createWorkspaceAssistant } from 'vizfootprint-studio/workspace';

const workspace = createWorkspaceAssistant();
workspace.activate('regions');
const context = createDashboardContext({ includeHover: false }); // a hover must not end a turn
const regions = workspace.bind('regions', context, {
  charts: [{ viewId: 'reports', title: 'Cases by region', field: 'region', unit: 'cases' }],
  revision: () => currentPictureId(), // null during reload
  scope: () => currentGrantId(),      // null denies access
});
```

Wrap the sheet in `DashboardContextProvider` with that context and the
current dataset version. Pass `regions.bar('reports')` to the matching
`VizBar` screen prop. Call `workspace.activate(id)` before changing the
active pane, including a keyboard switch. Use `null` when leaving the
dashboards. Neither rendering the second pane nor restoring a previously
active tab authorizes an old tool call.

```ts
const turn = await regions.prepareWithMeasurements(historyRetained);
if (turn.current()) {
  const answer = await askModel(turn.packet, turn.measurements, turn.tools, turn.signal);
  if (turn.commit(() => show(answer))) turn.acknowledge();
}
```

The host supplies these callbacks and authorizes its backend. Use
`turn.system` for instructions, dispatch screen calls on that same
`turn.call`, and tell the user which measurements were unavailable.
Keep the viewer, conversation, dataset and grant epoch in the scope.
Change the revision when the picture changes. Only set `historyRetained`
when the next request includes the full acknowledged chain. A switch
starts with a new full packet. A follow-up may contain a measurement
change even when the descriptions are identical.

For a separate tool proposal, capture `workspace.lease(id)` while
preparing it. A null lease denies the proposal. Pass its signal to
waiting work. Check `lease.current()` immediately before dispatch, even
after approval. `commit` guards entry into a synchronous effect only.
Use the original signal and recheck grants and the resulting state
before reporting a mutation that changes the revision.

Changing the charts shared by a sheet retires pending proposals and
their signals. This includes `regions.reconfigure({ describeOnly: [] })`
to remove extra descriptions, a rejected replacement grant, switching a
chart between suspended and active, or rebinding a renderer. Repeating
`suspend` on an already suspended chart leaves the current turn intact.

For changes outside these controls, such as replacing the viewer or the
backend grant, call `workspace.reset(id)` even when the old name may
return. This aborts waiters, clears cues and retires pending proposals.
Dispose the bound assistant on sheet closure. Call `workspace.dispose()`
on workspace teardown.
