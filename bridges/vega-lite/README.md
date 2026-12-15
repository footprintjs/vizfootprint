# vizfootprint-vega-lite

The one first-party renderer bridge for [`vizfootprint-ui`](https://github.com/footprintjs/vizfootprint/blob/v9.5.0-beta.0/ui/README.md). It draws a single-view
Vega-Lite spec inside a dashboard as a contract `Renderer`: it answers the handshake, derives its
capabilities from the spec, mirrors the host's data and selection, and sends one interval emission per
completed brush gesture.

- `vegaLiteRenderer(spec, options)` is the bridge.
- `validateVegaLiteSpec(spec)` checks a spec before it is mounted, for example one an agent proposed, and
  answers with each issue that keeps the bridge from drawing it.

The package exports compiled ES modules and TypeScript declarations. A host can check a
spec in Node before mounting a renderer in the browser. From the repository root,
`npm run build:vega-lite` rebuilds the bridge after the core and UI are built.

## Versions and peers

- It carries the core's version and is released with the other three packages.
- Peers: `vizfootprint` and `vizfootprint-ui`, each at `^<version>` of the release it ships in, so npm loads
  that release's core and UI beside it ([release scripts](https://github.com/footprintjs/vizfootprint/blob/v9.5.0-beta.0/scripts/release/README.md)).
- Dependencies: `vega` and `vega-lite` at exact versions, never a range. `src/versionPin.test.ts` fails when
  the installed versions drift from the pin.

Install and release steps are in the [top README](https://github.com/footprintjs/vizfootprint/blob/v9.5.0-beta.0/README.md#status-and-install).
