/** What the edge layer's `kind` and `label` channels ask of the network chart. `networkData.ts` reads the rows, this reads the two channels. */
import type { ResolvedChannel } from 'vizfootprint/def';
import { axisTitleOf } from '../../charts/axisTitle.js';
import { edgeKinds } from '../../charts/edgeKinds/edgeKinds.js';
import type { EdgeKindLook } from '../../charts/edgeKinds/types.js';
import { blank, cellName } from '../../binding/network/words.js';
import type { NetworkEdge, VizNetworkProps } from '../../charts/VizNetwork.js';
import { cellOf } from '../rowValues.js';
import type { RendererCallbacks, RenderLayer } from '../types.js';

export interface EdgeLayerOptions {
  /**
   * Experimental. How each value of the edge layer's `kind` column is drawn, by the value as text. A value that is not
   * named here gets the next free line. Without the channel this does nothing.
   */
  readonly kinds?: Readonly<Record<string, EdgeKindLook>>;
  /** Experimental. Which edges wear the caption their layer's `label` channel names: `all`, or the ones pointed at, focused or selected. Default `focus`. */
  readonly edgeLabels?: 'all' | 'focus';
}

/** The chart's props for what this layer binds. None of the two channels, no props: the drawing stays as it was. */
export function edgeLayerProps(
  { encodings: { kind, label }, fieldLabels }: RenderLayer, { kinds, edgeLabels }: EdgeLayerOptions,
  frame: Readonly<Record<string, ResolvedChannel>> | undefined, voice: RendererCallbacks | undefined,
): Pick<VizNetworkProps, 'edgeKinds' | 'showEdgeLabels' | 'edgeLabelsOnFocus'> {
  const table = frame?.['kind']; // folded from the whole table, so a line holds when a filter takes rows away
  return {
    ...(label !== undefined && (edgeLabels === 'all' ? { showEdgeLabels: true } : { edgeLabelsOnFocus: true })),
    ...(kind !== undefined && { edgeKinds: edgeKinds({
      field: kind, label: axisTitleOf(kind, fieldLabels).text, ...(kinds && { looks: kinds }),
      ...(table?.mode === 'shared' && table.scale === 'categorical' && { names: table.domain }), ...(voice && { emit: voice.emit }),
    }) }),
  };
}

/** Each edge with its caption, where the layer binds one. A blank cell is no caption. */
export function captioned(edges: NetworkEdge[], label: string | undefined): NetworkEdge[] {
  return label === undefined ? edges : edges.map((edge) => {
    const text = cellName(cellOf(edge.row!, label));
    return blank(text) ? edge : { ...edge, label: text };
  });
}
