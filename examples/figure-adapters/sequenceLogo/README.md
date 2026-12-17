# A sequence logo, as a layer adapter from outside the library

`sequenceLogo` draws a sequence logo as a layer of a frame: each position is a band slot on x, and its letters are stacked on y by information content in bits, the convention of WebLogo and logomaker. It is written only against the package's public exports (`vizfootprint/ui`), with plain SVG text and no dependency of its own, the way any consumer's adapter would be. It is an example, not part of the package.

```ts
import { defaultLayerAdapters, layeredRenderer } from 'vizfootprint/ui';
import { sequenceLogo } from './sequenceLogo.js';

// the logo's options ride in the spec bag beside its kind, built as a value
const motif = { kind: 'sequence-logo', alphabet: 'ACGT' };
const renderer = layeredRenderer({ layers: { motif }, adapters: [...defaultLayerAdapters, sequenceLogo] });
// a layer { rows: [{ position: 1, frequencies: { A: 1 }, id: 'p1' }, …], encodings: { x: 'position' } }
```

- Click a position or focus it and press Enter or Space. A held key selects only once.
- A position's height is log2(N) − H bits, N the alphabet's size and H the entropy of its frequencies; each letter's share is its frequency, the most frequent on top (`plan.ts`).
- Frequencies may sum to 1 within ±0.01 (rounding). Such a row is first divided by its sum, so it is drawn as the distribution it rounds and no stack rises above log2(N): `{ A: 1.009 }` is drawn at 2 bits, not 2.013.
- Each letter is drawn as the letter itself in its colour (WebLogo's nucleotide colours, or the spec's `colors`), so colour is never the only cue.
- The layer's description, its accessible name, goes position by position: `position 3 G on top, 0.64 bits; position 4 C and T tied, 1.00 bits`.
- A position whose frequencies do not sum to 1, or that holds a letter outside the alphabet, is not drawn and is said in the frame's warning list, naming the position. A gap (a missing position, or one with no frequencies) is drawn empty and said.
- A host hover outlines a position through the library's own hover rule (`markHover`, `hoverAttrs`); the pointer says the position's row id on the `hover` verb; a click selects the position as a point.

Its test runs the layer port's conformance check, `checkLayerAdapter`, and passes every step. The test resolves `vizfootprint/ui` to the built package and `npm run typecheck:examples` types it against the built declarations, so the example can only use what the package exports.

## Writing a layer adapter

An adapter is one object with five answers (the port is in `ui/src/contract/layers/README.md`):

1. `kind`: the `chartKind` a definition names to draw it.
2. `check(spec)`: read your options from the spec bag, and refuse what you cannot draw in a sentence the user can act on (`{ refused: '…' }`).
3. `facts(spec, rows, encodings)`: what the frame asks. Name the channels your axes bind, say whether x is a band, give your margin and capabilities. Answer what you can do from the spec alone: the frame also asks with no rows.
4. `describe(spec, rows, encodings)`: the layer in words for a reader who cannot see it. The frame makes it the accessible name of your mount.
5. `mount(g, draw, spec, context)`: draw into the `<g>` and return `{ update, unmount }`. Act only through `draw.callbacks`. Put warnings through `context.report`, never into the picture. Leave the `<g>` empty on unmount.

Then pass it in `layeredRenderer({ adapters })`, and run `checkLayerAdapter(adapter, cases)` in your own tests, with one case per kind of data you draw: typical rows, rows you cannot draw (`cannotDraw: true`), and a host hover with the counts you expect.

## A molecule viewer goes on the whole-chart port instead

A layer shares the frame's axes, margin and guide. A molecule viewer such as Mol* has none of these: it owns its own canvas, camera and picking, so it is not a layer. It is a whole renderer on the existing whole-chart port (`Renderer`: `mount(el, handshake)` → `{ hello, update, unmount }`), the way the library's own `imageRenderer` draws a picture:

- `mount` creates the viewer inside `el` and declares its capabilities honestly in `hello` (for example `canPointSelect` when picking a residue selects a row, with the emission kinds it really emits);
- `update(state)` loads or restyles from `state.rows` (one row per residue or atom, the host's) and draws `state.selection` and `state.hover` as the viewer's own highlight;
- a pick calls `handshake.callbacks.emit({ rawValue: residueId, encoding: { kind: 'point', field } })`, and a hover calls `handshake.callbacks.hover([rowId])`;
- `unmount` disposes the viewer.

`runConformance` then checks it the way it checks every renderer, on a real session. The viewer stays the consumer's dependency, never the library's.
