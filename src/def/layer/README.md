# Layer and frame rules

[shape.ts](shape.ts) validates layer IDs and tables. [surfaces.ts](surfaces.ts) identifies usable layers for both [links](links.ts) and [bindings](binders.ts). The same addresses qualify grains, links and lint findings. See `surfaces.test.ts`.

[frame.ts](frame.ts) checks axis declarations against [resolution.ts](resolution.ts), then checks scale and column compatibility in [scales.ts](scales.ts) and [columns.ts](columns.ts). [gestures.ts](gestures.ts) checks what each chart can emit. None of these steps needs a renderer.
