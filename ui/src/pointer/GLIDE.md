# Guide a viewer to a bar

Set `glide: true` on the [screen tools](README.md#let-a-teammate-read-a-bar-chart-and-point-at-it)
to move an arrow to the requested bar before highlighting it. The same
`chart_context` and `point_at_mark` calls work with either setting.
The default is an immediate ring. People who prefer reduced motion also
get the immediate ring.

Create one port per viewer, outside the chart render. Import the UI
stylesheet once. Give the mounted chart the port's stable binding.

```tsx
import 'vizfootprint-ui/styles.css';
import { VizBar } from 'vizfootprint-ui';
import { createVizScreenTools } from 'vizfootprint-ui/pointer';

function createViewer(revision: () => string | null) {
  let turn = new AbortController();
  const screen = createVizScreenTools({
    charts: [{ viewId: 'requests', field: 'region', title: 'Requests by region', unit: 'requests' }],
    revision,
    glide: true,
    signal: () => turn.signal,
  });

  function Requests({ data }: { data: { category: string; count: number }[] }) {
    return <VizBar viewId="requests" field="region" data={data} screen={screen.bar('requests')} />;
  }

  return {
    Requests,
    screen,
    beginTurn() {
      turn.abort();
      turn = new AbortController();
    },
  };
}
```

Call `beginTurn()` when a new question supersedes the old one. It clears
any unfinished flight or lingering ring. Read a fresh picture for that
question. Pass only a snapshot and a mark ID from the same reply to
`point_at_mark`. Await the result. Only `ok: true` and `display: 'shown'`
confirm that the viewer was shown the bar. For an opt-in pair,
[read both display results](FOLLOW_UPS.md#show-a-comparison-in-one-call)
before describing the comparison.

Keep `revision()` synchronous. Change its value whenever the authorized
data, scope or history changes. Return `null` while access is unavailable.
Dispose the port with `screen.dispose()` when the viewer leaves.

An unchanged React render can continue a flight on the same SVG. A new
read replaces the picture. A second point on a picture in flight returns
`busy`. Resizing, aborting or a scroll that moves the chart cancels the
cue. A chat that scrolls beside the chart does not. The pointer
checks the bar again on arrival, so a moved or covered target can fail
even after the arrow starts moving. Pointing never scrolls, presses a
mark, changes a selection, or writes a history step.
