# Warnings from a mounted frame

A stock layer reports its existing outside-axis and pointer-crowding sentences. The mounted frame presents one list in declaration order. Each entry names the contributing layer IDs. For example, if two point layers each have one value outside the same bounds, both IDs accompany the original sentence. The frame groups each sentence with its original axis bounds. Different bounds or counts get separate entries. Fractional date bounds are written in milliseconds from the UTC epoch. If different given pairs normalize to the same sentence, each entry also shows its original pair. The count stays in the units the mark reported.

Start with [markWarnings.tsx](markWarnings.tsx) for the handoff from a chart after React commits it. [reports.ts](reports.ts) groups current reports and removes a mark’s entry when it unmounts. [WarningList.tsx](WarningList.tsx) places the list before the drawing, where a narrow panel can wrap the wording. The list and its enclosing area can scroll within the host’s height. The drawing keeps its coordinates and hit targets.

A plain view drawn by its renderer (scatter, line, bar, histogram, box plot) has the same collection, with one layer named by the view's ID ([WarningList.tsx](WarningList.tsx) · `ViewWarnings`). Its wrapper has no role or name of its own, because the chart inside already names itself. In both, the crowded-marks sentence is an entry of the list, so it never covers the marks or axis labels.

## Where the collection is shown

A host chooses with `warningPlacement`. It is accepted by `VizFrame`, `layeredRenderer` and the five single-mark renderers above. It is set once per frame, never per layer, because the layers share one list.

- `'list'` (the default): the list above the plot, as before. A frame's markup is byte-identical to 4.9.0 when the option is absent.
- `'badge'`: a button such as "2 warnings" in the top-right corner, laid over the chart so the plot keeps its full size. It opens the same list over the chart. It follows the WAI-ARIA disclosure pattern ([WarningBadge.tsx](WarningBadge.tsx)): a native button with `aria-expanded` and `aria-controls`. Escape or moving focus out of the badge closes it. While closed, the list is hidden from sight only, so a screen reader still reads every entry.

```tsx
layeredRenderer({ layers: { bars: { kind: 'bar' } }, warningPlacement: 'badge' });
barRenderer({ warningPlacement: 'badge' });
<VizFrame layers={layers} warningPlacement="badge" />
```

There is no option to hide the warnings. A warning says what the picture cannot show or promise, and a view never shows more certainty than the record holds. So a dense dashboard can shrink the warnings to a badge, but cannot remove them. Vega-Lite logs its warnings instead of drawing them in the plot, and Observable Plot marks them with one symbol in the corner. The badge keeps the plot clear in the same way and still shows the warnings on the page.

A standalone chart or a frame rendered to static HTML shows the original mark warnings. When React hydrates the frame, those warnings move to its list. Custom layer render callbacks keep the same arguments. Date-order notes, zero guides and the two-axis caption keep their own presentation. A chart used directly, with no collection above it, cannot place a list outside its own svg. It draws the crowded-marks sentence in its margin note stack: the bar in its top margin, the line on its bottom-left stack. Neither is drawn over the axis labels.
