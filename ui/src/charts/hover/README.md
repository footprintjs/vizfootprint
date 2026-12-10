# hover — the contract's coordinated hover, for every chart

One job: answer **"is this mark hovered?"** and say so the same way in every
chart. The host hovers rows, not pixels: `RenderState.hover` is a list of row
ids, and the `hover` verb (`RendererCallbacks.hover`) sends one back. A mark
stands for its own rows (`rowIds` on its datum, one entry per row), and it is
hovered when any of them is in the host's list. That is Set membership over row
ids and nothing else, so a scatter, a line, a bar and a histogram cannot
disagree about it.
Hover is ephemeral: nothing here reaches the record.

| file | owns |
|---|---|
| `markHover.ts` | the question (`markHover`), the same answer for a mark made of other marks (`joinedHover`: a line's series is the sum of its points; `wholeHover`: what is known of the whole series, its ids listed only when they are first asked for), the look (`hoverClass`, `hoverAttrs`) and the words (`hoverWords`, `namedWithHover`) |
| `rowIds.ts` | which cell is a row id (`rowIdOf`), and the rows an aggregate row lists (`rowIdsOf`) |
| `voice.ts` | what a chart says on pointer enter and leave, on focus and blur, when a hovered mark disappears and on unmount (`useHoverVoice`); a chart that keeps its marks between renders answers for a held mark through a lookup (`DrawnMarks`), and a mark whose ids are costly to list is asked for through the same lookup only when the pointer or the focus lands on it (`pointerAsked`, `focusAsked`) |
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
  only when every row of the mark is hovered and dashed when only some are, so
  a bar with two of its fourteen rows hovered never looks like one with all
  fourteen. A line's path is widened instead (an outline round a path is a box
  round the whole series), and long-dashed as well when only some of its rows
  are hovered. There is no transition, so there is no motion for a
  reduced-motion reader to be spared.
- **The count is of rows, never of distinct ids.** Two rows that share an id
  are two rows. A row with no id can never be hovered, so its mark is never
  "all". A bar or bin that counts more rows than it lists cannot know about the
  rows it did not list, so it says `at least 2 of 14 rows hovered`. A count
  that is not a whole number from zero up (`NaN`, `Infinity`, `2.5`) is no
  count, and the mark says only what its list shows.
- **The words never claim more rows than are hovered.** A mark of one row says
  `hovered`, an aggregate `all 3 rows hovered` or `2 of 3 rows hovered`, in its
  accessible name and tooltip only (a line's path in its title, and its series
  button in its name). A mark that is not hovered keeps the markup it always
  had, to the byte.
- **An id is read once into its text, and `1` is `'1'`.** A hover key is text
  by contract, and every row id is read by the library's one reading of a row
  id (`vizfootprint/data` · `rowIdText`): text is its own id as written, a
  number no further than 2^53 - 1 from zero is its shortest round-trip decimal
  (`1` → `'1'`, `-7` → `'-7'`, `2.5` → `'2.5'`), a bigint its decimal (`1n` →
  `'1'`), and any other cell names no row. A number past 2^53 - 1 names no
  row: a 64-bit id read as a number may have lost digits, so two rows could
  share it; such ids are exact as text or bigints. The mark side (`rowIdOf`) and the
  host's list (`hoverPort`) are read by it alike, so a host whose rows are
  named by numbers links them across charts with no string ids of its own, and
  the session's `rowIds` (which spell a numeric key the same way) light them.
  `'01'` and `1` stay two rows: text is text, and no number is read out of it.
  This is a row's NAME, not a selection's value: a `match` clause still keeps
  rows by the cell as the row holds it (`membershipOf`, SameValueZero), because
  a selection is a condition on a column that lands in the record.
