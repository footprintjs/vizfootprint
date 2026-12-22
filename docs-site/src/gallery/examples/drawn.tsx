import { layered } from 'vizfootprint/analysis';
import { useViewInteractions } from 'vizfootprint/ui';
import { VizNetwork, autoLayout, type NetworkEdgeMark, type NetworkNodeMark } from 'vizfootprint/ui/network';
import { colourOf } from '../cafe.ts';
import { edges, nodes, type KitchenProps } from '../kitchen.ts';

const DROP = 'M0 -20C9 -8 14 -2 14 5a14 14 0 0 1 -28 0C-14 -2 -9 -8 0 -20z';
const JAR = 'M-15 -13h30v27a5 5 0 0 1 -5 5h-20a5 5 0 0 1 -5 -5zM-11 -20h22v7h-22z';
const MACHINE = 'M-18 -20h36v12h-5v19h5v8h-36v-8h20v-19h-20zM-14 -4h12v9a3 3 0 0 1 -3 3h-6a3 3 0 0 1 -3 -3z';
const CUP = 'M-16 -14h28v18a10 10 0 0 1 -10 10h-8a10 10 0 0 1 -10 -10zM12 -8h4a6 6 0 0 1 0 12h-4';
const SHAPES: Record<string, string> = { Stores: JAR, Bar: MACHINE, Menu: CUP };

// The size first: the layout and the lines ask for it. Then the drawing, around its own middle. The chart does the fading.
const node = {
  shape: { width: 76, height: 66 },
  draw: ({ node: { id, row }, state }: NetworkNodeMark) => (
    <g>
      <path
        transform="translate(0 -8)"
        d={SHAPES[String(row?.area)] ?? DROP}
        fill={row?.area === 'Menu' ? colourOf(id) : '#fff6d1'}
        stroke="currentColor"
        strokeWidth={state.selected ? 4 : 2}
      />
      <text y={27} textAnchor="middle" fontSize={13} fontWeight={state.selected ? 800 : 600} fill="currentColor">{id}</text>
    </g>
  ),
};
// The way of the line comes from the chart, and three corners for its arrow.
const edge = ({ path, arrow = [] }: NetworkEdgeMark) => (
  <g stroke="#b45f06" strokeWidth={3} strokeLinejoin="round">
    <path d={path} fill="none" />
    <polygon points={arrow.map(({ x, y }) => `${x},${y}`).join(' ')} fill="#b45f06" />
  </g>
);

export default function Example({ view }: KitchenProps) {
  const things = useViewInteractions(view, 'kitchen~things');
  return (
    <VizNetwork
      viewId="kitchen"
      keyField="thing"
      ariaLabel="How the drinks are made, as jars, machines and cups"
      nodes={nodes}
      edges={edges}
      node={node}
      edge={edge}
      layout={autoLayout(layered)}
      directed
      ends={{ source: 'from', target: 'to' }}
      selection={things.selection}
      onEmit={things.onEmit}
      height={400}
    />
  );
}
