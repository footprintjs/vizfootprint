# Inspect a shared x on stock line charts

Create one crosshair for a C2 group and give it to each participating stock line renderer at mount. Pass the admitted rows and the matching frame on each update. A directed link lets its source inspect itself and its direct targets. Add the reverse link to drive from either panel. This transient host configuration is local to the mounted views. Recreate the directed links at mount when reopening a dashboard. Saved dashboard link kinds and selection records keep their existing meanings.

```ts
const group = { id: 'distance', views: ['near', 'far'] };
const crosshair = createLineCrosshair(group, [
  { source: 'near', target: 'far' },
  { source: 'far', target: 'near' },
]);
const handles = new Map(group.views.map(id => [
  id,
  lineRenderer({ selectSeries: true }, { crosshair }).mount(elements.get(id)!, handshakes.get(id)!),
]));
const result = crosshair.update(currentCut, members);
for (const id of group.views) {
  const next = ordinaryRenderStates.get(id)!; // fresh rows and frame for this cut
  handles.get(id)!.update({
    ...next,
    frame: { ...next.frame, ...result.frames[id] },
  });
}
```

Capture each window under the host’s current permission, cursor and table versions as for the [shared scale](../README.md). Call `invalidate()` as soon as the cut retires, including on revocation or replacement, before asynchronous reads. Immediately before publishing, call `update` with the current cut and install the result and its matching rows in all panels together. On failure the controller clears the entire interaction and returns empty overrides. Repaint from the current ordinary frames. A refresh replaces earlier interaction handles even when the cursor text stays the same.

Near and Far can have different widths. Pointer inspection and the **Inspect x** keyboard control snap to the nearest observed numeric x among the source and its declared recipients. A midpoint goes to the smaller x. Arrow keys step between observations. Home and End go to the extremes. Escape dismisses the readout. Pointer exit keeps an active keyboard readout. Existing brush, series selection and re-encoding controls keep their gestures.

The readout names the view, the series when bound, and its value field. Valid rows at the same x in one series report their stock-line mean and row count. A real zero is a value. An explicit null without an observed value reads “value missing”. A complete window with no matching x for that series reads “no observation at this x”. Mixed or uncertain values read “incomplete”. A missing required projection, a stale member or ambiguous series identity clears the group. This option serves separate stock lines with the admitted quantitative linear x. The host supplies the common cut and original row arrays. No cursor movement is recorded.
