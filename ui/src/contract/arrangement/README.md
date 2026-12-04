# Recording a renderer's arrangement

A bound table sends one `onArrange({ property, value })` request per header gesture. Click and then press Enter before a redraw and the writer receives ascending followed by descending. Rows, arrows and accessible direction follow the order in the host's frame. A saved table without a writer shows the column names and directions with no header action.

Use one layout scope per view. Apply its requests in order and publish the settled frame when those writes finish. This also gives the header an authoritative starting order after a refusal. A value alone cannot identify which write produced it when a gesture cycle visits the same order twice.

```ts
const scope = `table:${viewId}`;
let writes = Promise.resolve();
let generation = 0;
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
      }).catch(showError);
      void writes.then(async () => {
        if (requested !== generation) return;
        await store.refresh();
        if (requested === generation) draw();
      }).catch(showError);
    },
  },
});

function draw() {
  if (binding.ok) binding.view.update({
    ...frame, arrangement: store.getState().layouts?.[scope] ?? {},
  });
}
```

`guard.ts` checks that the bound renderer advertised `canArrange` before forwarding a request. `tableSort.ts` uses the sheet sort codec to encode a single field and direction and to decode the saved order. Clearing writes an empty string. The chart continues to sort locally when the host supplies neither a writer nor a recorded sort.
