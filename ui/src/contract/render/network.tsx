import { placedEdge, placedNode } from '../../charts/positions/network.js';
import { useState, type JSX } from 'react';
import type { Renderer, RenderLayer, RenderRow } from '../types.js';
import { boundField } from '../../charts/binding.js';
import { cellOf } from '../rowValues.js';
import { numberText } from '../../primitives/amount.js';
import { VizNetwork, type NetworkWalkQuestion, type VizNetworkProps } from '../../charts/VizNetwork.js';
import { reactRenderer } from './react.js';
import {
  NETWORK_NODE_CEILING,
  NETWORK_EDGE_CEILING,
  type NetworkRendererOptions,
  bindsEndpoint,
  edgeLayerOf,
  nodesOf,
  endpointKeyOf,
  endsOf,
  edgesOf,
  layersToPlace,
  nodeChannelsOf,
  substrateOf,
} from './networkData.js';
import { edgeLayerProps } from './networkKinds.js';
import type { NetworkMapsState } from '../../charts/VizNetwork/networkMaps.js';

/** The refusal a frame past a ceiling gets — the count, the ceiling, and the reading that survives at this size. */
function ceilingRefusal(count: number, marks: string, ceiling: number): JSX.Element {
  return (
    <p className="vzf-chart-refusal" role="status">
      {`this network has ${numberText(count)} ${marks}, past the ${numberText(ceiling)} one SVG frame draws legibly — ` +
        'read it as a matrix instead (a heatmap of source × target), which stays readable where a node-link is a hairball'}
    </p>
  );
}

/** The refusal a frame whose nodes have no identity gets — a node id is the emitted value and the edges' join key, so there is nothing to guess with. */
function keyRefusal(keyField: string, first: RenderRow): JSX.Element {
  return (
    <p className="vzf-chart-refusal" role="status">
      {`this network keys its nodes by "${keyField}", which no row carries — the first row's columns are ${Object.keys(first).join(', ')}. ` +
        'Bind the `key` channel on the nodes layer, or name the column with the renderer’s `keyField` option.'}
    </p>
  );
}

/** The refusal a frame carrying more than the two tables this renderer draws gets — a dropped layer is never silent. */
function layersRefusal(layers: readonly RenderLayer[]): JSX.Element {
  return (
    <p className="vzf-chart-refusal" role="status">
      {`this node-link draws two tables — the nodes and the edges — and this frame carried ${layers.length}: ` +
        `${layers.map((layer) => layer.layerId).join(', ')}. Draw the extra layers on a frame of their own.`}
    </p>
  );
}

/** The refusal of two tables of which neither is said to be the edges: a layout has no position to tell them by, and a wrong guess draws steps as things. */
function endsRefusal(layers: readonly RenderLayer[]): JSX.Element {
  return (
    <p className="vzf-chart-refusal" role="status">
      {`this network has two layers, ${layers.map((layer) => layer.layerId).join(' and ')}, and nothing says which one holds the edges. ` +
        'Bind the `source` and `target` channels on the edges layer, or declare `end` on its two relations.'}
    </p>
  );
}

/**
 * The node-link: TWO tables on ONE frame (protocol 1.2). It reads
 * `state.layers` — the layer binding the four endpoint positions supplies the
 * edges, the layer carrying NONE of them supplies the nodes — and a node
 * gesture speaks through THAT layer's callback bundle, so the commit lands
 * under `viewId~nodes` and the layer finds its own clause by its own address.
 * A frame carrying no layers is drawn as a nodes-only network over
 * `state.rows`: honest, and exactly what a host that has laid its nodes out
 * but carried no edges over has to show.
 *
 * THE HOST FOLDS PER LAYER (protocol 1.8): each layer carries
 * `RenderLayer.selection`, the fold at its own address —
 * `selectionForView(selections, layerAddress(viewId, layerId), …)`. The nodes
 * layer reads its own (its click clause is self: outlined, never dimmed by,
 * click-again clears) and the edges layer reads ITS own, judged on the edge
 * ROWS beside the two-ends rule — so a declared `highlight` edge from
 * `viewId~nodes` to `viewId~edges` is honoured at the links, which one fold
 * could never do. Sibling layers hold no default edge between them, so with
 * nothing declared the edges' fold carries no clause of the nodes' and the
 * picture is exactly what the one fold drew.
 *
 * WHY THE FALLBACK IS THE NODES' FOLD (a 1.7 host, no `layer.selection`):
 * `RenderState.selection` is read for both layers then, and it must be
 * `selectionForView(selections, layerAddress(viewId, <the nodes layerId>))` —
 * folded for the VIEW instead, the way the other eight are wired, the nodes
 * layer's own clause reads as FOREIGN, so the clicked node loses its outline,
 * its neighbours dim by this chart's own clause, and click-again never clears.
 * The edges are then judged by their two ends alone, as they always were
 * (`netState` in conformance.test.tsx pins both hosts).
 *
 * Point select on a node (click-again clears) · shift-click toggles it in this
 * view's own set (SET-1) · ALT-CLICK asks the WALK (protocol 1.3: the node and
 * everything it links to, landed as one commit under the EDGES address, since
 * the clause reads their endpoint columns) · dims under the non-self clauses.
 * No brush, no pan/zoom and no re-encode affordance: a node-link's x and y are the LAYOUT
 * act's output rather than a quantity anyone reads off an axis, so there is no
 * axis to click and the capabilities say so.
 *
 * THE SVG CEILING lives here and not in the chart: past
 * {@link NETWORK_NODE_CEILING} nodes the frame is refused in a sentence naming
 * the count, the ceiling and the reading that still works at that size.
 */
