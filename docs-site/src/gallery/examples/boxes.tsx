import { layered } from 'vizfootprint/analysis';
import { useViewInteractions } from 'vizfootprint/ui';
import { VizNetwork, autoLayout, boxNode } from 'vizfootprint/ui/network';
import { edges, nodes, type KitchenProps } from '../kitchen.ts';

// The columns a box shows, beside its name.
const shows = { subtitle: { field: 'what' }, status: { field: 'state' }, tone: { field: 'health' }, badge: { field: 'left', label: 'what is left' } };
const box = boxNode({ width: 164 });

export default function Example({ view }: KitchenProps) {
  const things = useViewInteractions(view, 'kitchen~things');
  return (
    <VizNetwork
      viewId="kitchen"
      keyField="thing"
      ariaLabel="How the drinks are made, and how each thing is doing"
      height={440}
      nodes={nodes}
      edges={edges}
      node={box}
      nodeChannels={shows}
      layout={autoLayout(layered)}
      directed
      ends={{ source: 'from', target: 'to' }}
      selection={things.selection}
      onEmit={things.onEmit}
    />
  );
}
