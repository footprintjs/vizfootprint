import { layered } from 'vizfootprint/analysis';
import { selfSelectedNeighbourhood, selfSelectedSet, useViewInteractions, walkEmission } from 'vizfootprint/ui';
import { VizNetwork, autoLayout, boxNode } from 'vizfootprint/ui/network';
import { orders } from '../cafe.ts';
import { edges, nodes, ordersWith, type KitchenProps } from '../kitchen.ts';

const box = boxNode({ width: 80 });

export default function Example({ view }: KitchenProps) {
  const things = useViewInteractions(view, 'kitchen~things');
  const steps = useViewInteractions(view, 'kitchen~steps');
  const about = String(selfSelectedSet(things.selection).values.at(-1) ?? 'Milk'); // the last box picked
  const ask = (derivation: 'upstream' | 'downstream') => () => void steps.onEmit(walkEmission('from', about, { derivation }));

  // The answer is in the record, whoever asked: a person or an agent.
  const found = selfSelectedNeighbourhood(steps.selection);
  const others = found?.ids.filter((id) => id !== found.seed) ?? [];
  return (
    <>
      <VizNetwork
        viewId="kitchen"
        keyField="thing"
        ariaLabel="How the drinks are made"
        nodes={nodes}
        edges={edges}
        node={box}
        layout={autoLayout(layered)}
        directed
        ends={{ source: 'from', target: 'to' }}
        selection={things.selection}
        edgeSelection={steps.selection}
        onEmit={things.onEmit}
      />
      <p className="example-control">
        <button type="button" onClick={ask('downstream')}>What does {about} reach?</button>
        <button type="button" onClick={ask('upstream')}>What leads to {about}?</button>
      </p>
      <p className="example-note" role="status">
        {!found ? 'Press a box, then ask about it.' : `${found.seed}: ${others.join(', ') || 'nothing'}.`}
        {found?.derivation === 'downstream' && ` ${ordersWith(found.ids)} of the ${orders.length} orders need it.`}
      </p>
    </>
  );
}
