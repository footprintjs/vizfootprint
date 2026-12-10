# Recording a renderer's arrangement

A bound table sends one `onArrange({ property, value })` request per header gesture. Click and then press Enter before a redraw and the writer receives ascending followed by descending. Rows, arrows and accessible direction follow the order in the host's frame. A saved table without a writer shows the column names and directions with no header action.

Use one layout scope per view. Keep a count of the sort requests this mounted table has received a decision for, including refusals. Apply the requests in order. Supply that count as `settledSortRequests` with the matching arrangement on every frame, starting at zero on mount. For example, ascending followed by descending can still display ascending after the second request is refused. A count of two makes the next gesture request descending. A count of one leaves the second request pending, so the next gesture requests source order. A host that omits the count can draw saved orders but cannot distinguish these two frames by their values alone.

```ts
const scope = `table:${viewId}`;
let writes = Promise.resolve();
let generation = 0;
let settledSortRequests = 0;
const binding = bindRenderer(tableRenderer({ columns }), element, {
  viewId,
  callbacks: {
    ...callbacks,
    onArrange({ property, value }) {
      const requested = ++generation;
      writes = writes.then(async () => {
        const result = await store.setLayoutNote({
          scope, prop: property, value, words: `${viewId}: ${property} = ${value}`,
        });
        if (!result.ok) showMessage(result.sentence);
      });
      void writes.then(async () => {
        if (requested !== generation) return;
        await store.refresh();
        if (requested === generation) {
          settledSortRequests = requested;
          draw();
        }
      }).catch(showError);
    },
  },
});

function draw() {
  if (binding.ok) binding.view.update({
    ...frame, settledSortRequests, arrangement: store.getState().layouts?.[scope] ?? {},
  });
}
```

If a write throws before the host knows its outcome, the example leaves the queue stopped. Reconcile that write before advancing the count.

A host that records the view's sort as the session's typed act supplies it on `RenderState.sort` (the adapter's `ViewView.sort`, `null` for none) with `sortNote`. The table draws it whole, over any `arrangement`, and says the note. Header gestures still arrive on `onArrange` (`sort`, the sheet codec's value); such a host records them with `SessionView.setSort`.

`guard.ts` checks that the bound renderer advertised `canArrange` before forwarding a request. `tableSort.ts` uses the sheet sort codec to encode a single field and direction and to decode the saved order. Clearing writes an empty string. The chart continues to sort locally when the host supplies neither a writer nor a recorded sort.

A saved order with several keys, an explicit blank placement, or an unreadable encoding leaves rows in the order supplied by the host. The table explains that result visibly and in its accessible description. For example, a two-key sheet sort shown in a plain table keeps its original recorded value until the host accepts a replacement.
