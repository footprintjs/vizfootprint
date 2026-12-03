# share — the highlighted part of a mark

One job: when another view highlights some of the rows behind an aggregate
mark, show **how much of the mark that is**. A bar or a histogram bin has no
rows on screen to dim, so the part reaches it as a second count the host
computed, and this folder owns everything that happens next: the rule, the
words and the drawing. `VizBar` and `VizHistogram` call it; neither holds a
copy.

| file | owns |
|---|---|
| `rule.ts` | when a highlight is live; whether one mark's part is known |
| `words.ts` | every word and number said about a part; whether the label fits |
| `ShareMark.tsx` | the drawing |
| `hatch.ts` | the sign of "not known": the lines of a hatch over a box |
| `index.ts` | the one door charts import, and `highlightedParts`, the three together |

## Why it is built this way

A count is a claim. A part drawn or said from a number the chart could not
read is a wrong claim that looks exactly like a right one, so the rule never
repairs an input: it does not clamp, and it does not read "missing" as zero.
A mark the rule is handed on a live chart is never drawn as an ordinary mark
unless its total is a number at or below zero (see "Known limits" for the one
total the rule is never handed).

## The rule (`rule.ts`)

- A chart is **live** when at least one of its marks carries a highlighted
  count (present and not `null`). Not live means the chart is drawn exactly as
  it is without the input.
- On a live chart each mark is **known** (a finite number from 0 to the total,
  inclusive; 0 is known, and so is a fraction) or **unknown** (absent on this
  mark, a string, a boolean, `NaN`, an infinity, a negative number, or more
  than the total).
- **One reading of a float's tail.** A part that prints equal to its total is
  the total: known and full. `0.1 + 0.2` of `0.3` is over the total by one
  unit in the last place and is `0.3 of 0.3`, not "not known".
- A mark whose **total is not a finite number** (a string, `NaN`, absent) is
  unknown whatever was sent for it: no part can be read of a total the chart
  cannot measure.
- A mark whose total is 0 or below has no part and no part words. It is drawn
  as it is without a highlight, and still counts as one of the chart's marks
  in "for 1 of 3 bars".

The part is defined for an **additive** measure: a count, or a sum of
non-negative values, where the highlighted rows' value cannot exceed the
total's. A value over the total is therefore unknown, never "all of it". A
mean or a ratio has no part in this sense; do not send one.

`canHighlight` is decided **from the options, before any row exists**: it is
true exactly when `highlightCountField` names a field (a non-empty string). It
cannot depend on the rows, because the handshake happens before the first
frame.

**A host sends the field only while a highlight is live, and leaves it off
every row on clear.** A field that stays on the rows with stale numbers is a
live highlight as far as the chart can tell.

## The words (`words.ts`)

The word is "highlighted", never "selected": a mark's own selected state
(pressed, outlined) is a different fact and can be true at the same time.

| where | known | unknown |
|---|---|---|
| label on the mark | `3 of 9` | `? of 9` |
| name and tooltip, bar | `3 of 9 highlighted` | `9, highlighted part not known` |
| name and tooltip, histogram | `3 of 9 rows highlighted` | `9 rows, highlighted part not known` |
| the chart's accessible name (not drawn) | nothing | ends `— highlighted part not known for 2 of 9 bars` |

The counted sentence is in the chart's accessible name because a reader who
cannot scan the marks at once has no other way to learn how many say `?`. It is
**not drawn**: each unknown mark already shows its hatch and, where the labels
fit, `? of T`, and a chart has no row of its own for a note (its note line is
the line of the tallest mark's label, so a sentence there prints over that
label).

**Precision.** A total is written exactly as the chart writes it without a
highlight; a part is written to 12 significant digits (`0.1 + 0.2` reads
`0.3`), and a full part is written as its total. **Fit** uses
the charts' one width rule (`../tickFit.ts · fitsBand`): when every `N of T`
fits its own mark's width, each is drawn; otherwise every mark keeps its total
alone, exactly as the chart draws it without a highlight. A highlight never
removes a label; the full sentence always stays in the name and the tooltip.

## The look (`ShareMark.tsx`, `hatch.ts`)

**Two channels.** A mark's outline says the reader's own gesture and nothing
else: selected, excluded, brushed, the focus ring. The fill says the
highlighted part, so nothing the reader does to a mark can hide it.

- The **total** stays as context: the mark's own colour at 20% strength, with
  a 1px edge of the same colour. The edge is the same in every state and says
  nothing about the part.
