# Renderer adapters

[react.tsx](react.tsx) owns mounting and disposal. [view.tsx](view.tsx) applies the single-view rules. [layers.tsx](layers.tsx) resolves a shared frame and honors each layer's selection. [marks.ts](marks.ts) delegates to existing mark adapters.

[Network data](networkData.ts) translates rows and coordinates before React draws the network. The Node test in `networkData.test.ts` checks identity and field binding. Keep similar data preparation independent of React when adding a renderer.
