# Scatter point labels

Use `scatterRenderer({ labelField: 'name' })` to name points from their source rows. The same option works on a point layer and on `<VizScatter labelField="name" data={points} />`, where each datum carries its source `row`. A nonblank string or finite number supplies the caption. Missing or unsupported values supply none.

The overlay tries space to the right of each dot, then the left, inside the plot. When space is tight it gives bright points first choice and keeps row order within each group. Each named dot keeps its full tooltip and accessible name, including when its caption cannot fit. Captions pass pointer input through to the existing brush and follow the dot's dimming.

Start in `index.ts` for the source-cell and selection rules. `layout.ts` reserves space for the dots and captions within one scatter layer. Separate overlays, such as a target band or a second point layer, have their own layout.
