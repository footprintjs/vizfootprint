# Read a chart with Context Binding

A reader can open a table, follow changes with a screen reader, or use the
same committed values in another view. The chart reports its completed draw
once. The optional reader uses [Context Binding](../binding/README.md) and
the mounted marks. It makes no data query or model request.

## A bar chart with a table

Load this component on demand. Include `vizfootprint-ui/styles.css` once in
the host for focus styles and visually hidden announcements.

```tsx
import { useState } from 'react';
import { createDashboardContext, DashboardContextProvider, VizBar } from 'vizfootprint-ui';
import { ChartAccess, createChartAccess } from 'vizfootprint-ui/accessibility';

export function Orders() {
  const [context] = useState(createDashboardContext);
  const [access] = useState(() => createChartAccess(context, {
    viewId: 'orders', unit: 'orders',
  }));
  const [count, update] = useState(8);

  return <DashboardContextProvider context={context}>
    <VizBar viewId="orders" field="desk" ariaLabel="Orders by desk"
      markScreen={access.screen}
      data={[{ category: 'North', count }, { category: 'West', count: 3 }]} />
    <ChartAccess access={access} announce />
    <button onClick={() => update(n => n + 1)}>Add an order to North</button>
  </DashboardContextProvider>;
}
```

Open **View data table** with Enter. Activate **Add an order to North** twice
in quick succession. The table shows 10, focus stays on the button and
one polite update reports the final count after 500 ms of quiet. Omit
`announce` to keep updates silent. Use one announcer for a given action.
If the chart starts a redraw while the table control has focus, the control
stays in place. Its name changes to **Data table unavailable** and the old
cells disappear. The open table returns with the next measured draw.

## One chart, several readers

Use the dashboard's existing context. Create a reader once per view or
layer, unit and access scope. For a view already approved for the
[assistant](../pointer/README.md), pass its existing mark port as
`screen: assistant.marks('orders')` in the options to `createChartAccess`.
Give the chart `access.screen` once. Leave the optional port out for a
local-only table. The table never advances the assistant's turn or history.

| Renderer | Where the same measurement port goes |
| --- | --- |
| Native bar | `markScreen={access.screen}` |
| [Icon array or headline](../infographic/README.md) | `screen={access.screen}` |
| External Context Binding | `bindChartContext(context, { viewId: 'orders', marks: () => access.screen })` |

For [Highcharts, D3, visx or ECharts](../binding/README.md#pick-one-adapter),
pass the renderer’s adapter to the same binding alongside `marks`. Follow the
adapter’s own draw and teardown instructions. For a manual renderer, call
`commit(description, readFrame)` after the chart draws. Call `invalidate()`
before an asynchronous redraw and `dispose()` on removal. For another host UI, subscribe with
`access.subscribe(listener)`, read the current snapshot with `access.read()`
and call the returned unsubscribe function on teardown.

A fixed axis can keep the same description while a value changes. The table
rereads the mounted marks on a committed change. An assistant that retains a
previous turn should also use the [measurement update](../screen/README.md#follow-a-measurement)
for the same scope. Sharing the binding does not authorize a second data
source or require the screen reader to maintain a chat transcript.

## Limits

- Pass the displayed unit. A conflicting unit on the measured channel withholds
  the reading for both consumers. Counts without a unit use the host’s unit.
  A summary can survive a missing measurement. Never infer a zero.
- Descriptive metadata stays subject to the dashboard policy. A table
  additionally requires a mounted measurement port and at most 512
  unambiguous, visible marks. It contains labels, values and outline states.
  When every mark is omitted, the summary keeps the reported count and
  the reader withholds the table until there are values to read.
  Private keys, DOM references and bin edges stay out of the table.
  A shortened list of axis labels can make the description partial while
  all measured marks remain available. A native table reports only rows
  visible inside its scroll area. Notify `access.screen.changed?.()` after
  host-only visibility or layout changes that skip a chart render.
- `includeValues: false` withholds measurements and disables forwarding
  through this reader. The host still controls what it renders for people.
  Replace the reader and its context when the authorization scope changes.
- The browser checks exercise keyboard behavior and the accessibility tree.
  Test speech and navigation with the screen readers your audience uses.
