# `ui/src/contract/layers/notes` — notes on a frame

A view's declared notes (`ViewEncodingDecl.notes`, `src/def/notes.ts`), drawn by one first-party adapter on the layer port, `notesLayer`, above every data layer of a frame, on the frame's own axes.

## Why

A figure tells its story with words on the chart: a label at the peak, an arrow to the outlier, a shaded range for the summer. The notes are part of the definition, so they are recorded with it and covered by its revision, and the frame draws them where a mark of the same value stands.

The conventions are the known ones: Vega-Lite's `text`, `rule` and `rect` marks placed with `datum` (a data value, not a field), Observable Plot's `text`, `arrow` and `rect`, and d3-annotation's subject-and-note. As in Vega-Lite and Plot, a note's value joins the scale's domain, so the axis is not cut short of it.

## Example

```ts
import { layeredRenderer } from 'vizfootprint-ui';

const view = dashboard.def.encodings!.find((e) => e.viewId === 'sales')!;
layeredRenderer({ layers: { sold: { kind: 'line' } }, notes: view.notes });
```

The host reads the notes from the definition, as it reads the view's `chartKind`. The frame adds the notes layer itself when `notes` holds any; `notes` absent or empty draws exactly what a frame drew before notes existed. The adapter is not in `defaultLayerAdapters`, because no definition layer names it: the frame is its one owner.

## The laws it keeps

- **Above the data, on the frame's axes.** The layer is `VizFrame`'s `overlay`: it spans the plot box exactly, keeps no margin and counts in no guide or margin decision. It is handed the stack's shared resolution of each axis (`draw.frame.x`, `draw.frame.y`) and the spans the layers draw on (`VizFrame` · `drawnSpan`: a flat span widened, a count's axis from zero), and places through the axis's own scale (`scaleFor`, on the declared curve) or the band's slot geometry (`bandStart`, `bandCentre`). A range on a band covers its slots whole.
- **Law 4, it widens a scale it may widen.** Its facts declare every coordinate it places (`LayerFacts.extent`). On a shared number or date axis with no declared bounds, the frame widens the span to reach them (`../extent.ts` · `widenedFrame`), so every mark and the guide move with it and the note is inside the plot. It never widens declared bounds (what the quantity can be), never adds a category to a band (the band is the data's), and never adds what the axis cannot place. What a stack refuses is still judged on the host's fold, so a note never makes a stack refusable.
- **Law 2, a note it cannot place is said, never drawn.** One warning per note, through `context.report`, in the frame's one warning collection, naming the note by its words and its path: *the note "East" (notes[0]) is not drawn: x "East" is not a category on the x axis.* The reasons: a category not on the band, a value outside the axis's declared bounds, zero or a negative number on a logarithmic axis, a date the axis cannot read, a value of the wrong kind for the axis, a value outside the span the axis is drawn on (a negative value on a count axis), and an axis the frame shares none of, or has no span for.
- **Law 3, the notes in words.** `describe` lists every note, drawn or not: *3 notes: text "Peak" at x "2026-10-01", y 9; arrow "Start" from x … to x …; region "Target" over y 4 to 6*. It is the accessible name of the layer's mount.
- **No voice.** It binds no channel, takes no selection, claims no capability and emits nothing; it never records. Hover does not apply. Every element it draws carries `pointer-events: none`, so a press reaches the marks beneath.
- **One rule for its input.** `check` runs the definition door's own `noteProblems` on what it was handed, so a note that skipped the door is refused in the door's words. A refusal, a throw from any hook, or a data layer also called `notes` replaces the notes layer alone with one sentence; the data layers still draw.

The layer is mounted through the port like any adapter of its own (a layout effect), so a frame rendered to static HTML shows no notes until it mounts.

## Not in this version

Notes on a view drawn alone (a single-mark renderer): the definition door refuses them with the way to draw them, and this layer is the one drawing path a later step will reuse. A note added by a host at run time (an act in the record). A note that cites a point in the record, the way a cited phrase does (`src/prose/link.ts`).

## Files

| file | one job |
|---|---|
| `adapter.ts` | `notesLayer`, the adapter: check, facts (with `extent`), describe, mount |
| `place.ts` | the axis a note is placed on, and where one value stands or why it cannot |
| `draw.ts` | the SVG of each note, and the warnings for the notes not drawn |
| `words.ts` | the notes in words, and the sentence a warning names a note by |
| `frame.tsx` | the notes on a frame: checked once, framed like a layer, drawn as the overlay |
