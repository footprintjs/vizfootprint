# legend — the legend drawn inside a chart's own SVG

One job: tell a person which colour is which group, how many rows each group
holds, and how many of them a selection keeps; and, where the host allows it,
let them pick a group by pressing its entry.

Which keys use which part:

| key | `layout.ts` | `LegendBand.tsx` | `counts.ts` / `words.ts` |
|---|---|---|---|
| the scatter's colour groups (`VizScatter`) | yes | yes | yes |
| the line's series key inside its own SVG (`VizLine`) | yes | yes | no: names only, no counts |
| the network's kinds of edges ([`../edgeKinds`](../edgeKinds/README.md)) | yes | yes, with a stroke for a swatch, and it grows with the text scale | the bound only: it writes its own sentence on a shared line |
| the grouped bar's and overlaid histogram's key (`../groups/GroupKey.tsx`) | yes | no: it draws its own entries | no |
| a frame's keys beside the plot (`../lineLegend` · `FrameKeys`) | no: an HTML list of its own | no | no |

| file | owns |
|---|---|
| `layout.ts` | the entries laid out in rows that fit the plot's width (`layoutLegend`), and an entry's pressable box (`entryBox`), one owner for the drawn box and the box the locate port answers |
| `counts.ts` | the count: each group of the marks a chart draws, in the order its first mark is drawn, its rows, and the part a selection made elsewhere keeps; the bound (`countGroups`, `legendLimit`) |
| `words.ts` | every word: `East · 3 of 12`, the accessible names, the last entry's, and a colour two groups share |
| `LegendBand.tsx` | the drawing, the press and the keyboard |
| `index.ts` | the one door the charts import |

## Example

```tsx
<VizScatter data={points} colorField="team" colorOf={teamColour} />
// East · 3   West · 2   North · 1

<VizScatter data={points} colorField="team" colorOf={teamColour} selection={selection} selectGroups onEmit={emit} />
// East · 0 of 3   West · 1 of 2   North · 0 of 1      (each entry a toggle button)

scatterRenderer({ selectGroups: true, legendLimit: 10 });
```

## The rules

