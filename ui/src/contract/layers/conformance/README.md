# `ui/src/contract/layers/conformance` — the layer port's conformance check

`checkLayerAdapter(adapter, cases)` checks any layer adapter against the laws of the layer port ([../README.md](../README.md)), in the adapter's own test suite. It is the layer port's sibling of `runConformance`, which checks a whole-chart renderer, and it reports the same way: one step per check, each `ok` with a sentence (`detail`), never a throw.

## Why

The frame enforces some laws at draw time (a throw stays in its layer, a layer without words is refused), but most of what makes an adapter a good citizen cannot be seen from one draw: an emit while drawing, a warning on the console instead of the frame's list, a listener left on the document, facts that claim a brush only when rows are present. A consumer writing an adapter needs one call that draws it the way the library draws it and says, law by law, what held. The convention is Testing Library's: drive the real component in a real DOM through the doors a reader uses, and assert on what is observable, not on internals.

## How it draws

Each case is drawn through `layeredRenderer`, with the adapter alone in its `adapters` list, into a real `<g>`. No second drawing path exists. The checker hands the frame a thin wrapper around the adapter. The wrapper passes every answer through untouched and watches `mount`, `update`, `unmount` and `context.report` (`spy.ts`). Because the wrapper has a `mount` of its own, a first-party adapter is drawn through the frame's portal, the same path a consumer's adapter that wraps one takes. Per case, in order:

1. the first draw, then the case's host hover and its clearing (law 5);
2. a pointer over every element of the layer, in and out;
3. the update to the next rows (default: the rows without their last one), and a fresh frame of those rows beside it;
4. a click on every element;
5. the frame's unmount.

The adapter's `check`, `facts` and `describe` are also asked directly (`preflight.ts`): `facts` with the rows, again, and with no rows, and `describe` with the rows, again, and with the next rows. Each such call goes through the frame's own `attempt`, so a throw becomes the frame's sentence.

## The steps

| step | law | checked mechanically | checked only in part | not checked |
|---|---|---|---|---|
| `draws` | (a throw is contained) | every case draws; a throw from `check`, `facts`, `describe`, `seriesKey`, `mount` or `update` is reported in the frame's sentence; a refusal from `check` is quoted | — | — |
| `callbacks` | 1 | no `emit`, `navigate` or `reencodeRequest` while the frame draws the layer or a pointer hovers it; on a click, only emissions of a kind its facts declare, carrying only `rawValue` and `encoding` | "acts only through its callbacks" is checked by watching the callbacks, not proven: an adapter that reaches a session some other way is not seen | the record itself: the checker runs no session |
| `warnings` | 2 | every report is a list of sentences; nothing is written to `console.warn` or `console.error` during a hook; a reported sentence is not also drawn as text in its box; a case marked `cannotDraw` puts a sentence in the frame's warning list | a value it cannot draw is said only where the case says the rows hold one (`cannotDraw`) | whether every drawn label is a warning in disguise |
| `words` | 3 | `describe` gives words (otherwise the frame refuses the layer, and this step owns that refusal); the same words for the same layer; every word the case lists (`words`); the mount's accessible name is the description, after the update too | "the words say what is drawn" is checked only through the words a case asks for | — |
| `facts` | 4 | every field present and of its type (`facts.ts`); `channels` names channels the layer binds, by the frame's own rule (`../framed.ts` · `unboundChannel`), and this step owns that refusal; the same facts for the same layer; the same capabilities (brush, point, highlight, emission kinds) with no rows, as the frame asks at mount; `extent` is a list of marks whose values an axis can read | `extent` "honest about what it drew" is checked only as readable values: the checker cannot read pixel positions in a document with no layout | — |
| `hover` | 5 | under the case's host hover, the counts of elements wearing the shared hover owner's `data-hovered="all"` and `data-hovered="some"` are the ones the case names; once the hover clears, none | partial hover is checked where the case names the counts; a case with no `hover` is honestly skipped | an adapter that outlines a hover its own way is caught only as "the counts are wrong" |
| `lifecycle` | — | during a hook, no write outside its `<g>` (a `MutationObserver` on the document); an update to the next rows draws the same markup as a fresh mount of them; after unmount its `<g>` is empty and no listener it added is left on the window, the document or a node still in the document | listeners and writes are watched only during its own hook calls; work it schedules for later (a timer, a frame) is not seen | — |

A case that does not draw is not judged by the steps that look at the screen, and the step says so. A refusal the frame makes for a fact or for the words is that step's failure, not `draws`'s, so a broken adapter fails exactly the law it breaks (`broken.test.tsx` proves one per law).

## Example

```ts
import { checkLayerAdapter } from 'vizfootprint-ui';

const report = await checkLayerAdapter(myLayer, [
  { name: 'three dots', spec: { kind: 'dot' }, rows, encodings: { x: 'x', y: 'y' }, frame, hover: { keys: ['a'], all: 1, some: 0 } },
  { name: 'a row with no y', spec: { kind: 'dot' }, rows: withHole, encodings: { x: 'x', y: 'y' }, cannotDraw: true },
]);
expect(report.steps.filter((step) => !step.ok)).toEqual([]); // each failure is a sentence naming its case
```

It needs a DOM: a browser, or jsdom in a test runner. The library's own five kinds and the notes layer pass it (`firstParty.test.tsx`), and the point, line, bar and histogram pass it again on rows from the real path (`buildDashboard` → store → the session's row door → `frameFor`), typed and untyped. The worked example from outside the library is the sequence logo in [examples/figure-adapters](../../../../../examples/figure-adapters/sequenceLogo/README.md).

## Files

| file | owns |
|---|---|
| `checkLayerAdapter.ts` | the call: asks, draws and judges each case, and never throws for the adapter |
| `spy.ts` | the wrapper the frame draws with, and what it watches during a hook |
| `observe.ts` | one case drawn through the frame, step by step |
| `preflight.ts` | the hooks asked directly |
| `facts.ts` | law 4 as far as a value can say it |
| `judge.ts` | the steps, their sentences, and their order |
| `types.ts` | the case, the step and the report |
