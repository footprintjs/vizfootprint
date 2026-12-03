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
| `index.ts` | the one door charts import, and `highlightedParts`, the three together |

## Why it is built this way

A count is a claim. A part drawn or said from a number the chart could not
read is a wrong claim that looks exactly like a right one, so the rule never
repairs an input: it does not clamp, it does not read "missing" as zero, and it
does not fall back to an ordinary bar while its neighbours show parts.

## The rule (`rule.ts`)

- A chart is **live** when at least one of its marks carries a highlighted
  count (present and not `null`). Not live means the chart is drawn exactly as
  it is without the input.
- On a live chart each mark is **known** (a finite number from 0 to the total,
  inclusive; 0 is known, and so is a fraction) or **unknown** (absent on this
  mark, a string, a boolean, `NaN`, an infinity, a negative number, or more
  than the total).
- A mark whose total is 0, or not a number, has no part and no part words. It
  is drawn as it is without a highlight, and still counts as one of the chart's
  marks in "for 1 of 3 bars".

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
**not drawn**: each unknown mark already shows `? of T` and a dashed outline,
and a chart has no row of its own for a note (its note line is the line of the
tallest mark's label, so a sentence there prints over that label).

Numbers are printed without a float tail (`0.1 + 0.2` is `0.3`). **Fit** uses
the charts' one width rule (`../tickFit.ts · fitsBand`): when every `N of T`
fits its own mark's width, each is drawn; otherwise every mark keeps its total
alone, exactly as the chart draws it without a highlight. A highlight never
removes a label; the full sentence always stays in the name and the tooltip.

## The look (`ShareMark.tsx`)

- The **total** stays as context: the mark's own colour at 20% strength, in a
  1px outline of the same colour.
- The **known part** is solid, in the full colour, the same width, standing on
  the same baseline and the same scale. It ends at a 1px **level line** in the
  theme's ink. A part above zero is at least 1px tall and never taller than its
  total.
- An **unknown** part has a dashed outline and no solid part.
- Paint order: context, solid part, level line, then the chart's own mark with
  no fill, so its selection outline is on top and it remains the single
  pointer and keyboard target. The share's elements take no pointer and are
  hidden from the accessibility tree; the mark's name carries the words.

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
installed and was not read. The **level line** and the **dashed unknown**
are this library's own additions, for the reasons below.

**What the colours are measured to do** (`contrast.test.ts`, over 5,000
colours, on the page and both panel grounds of the light and the dark theme):

- Where the solid part ends is visible at 3:1 for every colour: by the
  difference between the solid and the muted fill, or else by the level line.
  Fill alone is under 3:1 for more than three colours in ten (a pale yellow on
  white is under 1.5:1), and an outline in the mark's own colour cannot help,
  because it has no contrast against the solid part. That is why the line is
  ink.
- The muted fill of the total never reaches 3:1 against the page, so the
  total's shape rests on its outline. For the default brand the outline reaches
  3:1 on every ground of both themes.
- **Not claimed:** a colour that is itself faint on the page (a pale yellow on
  white, 1.4:1) has an equally faint outline, solid or dashed. Its ordinary
  bar is as faint. For such a colour the unknown state is carried by the `?`
  label and the mark's name, not by the dashes.
- **A host colour that equals the page** (a near-black bar on the dark theme):
  an unknown mark in that colour has no visible shape at all. The host sees
  its `? of 30` label standing over an empty slot, because the muted fill and
  the dashed outline are both in the mark's colour. A known part there still
  shows its ink level line. The colour is the host's choice (`colorOf`), and
  the plain bar in that colour is just as invisible without a highlight. The
  library does not swap a host's colour for another: the dashes stay in the
  mark's colour, because an ink dashed outline is what an excluded bar wears,
  and the chart cannot measure a colour it is given as a CSS variable.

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
// first bin: "1 of 4". Second bin: "? of 6", dashed, and the chart says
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
  sighted reader counts the `?` labels. A visible sentence waits for notes to
  get a row of their own in the plot.
- No screen reader was run. The names and the hidden share elements are
  checked in the markup only.
