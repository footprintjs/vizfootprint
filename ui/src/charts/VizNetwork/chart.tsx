import type { JSX } from 'react';
import { ClassicNetwork } from './classic.js';
import { PicturedNetwork, Refused } from './pictured.js';
import type { VizNetworkProps } from './types.js';

/**
 * THE ONE PLACE THAT PICKS THE DRAWING. A network that uses any new part (a declared direction, edges that can be
 * pressed, a drawing of your own, kinds of edges, labels on focus, a layout) is drawn from the picture and is one tab stop.
 * Every other one is the classic chart.
 */
export function VizNetwork(props: VizNetworkProps): JSX.Element {
  const { directed, edgePress, node, edge, edgeKinds, edgeLabelsOnFocus, layout, maps } = props;
  // JavaScript may hand in the state of `networkInside`, which draws nothing
  if (maps) return maps.drawing ? <maps.drawing.Chart {...props} maps={maps} /> : <Refused viewId={props.viewId} why="its maps are the state of networkMaps(session, view, { views })" />;
  return directed || edgePress || node || edge || edgeKinds || edgeLabelsOnFocus || layout ? <PicturedNetwork {...props} /> : <ClassicNetwork {...props} />;
}
