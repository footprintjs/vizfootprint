# `ui/src/contract/layers/conformance` — the layer port's conformance check

`checkLayerAdapter(adapter, cases)` checks any layer adapter against the laws of the layer port ([../README.md](../README.md)), in the adapter's own test suite. It is the layer port's sibling of `runConformance`, which checks a whole-chart renderer, and it reports the same way: one step per check, each `ok` with a sentence (`detail`), never a throw.

It never throws for its inputs. The adapter and every case are read once, inside a guard, into plain values (`read.ts`): `null`, a Proxy, a getter that throws or a field of the wrong type is answered in a sentence (`draws` fails, naming the case as `"name"`, or `[index]` when it has no readable name), and the other cases are still judged. What the adapter hands back while drawn (a report, an emission, a console line) is read once the same way (`values.ts`), so no judge touches an outside value.

## Why

The frame enforces some laws at draw time (a throw stays in its layer, a layer without words is refused), but most of what makes an adapter a good citizen cannot be seen from one draw: an emit while drawing, a warning on the console instead of the frame's list, a listener left on the document, facts that claim a brush only when rows are present. A consumer writing an adapter needs one call that draws it the way the library draws it and says, law by law, what held. The convention is Testing Library's: drive the real component in a real DOM through the doors a reader uses, and assert on what is observable, not on internals.

## How it draws

Each case is drawn through `layeredRenderer`, with the adapter alone in its `adapters` list, into a real `<g>`. No second drawing path exists. The checker hands the frame a thin wrapper around the adapter. The wrapper passes every answer through untouched and watches `mount`, `update`, `unmount` and `context.report` (`spy.ts`). A throw from `unmount`, which the frame contains and says nowhere, is recorded for `draws`. Because the wrapper has a `mount` of its own, a first-party adapter is drawn through the frame's portal, the same path a consumer's adapter that wraps one takes. Per case, in phases:

1. **draw:** the first draw, then the case's host hover and its clearing (law 5);
2. **hover:** a reader's hover over every element of the layer, as a browser fires it: `pointerover`, `pointerenter`, `mouseover`, `mouseenter`, `pointermove`, `mousemove`, `focusin`, `focus`, then `pointerout`, `pointerleave`, `mouseout`, `mouseleave`, `focusout`, `blur`;
3. **draw:** the update to the next rows (default: the rows without their last one), and a fresh frame of those rows beside it;
4. **click:** a reader's click on every element: `pointerdown`, `mousedown`, `pointerup`, `mouseup`, `click`;
5. **unmount:** the frame's unmount.

WATCHED: during its hooks and during the hover and the click, a write outside its `<g>` (a `MutationObserver` on the document), a line to `console.warn` or `console.error`, a listener added or removed anywhere, and a timer, interval, animation frame or microtask it sets (`setTimeout`, `setInterval`, `requestAnimationFrame`, `queueMicrotask`, and the clears) are recorded. These are never armed on the page: each phase ends by letting promises settle and then running everything it set in that phase, whatever its delay, and again for what those set (up to 20 rounds), all watched. So an act deferred this way is caught and said as what it was ("from a timer it set on a pointer hover"), and a click's debounced emit is still a click's. An interval runs once and must be cleared by unmount; work still setting more after unmount is said. A handler that is not a function (a string of code) is never run, and `draws` says so.

