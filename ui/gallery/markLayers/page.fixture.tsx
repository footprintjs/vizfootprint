import { useCallback, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import type { ChartEmission } from 'vizfootprint/selection';
import { VizLine, type LinePoint } from '../../src/charts/VizLine.js';
import { VizScatter, type ScatterDatum } from '../../src/charts/VizScatter.js';
import { hoverPort } from '../../src/charts/hover/index.js';
import { evenSlices } from '../../src/charts/markLayers/index.js';

/** Every word the charts said on the hover verb, in order. */
export const said: (readonly string[] | null)[] = [];
export const emissions: ChartEmission[] = [];

/** Past forty points a chart draws in slices of twenty, on the page's own frame scheduler. */
const DRAW = { slices: evenSlices({ whole: 40, size: 20, most: 300 }) };

const lineOf = (points: number): LinePoint[] =>
  ['a', 'b'].flatMap((series, s) => Array.from({ length: points }, (_, at) => ({ at, value: Math.sin(at / 5) + s * 3, series, rowIds: [`${series}${String(at)}`] })));

const scatterOf = (points: number): ScatterDatum[] =>
  Array.from({ length: points }, (_, at) => ({ id: `p${String(at)}`, x: at, y: (at * 7) % 11, rowIds: [`p${String(at)}`] }));

/** A host that shows the hover its charts say: the two halves of the contract's `hover`, closed. */
function Host({ points }: { readonly points: number }): JSX.Element {
  const [hover, setHover] = useState<readonly string[] | null>(null);
  const say = useCallback((keys: readonly string[] | null) => {
    said.push(keys);
    setHover(keys);
  }, []);
  const line = useMemo(() => lineOf(points), [points]);
  const scatter = useMemo(() => scatterOf(points), [points]);
  const port = useMemo(() => hoverPort(hover, say), [hover, say]);
  return (
    <>
      <button type="button" id="before">before the charts</button>
      <VizLine viewId="line" data={line} dateField="at" selectSeries legend={false} encoding={{ x: 'at', y: 'value', color: 'series' }}
        hover={port} onEmit={(emission) => emissions.push(emission)} draw={DRAW} width={520} height={340} />
      <VizScatter viewId="scatter" data={scatter} hover={port} draw={DRAW} width={520} height={340} />
      <button type="button" id="after">after the charts</button>
    </>
  );
}

let root: Root | undefined;

/** Mounts the page with `points` points a series; the first slice is in the document when this returns. */
export function mount(points: number): void {
  root?.unmount();
  said.length = 0;
  emissions.length = 0;
  root = createRoot(document.querySelector('main')!);
  flushSync(() => root!.render(<Host points={points} />));
}
