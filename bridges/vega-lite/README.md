# vizfootprint-vega-lite

Check a single-view Vega-Lite spec before drawing it inside a VizFootprint dashboard. In an app with React and React DOM 18 or 19, install the bridge alongside core and UI.

```sh
npm install vizfootprint vizfootprint-ui vizfootprint-vega-lite footprintjs@^15 foottrace@^3.1
```

```js
import { validateVegaLiteSpec } from 'vizfootprint-vega-lite';

const result = validateVegaLiteSpec({
  mark: 'circle',
  params: [{ name: 'brush', select: { type: 'interval', encodings: ['x'] } }],
  encoding: { x: { field: 'price', type: 'quantitative' }, y: { field: 'rating', type: 'quantitative' } },
});
console.log(result.ok);
```

This check runs in Node. The example prints `true`. For a GitHub-only release, [verify the matching archives](https://github.com/footprintjs/vizfootprint/blob/v9.6.0/README.md#install-from-github) and install the bridge archive with core and UI.

- `vegaLiteRenderer(spec, options)` is the bridge.
- `validateVegaLiteSpec(spec)` checks a spec before it is mounted, for example one an agent proposed, and
  answers with each issue that keeps the bridge from drawing it.

The package exports compiled ES modules and TypeScript declarations. A host can check a
spec in Node before mounting a renderer in the browser. From the repository root,
`npm run build:vega-lite` rebuilds the bridge after the core and UI are built.

## Versions and peers

- It carries the core's version and is released with the other three packages.
- Peers: `vizfootprint` and `vizfootprint-ui`, each at `^<version>` of the release it ships in, so npm permits
  the matching versions or later compatible minors ([release scripts](https://github.com/footprintjs/vizfootprint/blob/v9.6.0/scripts/release/README.md)).
- Dependencies: `vega` and `vega-lite` at exact versions, never a range. `src/versionPin.test.ts` fails when
  the installed versions drift from the pin.

Install and release steps are in the [top README](https://github.com/footprintjs/vizfootprint/blob/v9.6.0/README.md#status-and-install).
