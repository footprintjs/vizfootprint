# Warnings from a mounted frame

A stock layer reports every notice it would otherwise draw: values outside an axis's given span, marks a pointer cannot separate, values a logarithmic axis cannot place, and a zero guide refused in words. The mounted frame presents one list in declaration order. Each entry names the contributing layer IDs. For example, if two point layers each have one value outside the same bounds, both IDs accompany the original sentence. The frame groups each sentence with its original axis bounds. Different bounds or counts get separate entries. Fractional date bounds are written in milliseconds from the UTC epoch. If different given pairs normalize to the same sentence, each entry also shows its original pair. The count stays in the units the mark reported.

Start with [markWarnings.tsx](markWarnings.tsx) for the handoff from a chart after React commits it. [reports.ts](reports.ts) groups current reports and removes a mark’s entry when it unmounts. [WarningList.tsx](WarningList.tsx) places the list before the drawing, where a narrow panel can wrap the wording. The list and its enclosing area can scroll within the host’s height. The drawing keeps its coordinates and hit targets.

The frame's own zero-guide refusal, for its merged guide, is an entry too. It comes first and names no layer (`reports.ts` · `warningsInOrder`, its `own` notes).

A plain view drawn by its renderer (scatter, line, bar, histogram, box plot) has the same collection, with one layer named by the view's ID ([WarningList.tsx](WarningList.tsx) · `ViewWarnings`). The warnings are a sibling rendered BEFORE the chart, never a parent around it, so the chart keeps one place in the tree in every state. A view that gains or loses its first warning re-renders its chart and never remounts it, so focus, a brush and an open picker survive (`noRemount.test.tsx`; a frame's plot keeps its place the same way). The sibling has no role or name, because the chart inside already names itself. It is added only when there is an entry, so a view with no warning renders the same markup as 4.9.0 (`quietMarkup.test.tsx` pins a hash per renderer). As a list, the sibling is a box whose height comes from a rule: `listRoom` in [MarginNotes.tsx](MarginNotes.tsx), the one owner beside `noteRoom`. The box has one line per entry plus the list's padding, at most a third of the view, which is the bound a frame's list has had since 4.3.0. An entry that wraps scrolls inside the box, and the list is focusable, so nothing is out of reach. The view stays inside the size its host gave it: the chart is drawn `height − listRoom(entries, height)` tall, by changing its size prop, never its place in the tree. Nothing is measured, so static HTML, jsdom and a browser give the same heights. The size cannot go stale when a font loads or the page is zoomed (`sizeKept.test.tsx`; a test pins the rule's numbers to the stylesheet's type, line height and padding). A frame does not use this rule. Its list is capped by the stylesheet at a third of the frame's box, and the box scrolls, as it has since 4.3.0. As a badge, the sibling is a zero-height anchor at the chart's top-left corner, and the view takes no extra room.

[everyNotice.test.tsx](everyNotice.test.tsx) lists every notice a chart draws and where each one goes. Four kinds of words stay outside the collection, each because it already has its own place and model:

- the date-order band: a caveat about how text dates were ordered, drawn in its own reserved band above the plot. The date-order model sizes that band, shortens its words and refuses a chart too small for it;
- the two-axis caption, which says which scale is which;
- a declared y reference's label and status, drawn with the mark the host declared;
- the map and heatmap legends' "no … under the current selection", which is the legend's own state.

## Where the collection is shown

A host chooses with `warningPlacement`. It is accepted by `VizFrame`, `layeredRenderer` and the five single-mark renderers above. It is set once per frame, never per layer, because the layers share one list.

- `'list'` (the default): the list above the plot, as before. With the option absent, a frame whose warnings are outside-span or crowded sentences has the same markup as 4.9.0. The logarithm and zero-guide sentences are new entries.
- `'badge'`: a button such as "2 warnings" in the top-right corner of the plot rectangle, laid over the chart so the plot keeps its full size. It opens the same list over the plot. The badge stays inside the plot rectangle, so it may cover marks but never an axis label, including a right axis in a two-axis frame (`badgePosition.test.tsx`). It follows the WAI-ARIA disclosure pattern ([WarningBadge.tsx](WarningBadge.tsx)): a native button with `aria-expanded` and `aria-controls`. Escape, a press outside the badge, or moving focus out of it closes it. A press is listened for on the document because a press does not move focus in every browser. While closed, the list is hidden from sight only, by its own rule (`.vzf-warning-closed`), so a screen reader still reads every entry.

Any other value is treated as `'list'`. This is the rule the renderer options already follow for a bad enum value: `brushAxis` checks only for `'y'`, and anything else gets the default. `warningPlacement` checks only for `'badge'`.

```tsx
layeredRenderer({ layers: { bars: { kind: 'bar' } }, warningPlacement: 'badge' });
barRenderer({ warningPlacement: 'badge' });
<VizFrame layers={layers} warningPlacement="badge" />
```

There is no option to hide the warnings. A warning says what the picture cannot show or promise, and a view never shows more certainty than the record holds. So a dense dashboard can shrink the warnings to a badge, but cannot remove them. Vega-Lite logs its warnings instead of drawing them in the plot, and Observable Plot marks them with one symbol in the corner. The badge keeps the plot clear in the same way and still shows the warnings on the page.

A chart used directly, with no collection above it, cannot place a list outside its own svg. It draws its notes in one left-aligned stack in its top margin ([MarginNotes.tsx](MarginNotes.tsx)), never inside the plot and never over an axis label. With more than one line, the top margin grows by the extra lines. The chart decides its notes from its data and the spans it was given, never from a pixel, before it lays out its plot. `noteRoom` is the one owner of the room they take, and every chart asks it. So the first render, including static HTML, already has every line above the plot (`staticMarginNotes.test.tsx`). A refused zero guide is decided the same way (`zeroGuideRefusals`, beside `zeroGuideFor`, which places the guide once the scale exists). A frame rendered to static HTML shows its layers' notes in their own margins and its own refusal in its margin. When React hydrates the frame, those notes move to its list. Custom layer render callbacks keep the same arguments.
