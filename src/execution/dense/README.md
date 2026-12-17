# Dense projection kernel

For a chart, use [the dense UI entry](../../../ui/src/dense/README.md#preparing-a-plot-asynchronously). Use `runDense` from `vizfootprint/execution/dense` to run the same numeric operation inside a host-managed executor. The function is synchronous and imports no renderer. The executor decides where to run it.

`DenseInput.xy` is a disposable interleaved `Float64Array` of x and y values in source order. Every x is finite. Nonfinite y values break line runs and are omitted in scatter plots. `options` supplies integer drawing dimensions, kind, sampling and target budget, plus an optional inclusive pair of line bounds `left` and `right`.

The result holds projected centers in `xy`, source positions in `ordinals`, and the first displayed position of each run in `starts`. Read typed array lengths directly because unused backing capacity can remain after reduction. The independent buffers can all be transferred. Each triple in `buckets` gives a displayed position and the offset and length of its source positions in `members`. Marks from the same reduced bucket share a slice. A mark absent from the triples represents its own source position.

Keep source IDs, the snapshot and its authorization in the caller. The result contains positions relative to that single input. Never apply it to a different snapshot, even when versions coincide.

## Cooperative execution

`denseSteps(input)` returns a generator for the sliced executor. It yields during numeric row preparation and between phases. Unordered lines use stable sorts of at most 16,384 rows and merge adjacent runs left-first on ties. Pauses preserve source order, gaps and bucket membership. The inline and worker paths use a single native sort when ordering is needed.

Cancellation takes effect between steps. Windowing, each individual sort, reduction and projection still run synchronously within their steps. Caller-side snapshot capture and the final construction of the interactive plot also run on the calling thread. Use a worker when those compute steps are too long for the page.
