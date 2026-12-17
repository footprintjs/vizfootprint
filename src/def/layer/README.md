# Layer and frame rules

[shape.ts](shape.ts) validates layer IDs and tables. [surfaces.ts](surfaces.ts) identifies usable layers for both [links](links.ts) and [bindings](binders.ts). The same addresses qualify grains, links and lint findings. See `surfaces.test.ts`.

[frame.ts](frame.ts) checks axis declarations against [resolution.ts](resolution.ts), then checks scale and column compatibility in [scales.ts](scales.ts) and [columns.ts](columns.ts). [gestures.ts](gestures.ts) checks what each chart can emit. None of these steps needs a renderer.

## Which table an action addresses

A network can draw edges beneath nodes while each layer reads a different table. The definition must give every layer a nonempty, unique ID within its view and name a declared table. Reserve `~` for [layer addresses](../layerAddress.ts). The session uses `viewId~layerId` to resolve the table for an action.

Apply the ordinary checks for `channels` and `initial` against each layer's own columns. A successful build freezes the layers and checks the actual provider columns. A view without layers keeps the ordinary single-table path.

Run `../layers.def.test.ts` and `../layerAddress.test.ts`.