- **A thin mark has no edge.** Under 3px wide or tall, a 1px edge would cover
  a third of the mark or more at full strength, and a known zero would be
  drawn as a full part; there the muted fill stands alone.
- A **known part above zero** is solid, in the full colour, the same width,
  standing on the same baseline and the same scale. It ends at a 1px **level
  line** in the theme's ink. Where the total is 2px or taller, a part above
  zero is at least 1px tall and a part short of its total leaves at least 1px
  of the muted total above it, so neither 1 nor 99999 of 100000 is drawn as
  nothing or as all. A part is never taller than its total.
- A **known zero** is the muted total alone.
- A part that is **not known** is the muted total under a **hatch**: 1px lines
  in the theme's ink, rising to the right at 45°, 6px apart along either axis
  (4.24px between neighbours, measured across them), over the mark's whole
  area. It has no solid part. The hatch is the one sign; the outline does not
  change.
- **One lattice per chart, not one per mark.** Every hatch line lies on
  `x + y = 6k` in the chart's own coordinates, and a mark shows the part of
  that lattice inside its box. Where the chart is drawn at its own size, every
  line meets the pixel grid the same way, so two marks in the same state carry
  a hatch of the same strength and neighbours read as one texture. A mark too
  small for the lattice to be sure of crossing it (under 12 of width plus
  height) carries one line of its own through its middle, on a whole number.
- Paint order: context, hatch, solid part, level line, then the chart's own
  mark with no fill, so its selection outline is on top and it remains the
  single pointer and keyboard target. The share's elements take no pointer and
  are hidden from the accessibility tree; the mark's name carries the words.

**The hatch is arithmetic, not a pattern.** Each line is cut to the mark's box
by `hatchPath` and all of them are one `<path>`. An SVG `<pattern>` or
`<clipPath>` needs an id, and no chart of this library draws one: a chart's
markup has no `id`, `<defs>`, `<pattern>` or `<clipPath>`, and two charts on
one page would have to agree on it. (Other parts of the library, its dialogs
and forms, make ids with React's `useId`.) A mark of any size carries at
least one line.

**Where no colour token is defined** (a mount without the stylesheet's `.vzf`
root or a `<VizTheme>`), the chart's own bar is black, because an undefined
variable in `fill` falls back to SVG's own black; an undefined variable in
`stroke` falls back to no stroke at all. So the share's strokes sit in a group
whose stroke is `currentColor`: the level line, the hatch and the total's edge
take the text colour of the place the chart is mounted in, which on an
unstyled page is the same black, and show wherever the bar does. (The library
writes no colour of its own outside its theme, so the fallback is the host's
text colour, not a black chosen here.) Seen in Chromium:
with no stylesheet a bar chart draws black bars with a black pointer target
through each one, and a part that is not known still differs from a known zero
by its hatch. A histogram with no stylesheet is a black block on main too (its
pointer targets are transparent only by the stylesheet and are painted last),
so its bins cannot be seen there, with or without a highlight; where a host
makes those targets transparent and defines no token, the hatch shows as on
the bar.

**Convention followed.** A muted whole behind a full-strength part on the same
scale is Vega-Lite's "Crossfilter (Highlight)" example (two layers of bars on
the same bins and axis: every row in a light grey, `#ddd`, and the rows the
brush keeps drawn over them in the mark's colour) and Mosaic's `Highlight`
interactor, whose default for marks outside a selection is `opacity 0.2`. This
folder keeps the whole in the mark's **own** colour, as Mosaic does, because a
host palette gives each bar a colour that means something; the 0.2 is Mosaic's
number. Mosaic's source was read in the installed package
(`@uwdata/mosaic-plot@0.28.1`, `src/interactors/Highlight.js`). The Vega-Lite
example was read on its public gallery
(`vega.github.io/vega-lite/examples/interactive_layered_crossfilter.html`),
not in the installed `vega-lite@6.4.3`, which ships no examples. Observable
Plot 0.6.17 and D3 7.9.0 are installed; a search of their sources for
"highlight" and "crossfilter" finds no mark or interactor for this. visx is not
installed and was not read. The **level line** is this library's own
addition, for the reason below.

**A value that cannot be read gets its own paint, never the paint of zero.**
That is D3's `scale.unknown` (installed `d3-scale@4.0.2`, `src/continuous.js`:
an input that is `null` or `NaN` returns the scale's separate "unknown"
output), which Observable Plot 0.6.17 passes through to its colour scales
(`src/scales/quantitative.js`). The paint chosen here is a **hatch**, the
map-maker's sign for "no data". No installed library draws one: a search of
the installed Vega, Vega-Lite, Plot, Mosaic and D3 sources for "hatch" finds
nothing, so the hatch itself was not read in any source and is named here
from common practice only. Plot does build an SVG `<pattern>` (its waffle
mark, `src/marks/waffle.js`) and names it from a counter in the module
(`plot-pattern-1`, …); that counter is the reason this folder writes its
lines as a path with no id.

