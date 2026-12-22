import type { JSX } from 'react';
import { ClassicNetwork } from './classic.js';
import { PicturedNetwork } from './pictured.js';
import type { VizNetworkProps } from './types.js';

/**
 * THE ONE PLACE THAT PICKS THE DRAWING. A network that uses any new part (a declared direction, edges that can be
 * pressed, a drawing of your own, labels on focus) is drawn from the picture and is one tab stop. Every other one is
 * the classic chart.
 */
export function VizNetwork(props: VizNetworkProps): JSX.Element {
  const { directed, edgePress, node, edge, edgeLabelsOnFocus } = props;
  return directed || edgePress || node || edge || edgeLabelsOnFocus ? <PicturedNetwork {...props} /> : <ClassicNetwork {...props} />;
}
