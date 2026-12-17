# Dashboard sheets

Use `Workspace` when the application already owns a dashboard per sheet. Use
`DashboardWorkspace` from the same entry to let Studio manage opening,
visibility and disposal. Keep one stable ID per dashboard. Remove a sheet
from `sheets` to unmount it. Renaming or reordering leaves its state intact.

```tsx
import { useState, type ReactNode } from 'react';
import { Workspace } from 'vizfootprint/studio/workspace';

export function Comparison({ render }: {
  render: (id: string, active: boolean, visible: boolean) => ReactNode;
}) {
  const [activeId, onActivate] = useState('latency');
  return <Workspace style={{ height: '100dvh' }}
    sheets={[{ id: 'latency', label: 'Latency' }, { id: 'jobs', label: 'Jobs' }]}
    activeId={activeId} onActivate={onActivate} renderSheet={render}
    initialSplitId="jobs" />;
}
```

Return a keyed dashboard component with its own session from the render
callback. Pause background reads when `visible` is false. Only the active
pane may receive assistant actions. Change the workspace React key when
the viewer or access scope changes to retire all mounted state.

The split appears with 760 px of available space after the optional
`sidebar`. Drag the separator or focus it and use Left, Right, Home or End.
The first press on the other pane activates it. A second press operates
the control. Use Left, Right, Home or End on tabs to change the active
sheet. Choosing a third tab replaces the active side. Set `split` and
`onSplitChange` together to save the two sheet IDs and percentage.
