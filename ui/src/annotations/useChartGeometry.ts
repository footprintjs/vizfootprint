import { screenMapOf, usePlotLocator, type MeasuredSvg } from '../charts/locate/index.js';
import type { LocatePort } from '../contract/locate.js';
import { useFindingReader } from './context.js';
import { placeFinding, unplaced, type FindingGeometry } from './geometry.js';

/** Both readers ask for the currently drawn plot. An ordinary locator needs no annotation state. */
export function useChartGeometry(port: LocatePort | undefined, svg: { readonly current: MeasuredSvg | null }, geometry: () => FindingGeometry): void {
  usePlotLocator(port, svg, geometry);
  useFindingReader(finding => {
    const map = svg.current && screenMapOf(svg.current);
    return map ? placeFinding(finding, geometry(), map) : unplaced();
  });
}
