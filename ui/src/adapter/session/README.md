# Session interface

[Source adapters](sources.ts) accept either an in-process session or a polling host. Both expose the same [view methods](contract.ts) through [createSessionView](../sessionView.ts).

Preserve the distinction between a refused action, an accepted action and a request that had nothing to change. [Outcomes](outcomes.ts) also describes partial application of a saved selection. Native tests in `native.test.ts` cover calls against a session object.

## Share the session with an agent

Pass the same live session to the view and to the tools. A subscription such as `useSessionView(view)` sees the refreshed state when the agent changes a selection or moves through history.

```js
import { vizAsTools } from 'vizfootprint'
import { createSessionView, sessionSource } from 'vizfootprint/ui/session'

const view = createSessionView(sessionSource(session))
const tools = vizAsTools(session, { as: 'agent' })
const stop = view.subscribe(() => render(view.getState()))

// On teardown
stop()
view.dispose()
```

[Native updates](updates.ts) share one read for a gesture and its session notification. If a newer action arrives during a read, the view discards the obsolete snapshot and reads the latest position. A failed background read leaves the previous snapshot available. The next change retries, or the host can await `view.refresh()` to request a read explicitly. An action result alone cannot confirm that a chart has painted.

`view.getState()` returns the last published snapshot synchronously. It starts empty. Awaiting a direct `session.dispatch()` or tool call tells you the session has answered. Its view can still be reading the new state. Subscribe before the write and read the new snapshot in the listener. For example, before seeking to a newly added step, check that its ID appears in the published history. A host that needs an explicit read after a write can instead await `view.refresh()`.

Set `refreshOnAction: false` to control refresh manually. Older in-process adapters without `onSessionChange` still refresh after their own view actions. Refresh separately after another writer acts on such an adapter. HTTP polling keeps its configured interval. See [the integration tests](updates.test.ts).

While replay reconstructs an earlier step, an automatic view keeps its last snapshot until the session publishes the restored position. If your host needs to read the result explicitly, await replay before calling `view.refresh()`.
