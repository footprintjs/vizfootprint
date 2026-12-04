# Recording a renderer's arrangement

A bound table sends one `onArrange({ property, value })` request per header gesture. The host chooses the view's layout scope. Use the same scope for the write and for the next frame, including after reopening a session.

```ts
const scope = `table:${viewId}`;
const binding = bindRenderer(tableRenderer({ columns }), element, {
  viewId,
  callbacks: {
    ...callbacks,
    async onArrange({ property, value }) {
      const result = await store.setLayoutNote({
        scope, prop: property, value, words: `${viewId}: ${property} = ${value}`,
      });
      if (!result.ok) showMessage(result.sentence);
      await store.refresh();
      draw();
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
