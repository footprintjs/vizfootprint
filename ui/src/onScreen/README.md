# onScreen — can it be seen there?

One job: say whether an element can be seen at a point on the page. A chart
says where a thing is ([the locate port](../charts/locate/README.md)); whether
a reader can see it there is the page's question, so it lives here, apart from
the charts. No chart imports this folder, and it imports nothing from the
library (`../layers.test.ts`, rule 4).

```ts
import { seenAt } from 'vizfootprint/ui';

const place = port.locate({ kind: 'mark', mark: { by: 'row', id: 'r7' } });
if (place.found && place.kind === 'box') {
  const middle = { x: place.box.left + place.box.width / 2, y: place.box.top + place.box.height / 2 };
  seenAt(chartElement, middle);
  // → { seen: 'yes' } | { seen: 'no', reason: 'covered', by: <the element on top> } | …
}
```

| answer | when |
|---|---|
| `{ seen: 'yes' }` | the point is inside the window and the topmost element there (`document.elementFromPoint`, then down through each open shadow root) is the element or inside it |
| `{ seen: 'no', reason: 'outside-window' }` | the point is outside the window (or the document has none) |
| `{ seen: 'no', reason: 'covered', by }` | another element is on top there; `by` names it |
| `{ seen: 'no', reason: 'not-in-page' }` | the element is not in the page |
| `{ seen: 'unknown', reason: 'no-hit-test' }` | the page cannot hit-test (no layout), so it is not said to be seen |
| `{ seen: 'unknown', reason: 'closed-shadow-root' }` | the hit stops at a host whose closed shadow root holds the element: the page cannot see inside, so it is neither seen nor covered |

The point is in viewport CSS pixels, as a located place is. An element with
`pointer-events: none` is skipped by the browser's hit test, and so by this.

Shadow DOM: the document's hit test answers the shadow host for a point inside
its shadow tree. So the test goes on down through every open shadow root
(`ShadowRoot.elementFromPoint`) to the deepest element at the point, and an
element inside a shadow tree counts as inside its host.

## Does this scroll move it?

A listener on the window hears every scroll on the page, and most of them
leave a chart where it is: a chat or a list of steps beside it scrolls in its
own box. `scrollMoves(event, element)` answers whether what scrolled holds the
element, across shadow trees too. The pointer's highlight and the outlines of
[record links](../compose/links/README.md) ask it, so they are lifted only when
the thing they are drawn over has moved. It is the library's own and is not
exported.
