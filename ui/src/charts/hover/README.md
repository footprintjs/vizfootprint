# hover — the contract's coordinated hover, for every chart

One job: answer **"is this mark hovered?"** and say so the same way in every
chart. The host hovers rows, not pixels: `RenderState.hover` is a list of row
ids, and the `hover` verb (`RendererCallbacks.hover`) sends one back. A mark
stands for its own rows (`rowIds` on its datum), and it is hovered when any of
them is in the host's list. That is Set membership over row ids and nothing
else, so a scatter, a line, a bar and a histogram cannot disagree about it.
Hover is ephemeral: nothing here reaches the record.

| file | owns |
|---|---|
| `markHover.ts` | the question (`markHover`), the look (`hoverClass`, `hoverAttrs`) and the words (`hoverWords`) |
| `rowIds.ts` | which cell is a row id (`rowIdOf`), and the ids an aggregate row lists (`rowIdsOf`) |
| `handlers.ts` | what a mark says on pointer enter and leave, and on focus and blur |
| `index.ts` | the one door the charts and the renderers import |

## Why it is built this way

Before this folder no first-party chart spoke `hover`, so a host that wanted a
coordinated hover had to read the library's own markup (a point's title, a
bar's name, a bucket's data attribute) and paint outlines itself. Four charts
each answering the question their own way would have been four rules that
drift. So each chart asks this folder, and only draws what it is told.

- **The look is an outline, never a colour and never a stroke.** A selected mark
  already wears an ink stroke and an excluded one a dashed stroke; a hover drawn
  the same way would be read as a selection. An outline sits outside the mark
  and takes no room, so nothing moves when a hover comes and goes. It is solid
  when every row of the mark is hovered and dashed when only some are, so a bar
  with two of its fourteen rows hovered never looks like one with all fourteen.
  A line's path is widened instead (an outline round a path is a box round the
  whole series); its points say how many, where they are drawn. There is no
  transition, so there is no motion for a reduced-motion reader to be spared.
- **The words never claim more rows than are hovered.** A mark of one row says
  `hovered`, an aggregate `all 3 rows hovered` or `2 of 14 rows hovered`, in its
  accessible name and tooltip only. A mark that is not hovered keeps the markup
  it always had, to the byte.
- **What a mark says.** The pointer entering a mark, or keyboard focus landing
  on a focusable one, says the mark's row ids; leaving or blurring says `null`.
  This is Vega-Lite's point selection on `pointerover` cleared on `pointerout`,
  with the WAI-ARIA rule that focus reveals what the pointer does. A touch
  pointer says nothing: its tap is the press that selects. A mark with no row
  ids says nothing either, because an id no host holds is not a hover. Nothing
  is throttled. Where a mark is entered is the chart's own pointer target: a
  bar's whole band (its pointer column, the bar, its value and its tick label),
  a bin's full-height column, a point's dot, a line's dot or path.

## Example

```tsx
import { VizBar, hoverPort } from 'vizfootprint-ui';

<VizBar field="region"
  data={[{ category: 'East', count: 3, rowIds: ['r1', 'r2', 'r3'] }]}
  hover={hoverPort(['r1'], (keys) => host.setHover(keys))} />
// the East bar wears a dashed outline; its name ends "— 1 of 3 rows hovered"
```

Through the renderer contract the renderers build the port themselves from
`RenderState.hover` and the view's (or the layer's) callbacks: a point or a
line reads a row's id from `idField` (default `'id'`), and a bar or a bin reads
its listed ids from `rowIdsField` (default `'rowIds'`).

## Known limits

- A mark removed while the pointer is over it fires no leave, so the host keeps
  that hover until the pointer enters or leaves another mark.
- The box plot, heatmap, table, map and network do not use this folder yet. The
  network's own hover brightens a node's neighbourhood inside the chart and
  speaks nothing; it is a different rule (which nodes stay bright), not a copy
  of this one.
- A line's legend entries do not speak hover; its series does when it is the
  focusable button (a series with no legend entry).
