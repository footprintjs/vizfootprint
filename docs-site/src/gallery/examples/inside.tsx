import { useEffect, useState, useSyncExternalStore } from 'react';
import { layered } from 'vizfootprint/analysis';
import { VizBar, useViewInteractions } from 'vizfootprint/ui';
import { VizNetwork, autoLayout, boxNode, networkMaps, type NetworkMaps } from 'vizfootprint/ui/network';
import { careBy, edges, nodes, type KitchenProps } from '../kitchen.ts';

const box = boxNode({ width: 150 });

export default function Example({ view, session }: KitchenProps) {
  // The table says what is inside what: `levels: ['area', 'corner']`. The pick says which map is open.
  const [maps, setMaps] = useState<NetworkMaps>();
  useEffect(() => {
    const made = networkMaps(session, view, { views: { nodes: 'kitchen~things', edges: 'kitchen~steps' } });
    setMaps(made);
    return () => made.dispose();
  }, [session, view]);
  return maps ? <Kitchen view={view} maps={maps} /> : null;
}

function Kitchen({ view, maps }: { view: KitchenProps['view']; maps: NetworkMaps }) {
  const open = useSyncExternalStore(maps.subscribe, maps.getState);
  const things = useViewInteractions(view, 'kitchen~things');
  const steps = useViewInteractions(view, 'kitchen~steps');
  const care = useViewInteractions(view, 'care~jobs');
  return (
    <div className="map-and-chart">
      <VizNetwork
        viewId="kitchen"
        keyField="thing"
        ariaLabel="The café, from its rooms to its things"
        width={760}
        height={450}
        nodes={nodes}
        edges={edges}
        maps={open}
        node={box}
        nodeChannels={{ status: { field: 'state' }, tone: { field: 'health' } }}
        layout={autoLayout(layered)}
        directed
        ends={{ source: 'from', target: 'to' }}
        selection={things.selection}
        edgeSelection={steps.selection}
        onEmit={things.onEmit}
      />
      <VizBar viewId="care" field="shift" height={230} ariaLabel="Care, in minutes a day" data={careBy(care.keep)} selection={care.selection} onEmit={care.onEmit} />
    </div>
  );
}
