# Prepare an index for repeated spatial queries

`preparePointIndex(points, { executor, key, signal })` snapshots projected x and y centers and builds the entire k-d tree. The optional worker receives a numeric copy. On return, nearest, box, radius and lasso are synchronous and use the [same geometry rules](../../interaction/README.md) as the ordinary point index. Ties and result positions refer to the captured input order.

Sliced execution pauses between groups of partitions. A single split and initial coordinate capture still run synchronously. The host checks the returned permutation and verifies that each box contains its descendants.

Keep the matching row keys locally. Replace the index when the visible data or projection changes. For one tap use `createPointIndex` instead to avoid an eager build.

[Runnable example](../../../examples/execution.mjs) · [Queue and budgets](../README.md)
