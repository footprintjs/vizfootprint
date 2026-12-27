import { buildDashboard } from '../../def/index.js';
import { makeNetworkDef, NETWORK_RELATIONS, NODES, EDGES } from '../../def/network.fixture.js';
import type { DashboardDef } from '../../def/types.js';
import type { InteractionSession } from '../../session/session.js';
import { allCalculations } from '../../calculations/index.js';

export const edges = 'net~edges';

export function walkSession(def?: DashboardDef) {
  return buildDashboard(def ?? makeNetworkDef(undefined, {
    relations: NETWORK_RELATIONS,
    capabilities: [{ viewId: 'net', canProbe: true, encodings: ['point', 'neighbourhood'] }],
  }), { analyses: allCalculations }).createSession();
}

export function chainSession(size: number) {
  const ids = Array.from({ length: size }, (_, index) => 'node-' + String(index).padStart(5, '0'));
  const sample = makeNetworkDef(undefined, {
    relations: NETWORK_RELATIONS,
    capabilities: [{ viewId: 'net', canProbe: true, encodings: ['point', 'neighbourhood'] }],
  });
  const base = sample.data!;
  const data = {
    nodes: { ...base.nodes!, rows: ids.map(id => ({ ...NODES[0], id })) },
    edges: { ...base.edges!, rows: ids.slice(1).map((target, index) => ({ ...EDGES[0], source: ids[index]!, target })) },
  };
  return { session: walkSession({ ...sample, data }), ids };
}

export async function selectWalk(session: InteractionSession, seed: unknown = 'flu') {
  const result = await session.dispatch({
    verb: 'select', viewId: edges, field: 'source', seed, walk: { derivation: 'component' },
    cause: { requestedBy: 'user', computedBy: 'user' },
  });
  if (!result.ok || !result.commit) throw new Error('fixture walk did not land');
  return result.commit;
}