- **What a chart says.** The pointer entering a mark, or keyboard focus landing
  on a focusable one, says the mark's row ids. This is Vega-Lite's point
  selection on `pointerover` cleared on `pointerout`, with the WAI-ARIA rule
  that focus reveals what the pointer does. The chart has one voice, because a
  hover is the chart's state and not a mark's: leaving or blurring says what
  still has the pointer or focus, else `null`, so the pointer leaving one mark
  while another has focus says the focused mark's ids. A mark is known across
  renders by the chart's own name for it (a bar's category, a point's id), so
  an update that changes the rows of the mark under the pointer says its new
  ids. The voice remembers
  whether its last word was a hover; when the mark it named is no longer drawn
  (a data update) or the chart unmounts, it says `null` once, so a hover is
  never left standing. A touch pointer says nothing, and nor does the focus its
  tap lands (known by the press before it; any key pressed afterwards clears
  that, so keyboard focus always speaks): its tap is the press that selects.
  A mark with no row ids says nothing either, because an id no host holds is
  not a hover. A mark drawn while its rows are not known yet (`pending`, a
  phrase whose rows are being read) keeps the pointer and focus it holds and
  says nothing; when a later render draws it with rows while it still holds
  them, the voice says them. Entering or focusing a pending mark never takes
  back the hover another mark holds: the voice skips it and says the other held
  mark, while a live mark says its own ids on enter and focus. A host whose
  moment ends (a story's section stops being the active beat) can make the
  voice `forget` the pointer and focus it holds: a hover still standing is
  taken back (`forget(false)` when the host knows the hover is no longer the
  voice's own: it then says nothing), and a later render does not re-light
  those marks; only a fresh enter or focus does. Nothing is throttled. Where a mark is entered is the chart's own pointer target: a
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

A layer adapter that draws its own marks (the layer port's law 5) asks the same
rule through the package's exports: `markHover(hoverPort(draw.hover), rowIds)`
for one mark, `hoverAttrs` for its `data-hovered` look and `hoverWords` for its
name. The layer port's conformance check counts that attribute.

Through the renderer contract the renderers build the port themselves from
`RenderState.hover` and the view's (or the layer's) callbacks: a point or a
line reads a row's id from `idField` (default `'id'`), and a bar or a bin reads
its listed ids from `rowIdsField` (default `'rowIds'`).

## Beyond the charts

A hover shared across a dashboard NAMES ITS TABLE (`tableHover.ts`,
`TableHover`): a row id names a row only within its table, so two tables keyed
`1..N` would otherwise light loan 2 for book 2. Each view reads the ids on its
own table (`hoverOn`; `hoverPortOn(hover, table, set)` is the port, which also
says its marks' ids as rows of that table). `related` carries the same rows to
another table, and only the session can fill it, from a relation it holds
(`InteractionSession · savedRows`); a chart's own hover names its own table
alone and lights nothing on another.

**A row hovered in part.** A carried row may stand for more rows than the hover
holds — an aggregate's group of which a selection holds some. It is listed in
`TableHover.partly` / `related[].partly`, and the port carries it
(`hoverPort(keys, say, partly)`, `HoverPort.partly`). `markHover` counts it as
hovered and as `partly`, so its mark is `some`, never `all`, and its words say
`hovered only in part` or `2 of 3 rows hovered, 1 of them only in part` — the
one partial rule, for charts, the sheet and phrases alike. On the renderer
contract (protocol 2.2) a host pushes the WHOLLY hovered ids on
`RenderState.hover` and the ids hovered in part on `RenderState.hoverPartly`
(`renderHoverOn(hover, table)` fills both); the first-party renderers hand both
to `hoverPort` and draw the row `some`. A 2.1 renderer reads `hover` alone, so
it draws such a row unhovered, never as wholly hovered.

The table and the words ask the same rule. `VizTable` takes the same port as the
charts (the table renderer hands it the host's hover, both ways): a row is a mark
of one row, read by its id (`rowIdOf`), wholly or in part, and it says its id on
pointer and focus. The `Sheet` takes `hover` and reads
it on its `table`: a row whose id is there wears the look and says `hovered` in
its description (a row is one row, so it is all or nothing), and a grid with no
`table` lights nothing. A text whose phrases cite saved selections is one voice
too (`../../linkedPhrases`): a phrase is a mark whose rows are the rows its
selection holds, so a phrase sets the hover on pointer and focus, says nothing
on touch, and is marked `all` or `some` by `markHover`, on the hover's table.

## Known limits

- The box plot, heatmap, map and network do not use this folder yet. The
  network's own hover brightens a node's neighbourhood inside the chart and
  speaks nothing; it is a different rule (which nodes stay bright), not a copy
  of this one.
- A line's legend entries do not speak hover; its series does when it is the
  focusable button (a series with no legend entry).
