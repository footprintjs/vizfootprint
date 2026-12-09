# pointer — show an act where it happens

One job: **show** an act on screen. An arrow glides to the place, performs the
gesture (a press on a mark or a control, a drag across a range), and the act
lands at the press, so the picture and the record agree. A replay of a
recorded session, a guided tour, a tutorial and an agent whose steps a person
should see all need it.

It only shows. It never dispatches, holds no session and knows nothing of who
made the act: the host hands it a **placement** (plain data) and a `land`
callback, and lands the act itself when `land` is called.

It is its own entry, `vizfootprint-ui/pointer`, built into its own file and
imported by nothing else in the package (`../layers.test.ts`, rule 5), so an
app that never shows an act never loads it:

```ts
const { createPointer, placementOf } = await import('vizfootprint-ui/pointer');

const pointer = createPointer({ announce: (text) => (liveRegion.textContent = text) });
const stop = new AbortController();
const result = await pointer.play(
  { target: { on: 'chart', locate: port, question: { kind: 'range', channel: 'x', from: 3, to: 7, field: 'price' }, element: '[data-chart="scatter"]' }, gesture: 'drag', words: 'brush price 3 to 7' },
  () => landTheAct(),                         // called at the press
  { signal: stop.signal },
);
// → { status: 'pressed', says: '…', landed: true }
```

## A placement

| part | what |
|---|---|
| `target` | `{ on: 'chart', locate, question, element }`: the chart's [locate port](../charts/locate/README.md), the question to ask it, and the selector of the element it is drawn in; or `{ on: 'element', selector }`: a desk control by its stable hook (`[data-step="back"]`, the locate guide lists them) |
| `gesture` | `press` (the middle of the place), `drag` (along a range: left to right on `x`, from the floor up on `y`; corner to corner across a box), or `point` (no gesture: the arrow goes there and the place is highlighted) |
| `words` | optional words beside the arrow, also handed to `announce` |

## The order of play

1. The play takes the pointer over: an older play, wait or point stops drawing.
2. The stop (`signal`) is registered before any wait, so it is seen at any moment.
3. The place is asked, the target brought into view first. No place, or a place a press would not reach (`seenAt`: outside the window, covered): the sentence is shown alone, and the act lands with it.
4. Under reduced motion, at the `instant` speed, or with no frame source: no glide. A short highlight on the place, and the act lands.
5. The arrow glides to where the gesture begins, then drags across the place (the rectangle grows behind it) or rests on the spot.
6. The place is asked **again**. Moved by more than `SAME_PLACE` pixels, gone or covered: nothing is pressed, the sentence is shown alone, and the act lands with it.
7. The press, and `land` at that moment.

| result | when | lands by default |
|---|---|---|
| `pressed` | found, seen and unmoved at the press (with no glide: highlighted) | yes |
| `no-place` | the port answers no place (its own reason and sentence, `other-field` included), or no element matches | yes |
| `not-seen` | brought into view, a press there would still not reach it | yes |
| `moved` | there when the arrow set off, not at the press | yes |
| `stopped` | the signal stopped it, or another act or a clear took the pointer over | never |

`landOn` names the ends after which the act still lands; `stopped` never does.
Every result carries `says`, a plain sentence naming what was shown and what
happened.

- **A waiting act**: `wait(placement, words)` goes to where the gesture would
  begin and says the words; it never presses. A wait overtaken on the way draws
  nothing when it arrives (`overtaken`).
- **Point, for a person**: `point(placement, words)` highlights the place with
  the words: no glide, no press, nothing lands. It answers `shown`, `no-place`
  or `not-seen`. A host uses it to show the step a sentence cites.
- `clear()` takes everything away; a play still running ends `stopped`.

## From a recorded act to a placement

`placementOf(act, views)` is pure (no DOM): it turns an act of the session's
own vocabulary into a placement, given the host's lookup from a view id to the
view on screen (`{ locate, element, shows, rowField? }`; `shows` names the
field on each channel now). With it a host shows any recorded step, whoever
made it.

| act | placement |
|---|---|
| `filter` with a closed range | a `drag` along the channel that shows its field now, asked with that `field` |
| `select` of one value on the view's row field | a `press` on the row (`{ by: 'row' }`) |
| `select` of one text value on a shown field | a `press` on the category's mark, with its `field` |
| `select` of one number on a shown field | a `press` at the value on that channel, with its `field` |
| a clear (`range`, `value`, `values`, a cell's `values` or a walk's `seed` set to `null`) | a `press` on the remove button of the view's selection chip |
| `{ step: 'back' }` / `{ step: 'forward' }` | a `press` on the time-travel bar's step button |
| `bookmark` | a `press` on the bookmark button |

No placement, with a reason and a sentence: `unknown-view` (not on screen),
`field-not-shown` (the view shows the field on no channel now), `open-range`
(no second edge to drag to), `many-values` (several values, or all but some),
`not-a-value` (not a number or a text), `no-place-known` (a cell selection, a
walk, and every verb not made at a place on screen).

**A recorded place is true only on the view it was made on.** Every placement
that names a channel or a category carries the act's field, and the chart
answers it only while it shows that field: once `x` shows another, the play
ends `no-place` with the chart's `other-field` sentence instead of pressing the
same numbers where the act never was. Whether an old act may be shown at all is
the host's decision; the library only refuses a place it knows is false.

## The ports

| port | built in | a host may hand |
|---|---|---|
| `PointerStage` — what is drawn: `arrow`, `label`, `band`, `press`, `highlight`, `clear` | `domStage({ container? })`: one layer over the page in the theme's tokens (`.vzf-pointer…` in the stylesheet) | its own stage |
| `Where` — where a placement is, asked `first` (brought into view) and `again` (at the press) | `whereOnPage(root?)`: the locate port or the control's box, kept only where `seenAt` says a press would reach it | its own |
| `FrameSource` — `now()` and `request(run)`, the frame scheduler's shape | the host's animation frames on `performance.now` | the scheduler's `animationFrame()` or `manual()` as they are, or `null` for no glide |

It never takes the person's pointer: the layer has `pointer-events: none` and
is hidden from assistive technology (`aria-hidden`, `inert`); the words it
shows go to `announce`, for the host's live region.

**Motion** is timed by the clock, not counted in frames: each frame draws the
arrow where it is at that moment (eased as `d3.easeCubicInOut`, D3's default
for a transition), so a slow frame skips ahead and a glide takes its time.
Speeds: `slow`, `normal`, `fast`, `instant` (`TIMES`).

| file | owns |
|---|---|
| `types.ts` | the placement, the results and the three ports |
| `play.ts` | `createPointer`: the order of play; no DOM |
| `motion.ts` | the speeds, the easing, a move on frames, the host's frames and reduced-motion preference |
| `where.ts` | `whereOnPage`: the one DOM-reading file of the order |
| `domStage.ts` | `domStage`: the drawn layer |
| `placementOf.ts` | from a recorded act to a placement; pure |
| `words.ts` | the sentences |
| `index.ts` | the one door |
