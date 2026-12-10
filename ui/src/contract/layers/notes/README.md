# `ui/src/contract/layers/notes` — notes on a frame

A view's declared notes (`ViewEncodingDecl.notes`, `src/def/notes.ts`), drawn by one first-party adapter on the layer port, `notesLayer`, above every data layer of a frame, on the frame's own axes.

## Why

A figure tells its story with words on the chart: a label at the peak, an arrow to the outlier, a shaded range for the summer. The notes are part of the definition, so they are recorded with it and covered by its revision, and the frame draws them where a mark of the same value stands.

The conventions are the known ones: Vega-Lite's `text`, `rule` and `rect` marks placed with `datum` (a data value, not a field), Observable Plot's `text`, `arrow` and `rect`, and d3-annotation's subject-and-note. As in Vega-Lite and Plot, a note's value joins the scale's domain, so the axis is not cut short of it.

## Example

```ts
import { bindRenderer, layeredRenderer } from 'vizfootprint-ui';

const view = store.getState().views.find((v) => v.viewId === 'sales')!;
const bound = bindRenderer(layeredRenderer({ layers: { sold: { kind: 'line' } } }), el, { viewId: 'sales', callbacks });
// each frame: the layers, the folded frame, and the view's notes as the overview serves them
bound.update({ rows, encodings, selection, hover, theme, size, layers, frame, notes: view.notes });
```

The notes travel the way the frame does, with no hand wiring: the definition declares them (`ViewEncodingDecl.notes`), the session overview projects them verbatim (`views[].notes`), the ui adapter carries them (`ViewView.notes`), and the host passes them on the render state as they are (`RenderState.notes`, protocol 2.1). There is no renderer option for them: one path. The frame adds the notes layer itself when `notes` holds any; `notes` absent or empty draws exactly what a frame drew before notes existed. The same list (by reference) keeps the layer mounted across draws; a new list mounts it afresh. The adapter is not in `defaultLayerAdapters`, because no definition layer names it: the frame is its one owner.

## The laws it keeps

- **Above the data, on the frame's axes.** The layer is `VizFrame`'s `overlay`: it spans the plot box exactly, keeps no margin and counts in no guide or margin decision. It is handed the stack's shared resolution of each axis (`draw.frame.x`, `draw.frame.y`) and the spans the layers draw on (`VizFrame` · `drawnSpan`: a flat span widened, a count's axis from zero), and places through the axis's own scale (`scaleFor`, on the declared curve) or the band's slot geometry (`bandStart`, `bandCentre`). A range on a band covers its slots whole.
- **Law 4, it widens a scale it may widen — only for a note it draws.** Its facts declare each note's coordinates as one mark (`LayerFacts.extent`). On a shared number or date axis with no declared bounds, the frame widens the span to reach them (`../extent.ts` · `widenedFrame`), so every mark and the guide move with it and the note is inside the plot. A note counts only when every value it names can be placed, judged by the same rule the layer draws by (`../placeable.ts` · `valueAt`): a note off the band, outside the bounds, at zero on a logarithm, below zero on a count, or with an unreadable date is a warning, and it moves no axis — not even the one it could have stood on. It never widens declared bounds (what the quantity can be), never adds a category to a band (the band is the data's). What a stack refuses is still judged on the host's fold, so a note never makes a stack refusable.
- **Law 2, a note it cannot place is said, never drawn.** One warning per note, naming every reason it cannot be placed (each once: an arrow at x 500 off the span and y 0 on a logarithm says both), through `context.report`, in the frame's one warning collection, naming the note by its words and its path: *the note "East" (notes[0]) is not drawn: x "East" is not a category on the x axis.* The reasons: a category not on the band, a value outside the axis's declared bounds, zero or a negative number on a logarithmic axis, a date the axis cannot read, a value of the wrong kind for the axis, a value outside the span the axis is drawn on (a negative value on a count axis), and an axis the frame shares none of, or has no span for.
- **Never clipped silently.** The words are fitted from their REAL extent: each placement is set and measured in the browser (`getBBox`, which sees every glyph's width and the direction the words run), and the first that holds them is kept. At an edge they are anchored at their other end, or set on their other side of the point or the arrow's tail (the frame-anchor practice of d3-annotation and Observable Plot's `frameAnchor`); a region's label moves to the band's far edge. Words that no placement holds are moved inside. Words wider or taller than the plot itself are drawn cut at its edge, and said: *the note "…" (notes[0]) is cut at the plot's edge: its words are wider than the plot.* Where nothing is laid out (static HTML, a document that draws nothing: no `getBBox`, an empty box, or a throw), the box is an estimate that over-counts, one em a character and 16 pixels a line, so a cut is said rather than hidden.
- **Its words read their own way.** Each note's words carry their own `direction`, the direction of their first strong letter (Unicode's paragraph rule, `draw.ts` · `wordsDirection`), and a placement names a physical edge (left, centre, right) that is turned into a `text-anchor` in that direction. So right-to-left words keep their label inside its band, and a host page declared `dir="rtl"` does not turn a left-to-right note's anchor round.
- **Law 3, the notes in words.** `describe` lists every note, drawn or not: *3 notes: text "Peak" at x "2026-10-01", y 9; arrow "Start" from x … to x …; region "Target" over y 4 to 6*. It is the accessible name of the layer's mount.
- **No voice.** It binds no channel, takes no selection, claims no capability and emits nothing; it never records. Hover does not apply. Every element it draws carries `pointer-events: none`, so a press reaches the marks beneath. Its classes are `vzf-chart-note`, `vzf-chart-note-<kind>`, `vzf-chart-note-words`, `-line`, `-head` and `-band`; no stylesheet rule reaches them (`.vzf-note` is the prose note card's).
- **One rule for its input.** `check` runs the definition door's own `noteListProblems` on what it was handed (a list of at most `MAX_NOTES`, 50, each note's shape), so notes that skipped the door are refused in the door's words — a longer list by its count, never cut short. A refusal, a throw from any hook, or a data layer also called `notes` replaces the notes layer alone with one sentence; the data layers still draw.

The layer is mounted through the port like any adapter of its own (a layout effect), so a frame rendered to static HTML shows no notes until it mounts.

## Not in this version

Notes on a view drawn alone (a single-mark renderer): the definition door refuses them with the way to draw them, and this layer is the one drawing path a later step will reuse. A note added by a host at run time (an act in the record). A note that cites a point in the record, the way a cited phrase does (`src/prose/link.ts`).

## Files

| file | one job |
|---|---|
| `adapter.ts` | `notesLayer`, the adapter: check, facts (with `extent`), describe, mount |
| `../axisPlacement.ts` | the axis a note is placed on, and where one value stands in pixels or why it cannot (what a value can stand on is `../placeable.ts`, shared with law 4) |
| `draw.ts` | the SVG of each note, its words kept inside the plot, and the warnings for the notes not drawn or cut |
| `words.ts` | the notes in words, and the sentence a warning names a note by |
| `frame.tsx` | the notes on a frame: checked once per list, framed like a layer, drawn as the overlay |
