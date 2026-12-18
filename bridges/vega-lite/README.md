# VizFootprint Vega-Lite bridge

Check a single-view Vega-Lite spec before drawing it inside a VizFootprint dashboard. In an app with React and React DOM 18 or 19, install VizFootprint and the two optional rendering engines.

```sh
npm install https://github.com/footprintjs/vizfootprint/releases/download/v11.0.0/vizfootprint-11.0.0.tgz vega@^6.2.0 vega-lite@^6.4.3
```

```js
import { validateVegaLiteSpec } from 'vizfootprint/vega-lite';

const result = validateVegaLiteSpec({
  mark: 'circle',
  params: [{ name: 'brush', select: { type: 'interval', encodings: ['x'] } }],
  encoding: { x: { field: 'price', type: 'quantitative' }, y: { field: 'rating', type: 'quantitative' } },
});
console.log(result.ok);
```

This check runs in Node. The example prints `true`. For a GitHub-only release, [use the single archive](../../README.md#install-from-github) and install the same Vega peers.

- `vegaLiteRenderer(spec, options)` is the bridge.
- `validateVegaLiteSpec(spec)` checks a spec before it is mounted, for example one an agent proposed, and
  answers with each issue that keeps the bridge from drawing it.

The package exports compiled ES modules and TypeScript declarations. A host can check a
spec in Node before mounting a renderer in the browser. From the repository root,
`npm run build:vega-lite` rebuilds the bridge after the core and UI are built.

## Versions and peers

Only projects using this bridge need `vega` and `vega-lite`. The private bridge tests pin the minimum pair, Vega 6.2.0 and Vega-Lite 6.4.3. The installed example also checks the current pair. Use matching releases within both ranges. For example, Vega-Lite 6.5.0 needs Vega 6.4.0 or newer in major 6. Load the bridge on demand with `await import('vizfootprint/vega-lite')`.

Install and release steps are in the [top README](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.0/README.md#status-and-install).