**What the colours are measured to do** (`contrast.test.ts`, over 5,000
colours, on three grounds of the light and of the dark theme: the page, a
panel and a raised panel):

- Where the solid part ends is visible at 3:1 for every colour: by the
  difference between the solid and the muted fill, or else by the level line.
  Fill alone is under 3:1 for more than three colours in ten (a pale yellow on
  white is under 1.5:1), and a line in the mark's own colour cannot help,
  because it has no contrast against the solid part. That is why the line is
  ink. On the fourth ground, the sunken surface, the light theme holds (3.18
  at worst) and the dark theme is just under for a few colours (2.98 at
  worst): not claimed there.
- The hatch's ink stands at 6:1 or better against the muted total it lies on,
  for every colour, on all four grounds of both themes (6.12 at worst). That
  is the colour; a line's pixels reach it where the chart is drawn at its own
  size.
- The muted fill of the total never reaches 3:1 against the page, so the
  total's shape rests on its edge. For the default brand the edge reaches 3:1
  on the three grounds of both themes.
- **Not claimed:** a colour that is itself faint on the page (a pale yellow on
  white, 1.4:1) has an equally faint edge. Its ordinary bar is as faint.
- **A host colour that equals the page** (a near-black bar on the dark theme):
  the muted total and its edge cannot be seen, exactly as the plain bar in
  that colour cannot be seen without a highlight. The colour is the host's
  choice (`colorOf`) and the library does not swap it. What the fill says is
  still there, because it is drawn in ink: a part that is not known shows its
  hatch over the empty slot, and a known part shows its level line.

## One example per chart

```tsx
// a bar chart: one entry per category, by name
<VizBar
  data={[{ category: 'Formal', count: 9 }, { category: 'Casual', count: 4 }]}
  highlight={[{ category: 'Formal', count: 3 }, { category: 'Casual', count: 0 }]}
/>
// Formal: "3 of 9", a solid third. Casual: "0 of 4", muted, no solid part.

// a histogram: the count rides on the bin
<VizHistogram
  field="price"
  data={[{ x0: 0, x1: 10, count: 4, highlightCount: 1 }, { x0: 10, x1: 20, count: 6 }]}
/>
// first bin: "1 of 4". Second bin: "? of 6", hatched, and the chart says
// "highlighted part not known for 1 of 2 bins".
```

Through the renderer contract both charts take the same option, and the host
puts the second count on each row:

```ts
barRenderer({ highlightCountField: 'bright' });        // rows: { category, count, bright? }
histogramRenderer({ highlightCountField: 'bright' });  // rows: { x0, x1, count, bright? }
```

For a histogram the host computes it with `recountBins` over the rows the
highlight keeps, on the same fixed edges as the totals.

## Known limits

- The two charts take the part in two shapes (`VizBar` a list by category,
  `VizHistogram` a field on the bin), because that is how each already takes
  its data. Both reach the same rule.
- The count of unknown marks is in the chart's accessible name only. A
  sighted reader counts the hatched marks. A visible sentence waits for notes
  to get a row of their own in the plot.
- **A total that is not of the number type, through a renderer.**
  `barRenderer` and `histogramRenderer` read a total that is a string, `null`,
  absent, a boolean or an object as 0 before the rule sees it, as they do on
  main, so a row with `count: '4'` is an empty mark there, with no part and
  no words about one. At the charts' own props the same total is "not known".
  Reading it as "not known" through a renderer means changing how the
  renderers read every total, which is its own job. A total that is `NaN` or
  an infinity is a number to them and is "not known" through every door.
- A total the chart cannot size (`NaN`, an infinity, text that is not a
  number) has no height: the mark is said and counted as "not known", its
  words print the value as it came, and no hatch is drawn for it.
- A part that is not a whole number and has more than 12 significant digits
  is written rounded to 12.
- The one lattice gives every mark the same hatch where the chart is drawn at
  its own size, one unit to one pixel (measured in Chromium at device scale 1
  and 2). A chart drawn scaled, its width not that of its `viewBox`, was not
  measured: there no line can be placed on the pixel grid.
- The focus ring over the hatch was measured in Chromium only.
- No screen reader was run. The names and the hidden share elements are
  checked in the markup only.
