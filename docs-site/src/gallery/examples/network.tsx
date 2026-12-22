import { colourOf, type ExampleProps } from '../cafe.ts';
import { VizNetwork, useViewInteractions } from 'vizfootprint/ui';

const place = { North: [0, 2], South: [1, 0], East: [2, 2], Bakery: [1, 1.3] } as const;
const nodes = Object.entries(place).map(([id, [x, y]]) => ({ id, x, y }));
const edges = (['North', 'South', 'East'] as const).map((target) => ({
  source: 'Bakery', target, sx: 1, sy: 1.3, tx: place[target][0], ty: place[target][1],
}));

export default function Example({ view }: ExampleProps) {
  const chart = useViewInteractions(view, 'shops');
  return (
    <VizNetwork
      viewId="shops"
      keyField="shop"
      ariaLabel="Who the bakery delivers to"
      showNodeLabels
      nodeRadius={14}
      colorOfNode={({ id }) => colourOf(id)}
      nodes={nodes}
      edges={edges}
      selection={chart.selection}
      onEmit={chart.onEmit}
    />
  );
}
