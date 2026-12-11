# Recorded findings on a chart

The session supplies active findings for one view at its current history cursor. The
host passes them to the stock renderer through `RenderState.annotations`. One add
commit names one finding. The optional `removeAnnotation(id)` callback connects
the separate remove button to the person's session. The graphic itself is transparent
to pointer events.

The overlay asks each mounted chart for its committed geometry. A line uses the
position of the named field on its axis. A band uses the span between its ends.
A finding addressed to a layer reads that layer’s table and is painted only in that layer. Marks are outlined where they are drawn. A value matches a typed cell. A row
ID matches the identity actually represented by a mark. When supplying rows,
use the same key as the session, or supply the positional IDs from `viewQuery`
through the renderer’s ID field. Aggregated marks can carry their member IDs.

Each entry shows “Agent” and the full label. The list identifies an unavailable
placement and a partially placed list of row IDs. A map or network has no numeric
data axis. A field that was re-encoded, a mark outside the current plot, or a
table row scrolled off screen may also have no placement. Scrolling and updating
the chart remeasure its current geometry.