- **Counts come from the marks the chart paints.** The chart hands over each
  mark it paints and nothing else, asked by the rule it paints by (the
  scatter's `paints`, `placeable` on each axis), so there is no second counting
  rule: a point a logarithm leaves out, or one whose x or y is `NaN` or an
  infinity, is not counted. A scatter counts points (`1 point`, `2 points`); in
  a view each point is one row.
  A window (`../window`) changes no count: a point outside it is painted and
  clipped at the plot's edge, not left out, so the counts stay those of the
  data the chart shows under its own selection state.
- **A point with no group is a group of its own.** Where any point has a
  group, the points without one are an entry named as a bar names a missing
  cell (`slotName`: `undefined`, or `null` from a row whose colour cell is
  null), wearing the fill those points wear, counted like the others, and
  pressed as the bar for that cell is pressed (it lands the name).
- **Under a selection made elsewhere an entry says `n of m`**, in the
  highlighted part's own words (`../share`): `3 of 12` on the entry, `select
  East (3 of 12 points highlighted)` as its name, the bar's pattern. A group
  with rows and none kept says `0 of m`; it is not hidden. A mark the chart
  cannot judge (a point with no source row) makes its group's part not known,
  `? of m`, never kept. The view's own clause, a mirror and a navigate edge dim
  nothing, so they bring no part (`selectedElsewhere`, beside `brightPredicate`).
- **The legend keeps its place.** Entries are laid out by their longest count
  (`m of m`), so the plot does not move when a selection arrives or leaves.
- **A colour two groups share is said, not hidden**: a chart given fewer
  colours than groups, or none at all, says `East and West share one colour`
  (or `all 3 groups share one colour`) under its entries and in its accessible
  name. A group cut into the last entry is counted, not named, unless every
  group of its colour was cut: then the first of them is named (`d and 1 more
  share one colour`), so two colours never read as one sentence.
- **Many groups are cut at a stated bound.** Past `legendLimit` entries (default
  30) the first `legendLimit - 1` groups keep their entries and the rest share
  one last entry, `and 4 more · 37`, which says how many rows those groups hold
  (and, under a selection, how many are kept). A host changes the bound with
  `legendLimit` on `<VizScatter>` or `scatterRenderer`; any value that is not a
  whole number of at least 1 is the default.
- **A press is the act a press on that category's bar makes.** With
  `selectGroups` (and `onEmit` and a colour field), an entry is a toggle button:
  a press lands a `select` of the group's value on the colour field through the
  chart's own selection path (`clickEmission`, the value by `slotPress`, the one
  owner, so a group drawn from the number `7` lands `7`); a press on the
  selected entry clears it, and a member of the view's own exclude-set says
  `— excluded` and leaves the set when pressed. A group whose name stands for
  two values (`7` and `"7"`) lands nothing and says why. The last entry takes
  no press; in a pressable legend it is a named image (`role="img"`, `and 2
  more groups (5 points)`), not a button. Without `selectGroups` the legend
  counts and takes no press, and the scatter renderer's hello is unchanged.
  With it the hello declares `point` for the mount: the hello is fixed before
  any state, so it cannot know whether a colour field will be bound; a state
  with none draws no legend and lands no `point` (law 13, as the line's hello).
- **The keyboard.** The pressable entries are one stop in the tab order (the
  WAI-ARIA toolbar pattern, `role="toolbar"` with `aria-orientation`, and its
  roving `tabindex`, `../../primitives/rovingFocus.ts`, as the table's rows):
  Left and Right move, Home and End go to the ends, Enter and Space press. A
  legend that takes no press is a list (`role="list"`) whose items carry their
  counts; the line's legend with no press is hidden from assistive technology,
  because each series' marks already say their names.
- **Where it is on screen.** A chart whose legend takes a press answers the
  locate port's `{ kind: 'mark', mark: { by: 'category', category, field? } }`
  for its colour field with the entry's own box (`../locate`). A group cut into
  the last entry is `not-drawn`; a question naming another field is
  `other-field`; a legend that takes no press is no place (`not-answered`),
  because a place is where a press acts.
- **Which column it names.** The band carries `data-vzf="legend"`, and, given
  `field` (the scatter's colour field, the line's series field),
  `data-field="<field>"`: the hook a pointer shows a look at that whole column
  on (`../../pointer`, `looksAt`). With no `field` it names no column.

## Which charts

- **scatter**: drawn when the points hold two or more groups and the chart
  draws its own axes (`legend={true}` for one group or inside a frame,
  `legend={false}` never). A point layer of a frame draws none in its own box:
  it would move its plot off the frame's.
- **line**: its series key is this band (names only, no counts). Its points do
  not carry their source rows, so a selection made elsewhere on another field
  cannot be counted per row there.
- **not drawn here**: a grouped bar or an overlaid histogram (`group` channel)
  keeps its own key (`../groups/GroupKey.tsx`, on `layout.ts`): its press selects
  the category, not the group, so a legend press there would be a different act.

## Why it is built this way

- **The convention.** The bound is Vega's `symbolLimit` (default 30, kept by
  Vega-Lite): past it Vega keeps `symbolLimit - 1` entries and one last entry
  `…N entries`; here the last entry also says how many rows the cut groups
  hold, because a count is the point of this legend. Pressing a legend entry to
  select its group is Vega-Lite's legend binding (`bind: 'legend'` on a point
  selection over the colour field) and ECharts' `legendselectchanged`; here it
  lands the same act a bar press lands.
- **One band inside a chart's SVG.** The line's key was the only legend drawn
  inside a chart; it became this band, so the scatter and the line lay out,
  press and are reached by keyboard the same way. The grouped bar's key shares
  only the layout, and a frame's keys are their own HTML list (the table
  above); folding them in is not done here.
