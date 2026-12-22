import { useState } from 'react';
import { grid, layered, type NetworkLayout } from 'vizfootprint/analysis';
import { useViewInteractions } from 'vizfootprint/ui';
import { VizNetwork, autoLayout, boxNode } from 'vizfootprint/ui/network';
import { edges, nodes, type KitchenProps } from '../kitchen.ts';

// One of your own is a name and a function: a place for each node, y downward.
const ring: NetworkLayout = {
  name: 'ring',
  place: ({ nodes }) => nodes.map((_, i) => {
    const turn = (i / nodes.length) * 2 * Math.PI;
    return { x: 220 * Math.sin(turn), y: -120 * Math.cos(turn) };
  }),
};
const LAYOUTS = { 'From top to bottom': layered, 'In rows': grid, 'In a ring': ring };
type Name = keyof typeof LAYOUTS;
const box = boxNode({ width: 80 });

export default function Example({ view }: KitchenProps) {
  const things = useViewInteractions(view, 'kitchen~things');
  const [name, choose] = useState<Name>('From top to bottom');
  return (
    <>
      <VizNetwork
        viewId="kitchen"
        keyField="thing"
        ariaLabel="How the drinks are made"
        nodes={nodes}
        edges={edges}
        layout={autoLayout(LAYOUTS[name])}
        directed
        node={box}
        ends={{ source: 'from', target: 'to' }}
        selection={things.selection}
        onEmit={things.onEmit}
      />
      <p className="example-control">
        {(Object.keys(LAYOUTS) as Name[]).map((one) => (
          <label key={one}>
            <input type="radio" name="layout" checked={one === name} onChange={() => choose(one)} /> {one}
          </label>
        ))}
      </p>
    </>
  );
}
