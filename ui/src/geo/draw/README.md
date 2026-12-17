# Draw or type a map filter

Pass `brush={{ layers: ['sites'], predicate: 'intersects', onApply }}`
to `GeoMap` from `vizfootprint/ui/geo`. The controls show the chosen
predicate and target layers. Only **Apply filter** sends a
[spatial request](../spatial/README.md). The host decides whether to
apply it and reports the result. Moving the map alone sends no request.

| Choice | Gesture | Coordinate alternative |
| --- | --- | --- |
| Box | Drag between corners | Minimum pair followed by maximum pair |
| Lasso | Trace the boundary | Vertex pairs in order, such as `0 0, 2 0, 2 3` |
| Radius | Drag from the center to the edge | Center pair followed by distance |
| Filter to view | Use the current plot bounds | Read the bounds before confirming |

Use spaces or commas between decimal numbers. Geographic pairs are
longitude then latitude. A geographic radius measures kilometres to
points only. A planar radius uses source units. The spoke shows the
radius you measured. Lasso samples closer than three SVG units to the
previous vertex are skipped during drawing. The release point is kept.

Choose **Cancel** or press Escape to discard a draft. A change in
camera, dimensions, layers, predicate or revision also discards it.
The sketch surface covers just the plot while a drawing tool is active.
Keyboard and button input work without dragging.

For a custom host, mount `SpatialBrush` immediately after the SVG in the
same positioned container. Match the map's width, height and top left.
Supply its axis-aligned inverse and advance `revision` on any data,
projection, camera or permission change. Omit the control if the map
has no reliable inverse or the plot covers several different insets.
