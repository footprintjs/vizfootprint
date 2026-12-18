# Line positions, gestures and descriptions

Use the existing chart entry to plot a numeric run. The two readings at day 2 share one dot at their mean of 3. A brush from day 1.5 to day 8 keeps those exact bounds.

```tsx
import { VizLine } from 'vizfootprint/ui';

const points = [{ at: 8, value: 12 }, { at: 2, value: 2 }, { at: 2, value: 4 }];
const chart = <VizLine data={points} encoding={{ x: 'day', y: 'reading' }} onEmit={console.log} />;
```

A missing measurement splits a series where its position has no usable value. A log scale also splits it at each excluded position or mean. For example, a log series with readings `[10, 20, 0, 30, 40]` has two separate segments and four endpoint markers with `dots="ends"`. A linear scale includes the zero. Repeated readings at one position share the profiler’s compensated mean. Only finite readings contribute rows or IDs to that mean.

For intraday observations, the default ticks show UTC hours and minutes, adding seconds or milliseconds as needed. Point titles keep the original offset and precision. A timestamp without a zone is read as UTC. Hosts can still supply `formatDate` for a custom display.

```tsx
const readings = [
  { date: '2026-12-17T10:00:00Z', value: 12 },
  { date: '2026-12-17T10:10:00Z', value: 9 },
  { date: '2026-12-17T10:20:00Z', value: 11 },
];
const trend = <VizLine data={readings} onWindow={window => console.log(window)} />;
```

The [window controls](../window/README.md) zoom and pan in integer milliseconds. The brush still selects observed date strings.

[**VizLine**](../VizLine.tsx) owns component state, layout and SVG drawing. It hands the same positions to the marks and the brush. Its internal helpers each answer a separate question.

- [**Geometry**](geometry.ts) chooses a band, numeric run or date run. It places values, groups readings within each series and section, and splits paths at gaps. Each mean keeps its contributing row IDs.
- [**Brush**](brush.ts) maps the plot bounds, current selection and positions to pointer and keyboard gestures. Dates snap to observed dates. A band press or drag uses the cells that produced its labels. The [shared brush](../../primitives/brush.tsx) owns the gesture lifecycle.
- [**Description**](description.ts) reports drawing progress, actions and counts to a mounted chart context. It withholds the visible count when a partial draw, clipping or hidden dots could make it misleading.

[Focused tests](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.0/ui/src/charts/line/line.test.ts) exercise these decisions. For adjacent features, see [line markers](../lineDots/README.md), [legends](../lineLegend/README.md) and [series selection](../lineSelection/README.md).