/**
 * THE FOUR WALKS a reader can pick between, as data — the label, and the
 * question it sets on the chart's walk door.
 *
 * WHY these four and not every combination the session accepts: they are the
 * questions a person asks of a node-link out loud. Two hops is the most an ego
 * walk is offered (the session's own policy), and a path is the one that takes
 * two gestures — the chart says so in its own words as you go.
 */
const WALK_CHOICES: readonly { readonly label: string; readonly question: NetworkWalkQuestion }[] = [
  { label: 'neighbours', question: { derivation: 'ego', hops: 1 } },
  { label: 'two hops', question: { derivation: 'ego', hops: 2 } },
  { label: 'component', question: { derivation: 'component' } },
  { label: 'path', question: { derivation: 'path' } },
];

/** Two more where the edges point a way. Without a direction the session refuses them, so they are not offered. */
const DIRECTED_CHOICES: typeof WALK_CHOICES = [
  ...WALK_CHOICES,
  { label: 'what leads here', question: { derivation: 'upstream' } },
  { label: 'what this reaches', question: { derivation: 'downstream' } },
];

/**
 * The node-link plus the ONE piece of chrome this wrapper owns: a labelled
 * select for WHICH walk an alt-click asks for (protocol 1.4).
 *
 * WHY here and not in `<VizNetwork>`: the chart draws what it is given and asks
 * what it is told to ask — a control inside it would make it own a choice, and
 * every host embedding it would inherit that choice whether it wanted the
 * chrome or not. WHY not in the host instead: this renderer is the only place a
 * node-link is PLACED in this repo, and a capability nothing reaches is a
 * capability nobody has.
 *
 * The pick is local, unrecorded state — it changes what the NEXT gesture ASKS,
 * and nothing about it lands until somebody alt-clicks (at which point the
 * question rides on the commit, where it can be read back). A frame with no
 * edges layer has no walk door and no walk to choose between, so no picker is
 * drawn.
 */
