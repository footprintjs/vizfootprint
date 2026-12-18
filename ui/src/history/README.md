# History Binding

Give a chart its own Back button or build a timeline across several renderers.
The [time bar](../time/README.md) uses these same rules. One session owns the
cursor, branches and bookmarks. Switching chart libraries can keep that session.

[Try the four-renderer demo](https://footprintjs.github.io/vizfootprint-demos/recipes/binding/?history).
Pick East and West, apply the agent filter, go back and pick West and South.
The earlier path remains available. Opening **Explore earlier steps** reads only the
current ancestry.

## Load on demand

Pass the dashboard's existing session view. This entry has no React, chart or
DOM runtime imports. The example supplies its own DOM controls.

```ts
import type { SessionView } from 'vizfootprint/ui/history'

export async function connectTimeline(
  view: SessionView, position: HTMLElement, back: HTMLButtonElement, status: HTMLElement,
) {
  const { timeTravelOf, historyActions } = await import('vizfootprint/ui/history')
  const { onStepBack } = historyActions(view)

  function paint() {
    const { explore } = timeTravelOf(view.getState())
    back.disabled = explore.back === null
    position.textContent = explore.at === null
      ? 'No visible step selected'
      : 'Step ' + explore.at + ' of ' + explore.bars.length
  }

  const unsubscribe = view.subscribe(paint)
  back.onclick = async () => {
    const result = await onStepBack()
    status.textContent = result.ok ? '' : result.sentence
  }
  paint()
  return () => { unsubscribe(); back.onclick = null }
}
```

Draw the confirmed cursor from the view. A refused step can be retried.
Use the commit ID for a direct seek. Positions change across branches.

| When you need to | Use |
| --- | --- |
| Draw one rail or a bookmark tour | `timeTravelOf(state)` returns `explore` and `present`. For raw inputs use `timeTravelModel(input)`. |
| Navigate | `historyActions(view)` provides `onSeek(id)`, `onStepBack()`, `onStepForward()` and `onReturnToNow()`. |
| Save a place | `onNameBookmark(label)` uses the view's bookmark method. Legacy views may return no outcome. |
| Omit steps from the rail | Recompute `timeTravelOf(state, { skip }).explore` on every update. Pass that result as the second argument to `historyActions` so the buttons seek visible neighbors. For a direct seek use `bar.target ?? bar.id`: `target` is there when the rail leaves off a note, caption or bookmark written at the step, and going there lands after it. |

Filtering the rail is a display choice. Enforce access in the host before
giving the view any records. Hovering or pointing alone adds no step.
[Context Binding](../binding/README.md) describes each settled redraw, including
redraws after a seek. Send a selection through the session to record it.

## Large histories

The full rail uses the commits in the view. For a drawer of recent ancestors,
use [openHistoryPages](https://github.com/footprintjs/vizfootprint/blob/v11.0.0-beta.0/src/session/historyPages/README.md)
from `vizfootprint/session`. It can use the session's index or your own async
lookup. Loading this small UI entry does not change how the application stores
history or how the full view is refreshed.
