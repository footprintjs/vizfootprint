import { useMemo } from 'react';
import { layered } from 'vizfootprint/analysis';
import { useViewInteractions } from 'vizfootprint/ui';
import { VizNetwork, autoLayout, boxNode, edgeKinds } from 'vizfootprint/ui/network';
import { edges, nodes, type KitchenProps } from '../kitchen.ts';

const box = boxNode({ width: 80 }); // a box with a name

export default function Example({ view }: KitchenProps) {
  const things = useViewInteractions(view, 'kitchen~things');
  const { selection, onEmit } = useViewInteractions(view, 'kitchen~steps');
  const kinds = useMemo(() => edgeKinds({
    field: 'how',
    looks: { hot: { label: 'Hot' }, cold: { label: 'Cold' }, dry: { label: 'Dry' } },
    emit: onEmit, // the legend can be pressed
  }), [onEmit]);
  return (
    <VizNetwork
      viewId="kitchen"
      keyField="thing"
      ariaLabel="What travels hot, cold or dry"
      nodes={nodes}
      edges={edges}
      layout={autoLayout(layered)}
      directed
      node={box}
      edgeKinds={kinds}
      ends={{ source: 'from', target: 'to' }}
      selection={things.selection}
      edgeSelection={selection}
      onEmit={things.onEmit}
    />
  );
}
