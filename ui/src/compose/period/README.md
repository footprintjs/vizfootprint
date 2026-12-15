# Choose the observation period

Use `DataTime` from `vizfootprint-ui/compose` to choose a year, quarter or
other ordered period. A change is a normal point selection. The
[history rail](../../time/README.md) can later revisit that selection.

Declare a `period` view with point links that filter the map and bars.
Leave the trend unlinked with `linkDefault: 'none'` so it retains every
year. Start the session with an accepted year selection. Read its current
value whenever the session changes, including after undo or replay.

```tsx
import { useViewInteractions, type DescribeOutcome, type SessionView } from 'vizfootprint-ui';
import { DataTime } from 'vizfootprint-ui/compose';

export function Year({ view, revision, report }: {
  view: SessionView;
  revision: string;
  report: (result: DescribeOutcome) => void;
}) {
  const period = useViewInteractions(view, 'period');
  const year = period.own?.value;
  if (typeof year !== 'number') return <span>Year unavailable</span>;
  return <DataTime label="Year" periods={[2017, 2020, 2024]}
    value={year} revision={revision}
    onCommit={next => { void period.select('year', next).then(report); }} />;
}
```

The slider previews each stop during a drag. Release asks for one change.
Arrows, Home, End and Page Up or Down preview by keyboard. Enter applies
the preview. Escape, blur and an interrupted drag cancel it. A direct
slider change from assistive technology can apply a period in one action.
Returning to the current stop produces no request.

- `periods` supplies distinct finite numbers or nonblank strings in display
  order. `format` can name each stop. Names must be distinct. An unavailable
  value shows a message. A single stop or `disabled` locks the control.
- Use `onPreview` for a temporary cue only. It receives the period, then
  `null` when the preview ends. Keep model evidence, filters and history
  tied to the accepted session state. Check the result before reporting a change.
- Change `revision` when data, permissions or the session scope change.
  A new revision, value or set of stops cancels outstanding gestures.
  If requests are asynchronous, disable the input while awaiting a result.
