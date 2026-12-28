# More ways to start

## Plot source rows

You can use prepared inputs, as in the [quick start](../../README.md#quick-start), or pass [raw rows](../../ui/src/charts/observations/README.md). For example, `<VizBar data={orders} x="drink" y="price" aggregate="sum" />` totals prices by drink. For dates, try `<VizLine data={orders} x="day" y="price" aggregate="mean" />`.

Use the same stylesheet and render `<Readings />` inside `VizTheme`. North averages six minutes. March 2 totals ten.

```tsx
import { VizBar } from 'vizfootprint/ui/bar';
import { VizLine } from 'vizfootprint/ui/line';

export function Readings() {
  const rows = [
    { id: 1, desk: 'North', day: '2026-03-01', minutes: 4 },
    { id: 2, desk: 'North', day: '2026-03-02', minutes: 8 },
    { id: 3, desk: 'South', day: '2026-03-02', minutes: 2 },
  ];
  return <>
    <VizBar data={rows} x="desk" y="minutes" aggregate="mean" />
    <VizLine data={rows} x="day" y="minutes" aggregate="sum" />
  </>;
}
```

## Load a chart on demand

For a panel that opens later, put the chart behind a dynamic import. Load the stylesheet once in your app.

```tsx
import { lazy, Suspense } from 'react';
import 'vizfootprint/ui/styles.css';

const Bar = lazy(() => import('vizfootprint/ui/bar'));

export function Results({ open }: { open: boolean }) {
  if (!open) return null;
  return (
    <div className="vzf">
      <Suspense fallback={<p>Loading chart…</p>}>
        <Bar width={560} height={240}
          data={[{ category: 'Tea', count: 4 }, { category: 'Coffee', count: 7 }]} />
      </Suspense>
    </div>
  );
}
```

npm downloads the whole archive at install time. With a bundler that splits dynamic imports, React requests this chart when `open` first becomes true. For a report button, call `await import('vizfootprint/studio/report')` in its handler. Both entries can use the same [dashboard context](../../ui/src/entries/README.md).

## Conversation Dashboard

**For large results**, call `prepareConversationResult(result)` once per immutable revision. Recheck access every time you return that snapshot. [See the resolver](../../src/conversation/README.md#preparing-and-reopening-evidence).

As each question finishes, [add its authorized results](../../src/conversation/README.md) to a temporary dashboard. A compatible refresh updates the same panel. A new time window stays alongside it for comparison. [Load the Studio grid](../../studio/src/conversation/README.md) when someone opens the dashboard.

[Try the interactive demo](https://footprintjs.github.io/vizfootprint-demos/recipes/conversation/). Save two findings, open Story and focus a phrase to highlight its chart. Supply the active conversation ID separately from saved state. [Opaque pins](../../src/conversation/README.md#preparing-and-reopening-evidence) identify the exact evidence to recheck when a reader returns.

[Install VizFootprint](install.md), then run `node node_modules/vizfootprint/examples/conversation.mjs` for the JavaScript example.

[Try two linked charts](https://footprintjs.github.io/vizfootprint/start/) · [Load a single chart](https://github.com/footprintjs/vizfootprint/blob/v12.1.0/ui/src/entries/README.md) · [See how chart context changes](../../skills/vizfootprint/references/comparison.md)
