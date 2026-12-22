import { layered } from 'vizfootprint/analysis';
import { useViewInteractions } from 'vizfootprint/ui';
import { VizNetwork, autoLayout, boxNode } from 'vizfootprint/ui/network';
import { edges, nodes, type KitchenProps } from '../kitchen.ts';

const box = boxNode({ width: 80 }); // a box with a name

export default function Example({ view }: KitchenProps) {
  const things = useViewInteractions(view, 'kitchen~things');
  const steps = useViewInteractions(view, 'kitchen~steps');
  return (
    <VizNetwork
      viewId="kitchen"
      keyField="thing"
      ariaLabel="How the drinks are made"
      nodes={nodes}
      edges={edges}
      layout={autoLayout(layered)} // the chart finds the places
      directed
      node={box}
      edgePress={{ field: 'step', emit: steps.onEmit }}
      edgeLabelsOnFocus
      ends={{ source: 'from', target: 'to' }}
      selection={things.selection}
      edgeSelection={steps.selection}
      onEmit={things.onEmit}
    />
  );
}
