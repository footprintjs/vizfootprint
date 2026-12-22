/** A drawing of one's own over a real session: the reader, the places, the surface and the binding put together, as a page does it. */
import { expect } from 'vitest';
import { grid, placesOnMap, type PlacedMap } from 'vizfootprint/analysis';
import { networkPicture, type NetworkMap } from 'vizfootprint/interaction';
import { bindNetwork, type InteractionSession, type NetworkAnswer, type NetworkGesture } from 'vizfootprint/session';
import { networkInside, type NetworkInsideRequest } from '../../adapter/networkInside.js';
import type { SessionView } from '../../adapter/sessionView.js';
import { mapIn, CAUSE } from '../../adapter/shop.fixture.js';
import { selectionForView } from '../../contract/selection.js';
import { networkBoxes } from './boxes.js';
import type { NetworkFrame } from './frame.js';
import { networkSurface } from './surface.js';

export const MARK = { width: 90, height: 34 };
const FRAME = { width: 600, height: 400 };
type OnMap = NetworkFrame & { readonly network: NetworkMap };

export function drawingOver(session: InteractionSession, view: SessionView, request: NetworkInsideRequest, nameOf?: NetworkFrame['nameOf']) {
  const element = document.body.appendChild(document.createElement('div'));
  const { views } = request;
  const inside = networkInside(session, view, request);
  const said: string[] = [];
  const answers: Promise<NetworkAnswer>[] = [];
  const shown: { frame?: OnMap; placed?: PlacedMap } = {};
  let bound: ReturnType<typeof bindNetwork> | undefined;
  const act = (gesture: NetworkGesture, picture = shown.frame!.picture) => {
    bound ??= bindNetwork(session, { views, columns: shown.frame!.columns });
    const answer = bound(gesture, picture, CAUSE);
    answers.push(answer);
    return answer;
  };
  const surface = networkSurface(element, { label: 'Shop', act, say: (words) => { said.push(words); }, sink: undefined });
  /** Wait for what was done, and draw where the record leads. */
  async function draw(): Promise<OnMap> {
    await Promise.all(answers);
    await view.refresh();
    const { map, columns } = await mapIn(inside);
    const placed = placesOnMap(map, { size: FRAME, sizes: map.nodes.map(() => MARK), layout: grid }) as PlacedMap;
    expect(placed).not.toHaveProperty('rejected');
    const { selections } = view.getState();
    shown.placed = placed;
    shown.frame = {
      network: map, boxes: networkBoxes, columns, nameOf, picture: networkPicture(map, placed.places.map((place) => place && { ...place, ...MARK })),
      selection: selectionForView(selections, views.nodes), edgeSelection: selectionForView(selections, views.edges),
    };
    surface.show(shown.frame);
    return shown.frame;
  }
  return { element, inside, said, answers, act, draw, placed: () => shown.placed!, frame: () => shown.frame!, end() { surface.dispose(); inside.dispose(); element.remove(); } };
}
