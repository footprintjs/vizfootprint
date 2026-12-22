# Renderer adapters

[react.tsx](react.tsx) owns mounting and disposal. [view.tsx](view.tsx) applies the single-view rules. [layers.tsx](layers.tsx) resolves a shared frame and honors each layer's selection. [marks.ts](marks.ts) delegates to existing mark adapters.

[Network data](networkData.ts) translates rows and coordinates before React draws the network. The Node test in `networkData.test.ts` checks identity and field binding. Keep similar data preparation independent of React when adding a renderer.

## Bridge responsibilities

`reactRenderer` mounts a React root and returns the version, supported operations and `transforms: []`. Prepare rows and any required aggregation in the host. For example, a bar renderer expects a count per category. Use the same mark adapter for a standalone chart and its layer in `VizFrame` so fields and defaults resolve identically.

The renderer calls `flushSync` on update so imperative hosts can inspect the resulting DOM. If a React effect initiates an update, defer that push until React has finished rendering. Apply `RenderState.theme` as CSS variables on the wrapper.

## Capabilities belong to the mounted adapter

A gesture emits data through `emit`. Axis changes use `reencodeRequest` so the host can present the picker. A header change uses `onArrange`. Advertise only what that configured mount can deliver, including highlight support and any navigation axes. Hover is transient and can travel in both directions without adding a commit.

`networkRenderer` takes `edgeKeyField`, `node`, `edge`, `kinds`, `edgeLabels` and `layout` beside `keyField`. All six are experimental, and [the chart's guide](../../charts/VizNetwork/README.md) shows them. The direction comes from `RenderLayer.ends`, read by `endsOf` alone. With a `layout` no layer needs a position, and `layersToPlace` finds the edges by the ends they bind or declare. `nodeChannelsOf` names the columns a node says more with. [Network kinds](networkKinds.ts) reads the `kind` and `label` channels of the edges layer. Without them the two options do nothing.

Network gestures address layers on two tables. Verify those addresses separately from the view-level gesture checks. Run `../conformance.test.tsx` and `../layers/conformance/firstParty.test.tsx`.