function NetworkFrame(props: VizNetworkProps): JSX.Element {
  const [pick, setPick] = useState(0);
  const choices = props.directed ? DIRECTED_CHOICES : WALK_CHOICES; // the select's own option values ARE this array's indices
  const at = pick < choices.length ? pick : 0; // a pick only a direction offers goes with it
  const asked = choices[at]!;
  return (
    <>
      {props.walk === undefined ? null : (
        <label className="vzf-net-walk">
          {'alt-click asks for '}
          <select
            className="vzf-input"
            aria-label="which walk an alt-click asks for"
            value={at}
            onChange={(e) => setPick(Number(e.target.value))}
          >
            {choices.map((choice, i) => (
              <option key={choice.label} value={i}>
                {choice.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <VizNetwork {...props} {...(props.walk === undefined ? {} : { walk: { ...props.walk, question: asked.question } })} />
    </>
  );
}

export function networkRenderer(options: NetworkRendererOptions = {}): Renderer {
  return reactRenderer({
    capabilities: {
      canBrush: false,
      canPointSelect: true,
      canHighlight: true,
      canReencode: false,
      canPanZoom: false,
      // SET-1: shift-click adds to the view's own set. Protocol 1.3: alt-click
      // ASKS THE WALK — declared here because this renderer really does speak
      // it through the contract whenever the frame carries an edges layer with
      // a voice of its own (`walk` below); a frame with no links has nothing to
      // walk and the modifier stays silent.
      emissionKinds: ['point', 'match', 'neighbourhood'],
      canLayer: true,
    },
    render(state, handshake) {
      const layers = state.layers ?? [];
      if (layers.length > 2) return layersRefusal(layers);
      const { layout } = options;
      const toPlace = layout && layersToPlace(layers);
      if (toPlace && layers.length === 2 && !toPlace.edges) return endsRefusal(layers);
      const edge = toPlace ? toPlace.edges && { layer: toPlace.edges, endpoints: undefined } : edgeLayerOf(layers) ?? undefined;
      // POSITIVELY, not by exclusion: a layer carrying any endpoint column is an edge table
      const nodeLayer = toPlace ? toPlace.nodes : layers.find((layer) => !bindsEndpoint(layer));
      const rows = nodeLayer === undefined ? state.rows : nodeLayer.rows;
      const encodings = nodeLayer === undefined ? state.encodings : nodeLayer.encodings;
      // of a network with boxes the chart draws one map, and counts what is on that
      const maps = state.maps as NetworkMapsState | undefined; // `networkMaps` is the only one who makes the drawing in it
      if (!maps && rows.length > NETWORK_NODE_CEILING) return ceilingRefusal(rows.length, 'nodes', NETWORK_NODE_CEILING);
      if (!maps && edge !== undefined && edge.layer.rows.length > NETWORK_EDGE_CEILING) return ceilingRefusal(edge.layer.rows.length, 'links', NETWORK_EDGE_CEILING);
      const keyField = boundField(encodings, 'key', options.keyField ?? 'id');
      const first = rows[0];
      // a node id is the value a click emits AND the key the edges point at, so
      // an absent key column is refused rather than minted as "undefined"
      if (first !== undefined && !rows.some((row) => cellOf(row, keyField) !== undefined)) return keyRefusal(keyField, first);
      // the LAYER speaks whenever it has a bundle: a node click lands under
      // `viewId~<its layer>`. With none — a 1.1 host, or a layerId the bind did
      // not mint — the view speaks and the ADDRESS is lost, not the gesture
      // (renderers.test.tsx: 'a 1.1 host loses the address, not the gesture').
      const voice = (nodeLayer === undefined ? undefined : handshake.layers?.[nodeLayer.layerId]) ?? handshake.callbacks;
      // THE WALK IS THE EDGES' ACT (protocol 1.3): its clause reads their two
      // endpoint columns, so it must land under THEIR address — and unlike a
      // node click there is no honest fallback to the view's own voice, because
      // a clause naming edge columns judged against the nodes table selects
      // nothing and refuses everything after it. No edges layer, or no bundle
      // for it, means no walk to offer — never a walk spoken from the wrong
      // address.
      const edgeVoice = edge === undefined ? undefined : handshake.layers?.[edge.layer.layerId];
      const direction = edge === undefined ? undefined : endsOf(edge.layer);
      const walk: VizNetworkProps['walk'] = maps || edge === undefined || edgeVoice === undefined ? undefined : { field: direction!.ends.source, keyOf: (node) => endpointKeyOf(edge.layer, node), emit: edgeVoice.emit };
      const marks = { nodes: nodesOf(rows, encodings, keyField), edges: edge === undefined ? [] : edgesOf(edge.layer, edge.endpoints) };
      const nodeChannels = nodeChannelsOf(encodings, (nodeLayer ?? state).fieldLabels);
      // the substrate both groups are placed by — the library's fold, or the host's when it pushed one
      const domain = substrateOf(marks.nodes.filter(placedNode), marks.edges.filter(placedEdge), layers, state.frame);
      return (
        <NetworkFrame
          viewId={handshake.viewId}
          nodes={marks.nodes}
          edges={marks.edges}
          keyField={keyField}
          // each layer's own fold (1.8), the frame's where a layer carries none (1.7); the edges' fold
          // is a SECOND prop because the chart judges edge rows by it and node rows by the other
          selection={nodeLayer?.selection ?? state.selection}
          {...(edge?.layer.selection === undefined ? {} : { edgeSelection: edge.layer.selection })}
          width={state.size.width}
          height={state.size.height}
          onEmit={voice.emit}
          {...(domain === undefined ? {} : { domain })}
          {...(walk === undefined ? {} : { walk })}
          // each of these chooses the new drawing, so each is there only when it was asked for
          {...(direction === undefined ? {} : { ends: direction.ends })}
          {...(direction?.directed ? { directed: true } : {})}
          {...(edgeVoice === undefined || options.edgeKeyField === undefined ? {} : { edgePress: { field: options.edgeKeyField, emit: edgeVoice.emit } })}
          {...(edge === undefined ? {} : edgeLayerProps(edge.layer, options, state.frame, edgeVoice))}
          {...(options.node === undefined ? {} : { node: options.node })}
          {...(options.edge === undefined ? {} : { edge: options.edge })}
          {...(layout ? { layout } : {})}
          {...(maps ? { maps } : {})}
          {...(nodeChannels === undefined ? {} : { nodeChannels })}
        />
      );
    },
  });
}
