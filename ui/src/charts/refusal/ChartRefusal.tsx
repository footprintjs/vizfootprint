import type { JSX } from 'react';
import { LayerWarnings } from '../frameWarnings/markWarnings.js';

/** A chart that cannot be drawn: its sentence in its place, and the same sentence in the warning collection above it. */
export function ChartRefusal({ sentence }: { readonly sentence: string }): JSX.Element {
  return (
    <>
      <LayerWarnings texts={[sentence]} />
      <p className="vzf-chart-refusal">{sentence}</p>
    </>
  );
}
