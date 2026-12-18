# Prepare an index for repeated spatial queries

`preparePointIndex(points, { executor, key, signal })` snapshots projected x and y
centers. Once it resolves, nearest, box, radius and lasso are synchronous and
local. Positions refer to the captured input order. Keep the corresponding row
keys in your app. Replace the index when the visible data or projection changes.

The executor uses the [same rule](../../interaction/search/README.md) as
`createPointIndex`. Below 512 points the index scans. At 512 or more it reads
a fully built k-d tree. Broad regions can use a source-order scan even on a prepared tree. The direct automatic index expands branches on demand. A small job still goes through the executor so a newer
request under the same key can supersede a pending build.

The worker receives only numeric coordinates. The host checks source positions
and verifies that every tree box contains its descendants. Sliced execution
pauses between groups of partitions. A single split and initial coordinate
capture still run synchronously. For one query on a large picture, compare
`createPointIndex(points, { strategy: 'scan' })` to skip tree construction.

[Runnable example](../../../examples/execution.mjs) · [Queue and budgets](../README.md)
