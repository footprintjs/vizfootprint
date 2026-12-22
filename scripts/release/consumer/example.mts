import { buildDashboard, vizAsTools } from 'vizfootprint';
import { createElement } from 'react';
import { VizBar } from 'vizfootprint/ui';
import { layered, type NetworkLayout } from 'vizfootprint/analysis';
import { networkOf, networkPicture, type NetworkColumns, type PlacedShape } from 'vizfootprint/interaction';
import { bindNetwork, type NetworkAnswer, type NetworkGesture } from 'vizfootprint/session';
import { networkDescription, networkNotes, networkSelected, networkSurface, selectionForView, type NetworkSurfaceFrame } from 'vizfootprint/ui/binding';
import { ReportTemplatePicker } from 'vizfootprint/studio/report';

const session = await buildDashboard({
  data: { sales: { rows: [{ units: 2 }] } }, defaultTable: 'sales',
  actors: { sizes: { actor: 'user', label: 'Sizes' } },
}).createSession();
const agent = vizAsTools(session, { as: 'agent', notes: true });
await agent.call('viz.whats_here');
createElement(VizBar, { width: 560, height: 240, data: [{ category: 'Tea', count: 4 }], onEmit() {} });
createElement(ReportTemplatePicker, { value: 'scroll', onChange() {} });
// @ts-expect-error Invalid report layouts must remain a type error.
createElement(ReportTemplatePicker, { value: 'bogus', onChange() {} });

// a network drawn by the app: the four doors have to fit together, for a function that never runs
export function ownNetwork(host: Awaited<typeof session>, element: SVGSVGElement, layout: NetworkLayout = layered) {
  const columns: NetworkColumns = { key: 'item', source: 'uses', target: 'makes', edgeKey: 'step' };
  const network = networkOf([{ item: 1 }], [{ step: 1, uses: 1, makes: 1 }], columns, true);
  if ('rejected' in network) return network.rejected;
  const size = { width: 80, height: 30 };
  const places = layout.place({ nodes: network.nodes.map(() => size), edges: network.edges.map(e => [e.source, e.target] as const), directed: true, options: {} });
  const picture = networkPicture(network, places.map((place): PlacedShape | undefined => place ? { x: place[0], y: place[1], ...size } : undefined));
  const act = bindNetwork(host, { views: { nodes: 'recipe~items' }, columns, picture: () => picture });
  const surface = networkSurface(element, {
    label: 'Recipe', say: (words: string) => words, sink: undefined,
    act: (gesture: NetworkGesture): Promise<NetworkAnswer> => act(gesture, { requestedBy: 'user', computedBy: 'user' }),
  });
  const frame: NetworkSurfaceFrame = { network, picture, columns, mode: 'lasso', nameOf: String, selection: selectionForView([], 'recipe~items') };
  surface.show(frame);
  const chosen: boolean[] = [...picture.nodes, ...picture.edges].map(networkSelected(frame));
  // @ts-expect-error A drawing no assistant reads says so with `sink: undefined`.
  networkSurface(element, { label: 'Recipe', act: () => {}, say: () => {} });
  // @ts-expect-error A place needs a size.
  networkPicture(network, [{ x: 0, y: 0 }]);
  return [networkDescription(frame).marks, networkNotes(frame), chosen];
}
