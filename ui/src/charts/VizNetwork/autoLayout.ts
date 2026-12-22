/**
 * THE CHART FINDS THE PLACES ITSELF. All of that comes in with this option: the run of the layout, the box of the map,
 * the frame it scrolls in, and the answer for a mark that is scrolled out. A page without the option loads none of it.
 */
import type { ComponentType, RefObject } from 'react';
import { networkMap, type NetworkLayout } from 'vizfootprint/analysis';
import type { Network, NetworkPicture, PlacedShape } from 'vizfootprint/interaction';
import type { LocatePort } from '../../contract/locate.js';
import { portInFrame, shownPart } from '../locate/scrolled.js';
import { halfOf, mapBoxOf, type MapBox } from './mapBox.js';
import { AROUND, frameOfMap, MapFrame, type MapFrameProps } from './MapFrame.js';

/** A port for each layer. */
type Ports = { readonly nodes?: LocatePort; readonly edges?: LocatePort };

/** Experimental. A layout for `VizNetworkProps.layout`, made by {@link autoLayout}. The chart asks its parts, and they may change. */
export interface NetworkAutoLayout {
  /** The one it was made from. A map of boxes places what stands inside with it. */
  readonly layout: NetworkLayout;
  /** The shape of each node of the network at the place the layout finds for it, or why there is no map. */
  readonly place: (network: Network, shapes: readonly PlacedShape[]) => { readonly places: readonly (PlacedShape | null)[] } | { readonly rejected: string };
  /** The part of the plane to show: all of the map. */
  readonly boxOf: (picture: NetworkPicture) => { readonly map: MapBox; readonly viewBox: string };
  readonly Frame: ComponentType<MapFrameProps>;
  /** The host's ports, for marks that can be scrolled out of the frame. */
  readonly ports: (given: Ports, svg: RefObject<Element | null>) => Ports;
  readonly inView: (mark: Element) => boolean;
}

/** One answer for one layout, so writing `autoLayout(layered)` inside a render does not start the layout again. */
const made = new WeakMap<NetworkLayout, NetworkAutoLayout>();

/**
 * Experimental. LET THE CHART FIND THE PLACES with `layered`, `grid` or `stress` from `vizfootprint/analysis`, or with a
 * layout of your own:
 *
 * ```ts
 * networkRenderer({ node: boxNode(), layout: autoLayout(layered) });
 * ```
 *
 * The map is drawn one to one. A small one stands in the middle of the chart, a large one scrolls. The layout runs once
 * for one network: again when a node, a size, an edge or the layout itself changes, and never for a selection or a hover.
 */
export function autoLayout(layout: NetworkLayout): NetworkAutoLayout {
  const before = made.get(layout);
  if (before) return before;
  const answer: NetworkAutoLayout = {
    layout,
    place({ edges, directed }, shapes) {
      const map = networkMap(layout, { nodes: shapes.map(halfOf).map(([x, y]) => ({ width: 2 * x, height: 2 * y })), edges, directed });
      return 'rejected' in map ? map : { places: map.places.map((place, i) => place && { ...shapes[i]!, ...place }) };
    },
    boxOf(picture) {
      const map = mapBoxOf(picture);
      return { map, viewBox: `${map.x} ${map.y} ${map.width} ${map.height}` };
    },
    Frame: MapFrame,
    ports: ({ nodes, edges }, svg) => {
      const inFrame = (port: LocatePort) => portInFrame(port, () => frameOfMap(svg.current!), AROUND);
      return { ...(nodes && { nodes: inFrame(nodes) }), ...(edges && { edges: inFrame(edges) }) };
    },
    inView: (mark) => shownPart(frameOfMap(mark), mark.getBoundingClientRect()) !== undefined,
  };
  if (Object(layout) === layout) made.set(layout, answer); // JavaScript hands in anything, and the chart then says that it is no layout
  return answer;
}