An act is tied to a phase only when a watched call made it. An act from work the check did not see begin (a promise's continuation, or a timer set before the check or outside its watch) is never guessed into a phase: it fails `callbacks` as "deferred work the check could not tie to a phase". An adapter that acts after an `await` in a click handler is reported this way; act in the handler, or from a timer it sets there.

THE CALLER'S TIMERS: the check never waits on the page's timers. It settles on a `MessageChannel` turn, so it finishes under `vi.useFakeTimers()` (or any fake clock) without advancing it, judges as it would with real timers, and leaves no fake timer behind.

The adapter's `check`, `facts` and `describe` are also asked directly (`preflight.ts`): `facts` with the rows, again, with no rows (as at mount) and with the next rows (as at the update), and `describe` with the rows, again, and with the next rows. Each such call goes through the frame's own `attempt`, so a throw becomes the frame's sentence.

## The steps

| step | law | checked mechanically | checked only in part | not checked |
|---|---|---|---|---|
| `draws` | (a throw is contained) | every case draws; a throw from `check`, `facts`, `describe`, `seriesKey`, `mount` or `update` is reported in the frame's sentence; a throw from `unmount` or from a timer, frame or microtask it set (which the frame never says) is reported too, and so is a timer handler that is not a function; a refusal from `check` is quoted; an unreadable adapter, list or case is said | — | — |
| `callbacks` | 1 | no `emit`, `navigate` or `reencodeRequest` while the frame draws the layer, during a reader's hover or as it unmounts, nor from a timer, frame or microtask it set then, nor from work it cannot tie to a phase (a promise, a timer set outside its watch), reported as such; on a click (down, up, click, and the timers it set), only emissions of a kind its facts declare, carrying only `rawValue` and `encoding` | "acts only through its callbacks" is checked by watching the callbacks, not proven: an adapter that reaches a session some other way is not seen; an act that comes after the check has finished (a slow network reply, or a timer set before the check that fires later) is not seen, which is why the pass sentence says "until the check finished" | the record itself: the checker runs no session |
| `warnings` | 2 | every report is a list of sentences; nothing is written to `console.warn` or `console.error` during a hook; a reported sentence is not also drawn as text in its box; a case marked `cannotDraw` puts a sentence in the frame's warning list | a value it cannot draw is said only where the case says the rows hold one (`cannotDraw`) | whether every drawn label is a warning in disguise |
| `words` | 3 | `describe` gives words for the first draw and for the update (otherwise the frame refuses the layer, at that draw, and this step owns that refusal); the same words for the same layer; every word the case lists (`words`); the mount's accessible name is the description, after the update too | "the words say what is drawn" is checked only through the words a case asks for | — |
| `facts` | 4 | every field present and of its type (`facts.ts`), for the rows and for the next rows; `channels` names channels the layer binds, by the frame's own rule (`../framed.ts` · `unboundChannel`), and this step owns that refusal, at the first draw or the update; the same facts for the same layer; the same capabilities (brush, point, highlight, emission kinds) with no rows, as the frame asks at mount; `extent` is a list of marks whose values an axis can read | `extent` "honest about what it drew" is checked only as readable values: the checker cannot read pixel positions in a document with no layout | — |
| `hover` | 5 | under the case's host hover, the counts of elements wearing the shared hover owner's `data-hovered="all"` and `data-hovered="some"` are the ones the case names; once the hover clears, none | partial hover is checked where the case names the counts; a case with no `hover`, or one a draw under the hover failed (`draws` says it), is honestly skipped | an adapter that outlines a hover its own way is caught only as "the counts are wrong" |
| `lifecycle` | — | while watched (its hooks, the hover, the click, and the timers, frames and microtasks it set in them), no write outside its `<g>`; an update to the next rows draws the same markup as a fresh mount of them, its ids compared as names (see "Ids are compared as names" below); after unmount its `<g>` is empty, no listener it added is left on the window, the document or a node still in the document, no interval it set is running, and no timer or frame it set is still setting more | what it does outside a watched window (from a promise's continuation, `MessageChannel`, `setImmediate`, a network reply) is not seen | — |

### Ids are compared as names

Two mounts in one document may not share an id, so a layer may take its ids per instance, as React's `useId` does, and an update and a fresh mount then differ in those names alone. Markup that is the same character for character is the same drawing, and nothing more is asked of it: a layer whose ids are the same on every draw passes as it always did, wherever it writes them. Only markup that differs is compared through `readIdNames` (`../../../primitives/idNames.ts`), which fails closed:

- **Renamed, and nothing else:** each id where it is declared (`id="…"`), written as the order it is first declared in (`id-1`, `id-2`, …), and each reference to it in a form the check knows:
  - an id-reference attribute, token by token: `aria-activedescendant`, `aria-controls`, `aria-describedby`, `aria-details`, `aria-errormessage`, `aria-flowto`, `aria-labelledby`, `aria-owns`, `for`, `headers`, `list` and `form`;
  - an `href` or `xlink:href` whose whole value is `#` and the id;
  - `url(#id)`, `url("#id")` or `url('#id')` inside any attribute.
- **Compared as written:** everything else. That includes a reference to a name nothing declares, a value such as `fill="#abc"`, and all text.
- **Refused:** a declared id still written as a whole word anywhere the check does not rename. That means the value of an attribute it does not know (`data-for="…"`, `fill="#…"`, a class, a label) or the text of a `<style>` element (a `#id` selector). The check cannot tell a name from a value there, so it does not answer "same". `lifecycle` fails with a sentence naming the id and the place. A word is letters, digits, `_` and `-`, so a name inside a longer word (`vzf-r1` for the id `r1`) is neither renamed nor refused.

A case that does not draw is not judged by the steps that look at the screen, and the step says so. A refusal the frame makes for a fact or for the words, at the first draw or at the update, is that step's failure, not `draws`'s, so a broken adapter fails exactly the law it breaks (`broken.test.tsx` proves one per law, and one per way the check could be fooled).

## Example

```ts
import { checkLayerAdapter } from 'vizfootprint/ui';

const report = await checkLayerAdapter(myLayer, [
  { name: 'three dots', spec: { kind: 'dot' }, rows, encodings: { x: 'x', y: 'y' }, frame, hover: { keys: ['a'], all: 1, some: 0 } },
  { name: 'a row with no y', spec: { kind: 'dot' }, rows: withHole, encodings: { x: 'x', y: 'y' }, cannotDraw: true },
]);
expect(report.steps.filter((step) => !step.ok)).toEqual([]); // each failure is a sentence naming its case
```

It needs a DOM: a browser, or jsdom in a test runner. The library's own five kinds and the notes layer pass it (`firstParty.test.tsx`), and the point, line, bar and histogram pass it again on rows from the real path (`buildDashboard` → store → the session's row door → `frameFor`), typed and untyped. The worked example from outside the library is the sequence logo in [examples/figure-adapters](https://github.com/footprintjs/vizfootprint/blob/v11.0.0-beta.1/examples/figure-adapters/sequenceLogo/README.md).

## Files

| file | owns |
|---|---|
| `checkLayerAdapter.ts` | the call: reads its inputs, asks, draws and judges each case, and never throws for them |
| `read.ts` | the adapter and the cases, read once and guarded |
| `values.ts` | a report, an emission or a console line the adapter hands back, read once and guarded |
| `spy.ts` | the wrapper the frame draws with, and what a watched window records (writes, console, listeners, timers) |
| `observe.ts` | one case drawn through the frame, phase by phase, each ending by running what it deferred |
| `preflight.ts` | the hooks asked directly |
| `facts.ts` | law 4 as far as a value can say it |
| `judge.ts` | the steps, their sentences, and their order |
| `types.ts` | the case, the step and the report |
