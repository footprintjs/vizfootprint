/**
 * THE NEW DRAWING: lines that stop at the node and part from each other, arrows where a direction is declared, edges a
 * person can press, and the host's own marks. What to draw, what is under the pointer and where a key goes come from
 * the picture (`vizfootprint/interaction`); the pointer, the keys and the words from `../../binding/network`. This file
 * paints, and turns a gesture into the emission the classic drawing sends for it.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from 'react';
import type { NetworkMark, NetworkPicture, PictureEdge, PictureNode } from 'vizfootprint/interaction';
import type { NetworkAnswer, NetworkGesture } from 'vizfootprint/session';
import { ownClause, networkSelected } from '../../binding/network/chosen.js';
import { networkDescription } from '../../binding/network/description.js';
import { linesUnder, sameMark } from '../../binding/network/frame.js';
import { networkSurface, type NetworkSurface, type NetworkSurfaceFrame, type NetworkSurfaceState } from '../../binding/network/surface.js';
import { blank, markWords, networkNotes } from '../../binding/network/words.js';
import { useChartDescription } from '../../chartContext/useChartDescription.js';
import { thrownWords } from '../../contract/layers/failure.js';
import { announce } from '../../primitives/announce.js';
import { numberText } from '../../primitives/amount.js';
import { toHost } from '../../primitives/hostError.js';
import { clickEmission, pointEmission, toggleInSetEmission, walkEmission } from '../../primitives/pointSelect.js';
import { slotValue } from '../../primitives/slotValues.js';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';
import { dimClass, inSet, selectedSet } from '../../primitives/useSelection.js';
import { useTextScale } from '../../theme/TextScale.js';
import { MarginNotes } from '../frameWarnings/MarginNotes.js';
import { useMarkWarnings } from '../frameWarnings/markWarnings.js';
import { markOutline, useMarkScreen } from '../markScreen.js';
import { NO_CHANNELS, shapesOf, useDrawnNetwork, type DrawnNetwork, type MapParts } from './joined.js';
import type { EdgeKindsRead } from '../edgeKinds/types.js';
import { captionAnchor, captionY, gestureDesc, nearOf, PAD } from './layout.js';
import { EdgeMark, NodeMark, type ReportThrown } from './marks.js';
import { keyText, nodeName, nodeWords } from './nodeName.js';
import { useReading, type NetworkReading } from './reading.js';
import type { NetworkMarkState, NetworkNode, VizNetworkProps } from './types.js';
import { walkGesture } from './walkGesture.js';

export function PicturedNetwork(given: VizNetworkProps): JSX.Element {
  const { edges, edgeKinds, width = 420, height = 340 } = given;
  const textScale = useTextScale();
  const kinds = useMemo(() => edgeKinds?.read(edges, textScale), [edgeKinds, edges, textScale]);
  const props = kinds ? { ...given, height: kinds.roomIn(width, height, Boolean(given.layout)) } : given; // the legend takes the rest
  const reading = useReading(props);
  const { shapes, thrown } = shapesOf(props, textScale);
  const drawn = useDrawnNetwork(props, reading, shapes);
  return 'rejected' in drawn
    ? <Refused why={drawn.rejected} viewId={props.viewId} />
    : <Drawing props={props} reading={reading} drawn={drawn} kinds={kinds} textScale={textScale} misshapen={thrown} />;
}

export function Refused({ why, viewId = 'network' }: { readonly why: string; readonly viewId: string | undefined }): JSX.Element {
  const words = `this network cannot be drawn: ${why}`;
  useChartDescription(() => ({ viewId, kind: 'network', channels: {}, unavailable: words }));
  return <p className="vzf-chart-refusal" role="status">{words}</p>;
}

const NONE: readonly unknown[] = [];
const NOBODY: NetworkSurfaceState = { pointed: undefined, focused: undefined, area: [] };
const NO_SET = { values: [], exclude: false } as const;

/** `2 nodes have the plain drawing, because their own threw "no price".` */
const failureNote = (what: string, { length, 0: first }: readonly unknown[]): string[] => (length === 0 ? []
  : [`${length} ${length === 1 ? `${what} has` : `${what}s have`} the plain drawing, because ${length === 1 ? 'its' : 'their'} own threw ${thrownWords(first)}.`]);

const isNode = (mark: NetworkMark | undefined, node: number): boolean => mark !== undefined && 'node' in mark && mark.node === node;
const isEdge = (mark: NetworkMark | undefined, edge: number): boolean => mark !== undefined && 'edge' in mark && mark.edge === edge;

const without = (errors: readonly unknown[], gone: unknown): readonly unknown[] => { const at = errors.findIndex((error) => Object.is(error, gone)); return errors.filter((_, i) => i !== at); };

/** What both slots threw, in order, for as long as the marks stand. The first is the one that is said, and handed to the host once. */
function useFailures(misshapen: readonly unknown[]) {
  const [thrown, setThrown] = useState({ node: NONE, edge: NONE });
  const reportThrown = useCallback<ReportThrown>((what, error, change) => setThrown((now) => ({ ...now, [what]: change === 1 ? [...now[what], error] : without(now[what], error) })), []);
  const node = [...misshapen, ...thrown.node];
  const { edge } = thrown;
  const [nodeNote, edgeNote] = [failureNote('node', node.slice(0, 1))[0], failureNote('edge', edge.slice(0, 1))[0]];
  const latest = useRef({ node, edge });
  latest.current = { node, edge };
  useEffect(() => { if (nodeNote) toHost(latest.current.node[0]); }, [nodeNote]);
  useEffect(() => { if (edgeNote) toHost(latest.current.edge[0]); }, [edgeNote]);
  return { reportThrown, notes: [...failureNote('node', node), ...failureNote('edge', edge)] };
}

export interface DrawingProps {
  readonly props: VizNetworkProps;
  readonly reading: NetworkReading;
  readonly drawn: DrawnNetwork;
  readonly kinds: EdgeKindsRead | undefined;
  readonly textScale: number;
  readonly misshapen: ReadonlyMap<number, unknown>;
  readonly inside?: MapParts;
}

export function Drawing({ props, reading, drawn, kinds, textScale, misshapen, inside }: DrawingProps): JSX.Element {
  const { viewId = 'network', keyField, selection, edgeSelection, onEmit, walk, edgePress, edgeKinds, width = 420, height = 340 } = props;
  const { nodeChannels: channels = NO_CHANNELS, node: slot, layout, edges, showEdgeLabels, edgeLabelsOnFocus } = props;
  const { network, picture, columns } = drawn, unavailable = inside?.unavailable;
  const { drawnSet, reached } = reading;
  /** Where the host's node of a mark stands in its list. */
  const at = ({ node }: { readonly node: number }): number => (inside ? node : network.nodes[node]!.row);
  const nodeUnder = (mark: NetworkMark | undefined): NetworkNode | undefined => (mark && 'node' in mark ? props.nodes[at(mark)] : undefined);
  // a selection on another column holds no key of a node, and below, none of an edge
  const [ownNodes, ownEdges] = [ownClause(selection), ownClause(edgeSelection)];
  const set = ownNodes?.field === keyField ? reading.set : NO_SET;
  const heldEdges = selectedSet(undefined, edgeSelection);
  const svgRef = useRef<SVGSVGElement | null>(null);
  // where the pointer and the keyboard are: local and unrecorded, and never a reason to make the picture again
  const [told, setTold] = useState(NOBODY);
  // the surface follows a mark into a new picture once it is shown; until then a mark that is gone is nowhere
  const stands = (mark: NetworkMark | undefined): NetworkMark | undefined =>
    ([...picture.nodes, ...picture.edges].some((drawn) => sameMark(drawn, mark)) ? mark : undefined);
  const [pointed, focused] = [stands(told.pointed), stands(told.focused)];
  const title = props.ariaLabel ?? inside?.title ?? `node-link of ${numberText(picture.nodes.length)} ${keyField} nodes and ${numberText(picture.edges.length)} links`;
  const asks = walk && walkGesture(walk, reading.walked, reading.seed, (id) => keyText(props.nodes.find((node) => node.id === id) ?? { id }));

  // ── what is drawn, in words ────────────────────────────────────────────────
  const { source, target } = props.ends?.labels ?? {};
  const captions = showEdgeLabels || edgeLabelsOnFocus;
  const frame = useMemo((): NetworkSurfaceFrame => {
    const named = new Map(picture.nodes.map(({ key, row }) => [key, props.nodes[row]!]));
    const nameOf = (key: unknown) => nodeName(named.get(key)!);
    return {
    network, picture, columns, title, labels: { ...(source !== undefined && { source }), ...(target !== undefined && { target }) },
    selection, edgeSelection, nameOf,
    // all a node says by itself
    wordsOf(key) {
      return nodeWords(slot, named.get(key)!, { textScale, channels });
    },
    edgeFacts: {
      field: edgeKinds?.field, cellOf: ({ row }) => kinds!.cellOf(row),
      wordsOf({ row, edge }) {
        const { label = '' } = edges[inside ? edge : row]!, kind = kinds?.wordsOf(row);
        return [...(captions && !blank(label) ? [`Caption: ${label}`] : []), ...(kind ? [kind] : [])];
      },
    },
    ...inside?.frame,
    };
  }, [inside?.frame, network, picture, columns, title, source, target, selection, edgeSelection, props.nodes, slot, channels, textScale, edges, edgeKinds, kinds, captions]);
  // a mark that stands for others is drawn as selected when one of them is, and its words say how many.
  // a list that is left out draws nothing as selected, whatever column it names: nobody picked all the others
  const chosen = useMemo(() => {
    const [itself, within] = [networkSelected(frame), inside?.selectedIn(frame)];
    return (mark: PictureNode | PictureEdge): boolean => !('edge' in mark ? heldEdges : reading.set).exclude && (itself(mark) || Boolean(within?.(mark)));
  }, [frame]);
  const hovered = nodeUnder(pointed) ?? nodeUnder(focused);
  // the columns the nodes say more with stand beside the key and the ends: a name and a label for each, never a cell.
  // A plain circle says its name and no more
  const described = networkDescription(frame, slot ? channels : channels.label && { label: channels.label });
  useChartDescription(() => (unavailable ? { viewId, kind: 'network', channels: {}, unavailable } : {
    ...(kinds?.describe(described, picture.edges) ?? described), viewId,
    hover: { hovered: hovered === undefined || (hovered.box && !hovered.row) ? null : new Set([hovered.id]) },
    actions: picture.nodes.length ? ['hover', ...(onEmit || edgePress || edgeKinds?.emit ? ['select'] : []), ...(walk ? ['walk'] : [])] : [],
  }));
  // a layout may have no place for a node that was measured, and what is not drawn has no plain drawing either
  const { reportThrown, notes: failed } = useFailures(picture.nodes.flatMap((mark) => (misshapen.has(at(mark)) ? [misshapen.get(at(mark))] : [])));
  // on a map the words of a line say what a press on it does
  const keyless = edgePress && !inside ? picture.edges.filter(({ key }) => key == null).length : 0;
  const above = inside?.saidAbove(frame);
  const { groups, report } = useMarkWarnings([], { groups: unavailable ? [] : [
    // the first sentence says what is drawn, and the second which way: only what is not drawn is news beside the drawing
    ...networkNotes(frame).slice(network.directed && picture.edges.length ? 2 : 1).filter((note) => !above?.includes(note)),
    ...(edgePress && keyless ? [`${keyless} ${keyless === 1 ? 'edge has' : 'edges have'} no ${edgePress.field}, so ${keyless === 1 ? 'it' : 'they'} cannot be selected.`] : []),
    ...failed,
  ] });

  // ── what a gesture sends ───────────────────────────────────────────────────
  const byKind = edgeKinds && ownEdges?.field === edgeKinds.field ? edgeKinds : undefined;
  const edgeSet = edgePress && ownEdges?.field === edgePress.field ? heldEdges : NO_SET;
  // a press on an edge speaks of its own column only, so what is held of the kinds is for the look of the lines
  const shownSet = byKind ? heldEdges : edgeSet;

  /** Let go of everything selected here: one emission for each layer that holds something. */
  function letGo(): Promise<NetworkAnswer> | undefined {
    // each in the field its gesture speaks of: the clause of a walk names two columns at once
    // and the walk is read from `selection` when the host passes no fold of its own for the edges
    const walked = (edgeSelection ? ownEdges?.kind === 'neighbourhood' : reading.walked) ? walk : undefined;
    const nodes = ownNodes && !(walked && ownNodes.kind === 'neighbourhood') ? onEmit : undefined;
    const pressed = ownEdges && ownEdges.kind !== 'neighbourhood' ? (byKind?.emit ? byKind : edgePress) : undefined;
    nodes?.(pointEmission(keyField, null));
    walked?.emit(walkEmission(walked.field, null));
    pressed?.emit!(pointEmission(pressed.field, null));
    return nodes || walked || pressed ? undefined : Promise.resolve({ kind: 'miss' });
  }
  function act(gesture: NetworkGesture, on: NetworkPicture): Promise<NetworkAnswer | undefined> | void {
    if (inside) return inside.act(gesture, on);
    const mark = 'mark' in gesture ? gesture.mark : undefined;
    const emission = gesture.kind === 'press' && gesture.add ? toggleInSetEmission : clickEmission;
    if (mark === undefined) return gesture.kind === 'press' && gesture.add ? undefined : letGo();
    if ('node' in mark) {
      const node = nodeUnder(mark)!;
      if (gesture.kind === 'walk' && asks) asks.send(node);
      else onEmit?.(emission(keyField, slotValue(node.id, node.cell), set));
      return undefined;
    }
    if (edgePress === undefined) return Promise.resolve({ kind: 'unavailable' });
    const { key } = network.edges[mark.edge]!;
    if (key == null) announce(`This edge has no ${edgePress.field}, so it cannot be selected.`);
    else edgePress.emit(emission(edgePress.field, key, edgeSet));
    return undefined;
  }

  // ── the pointer and the keys: mounted once, and always asked of the last committed render ──────────
  const surface = useRef<NetworkSurface | null>(null);
  const live = useRef({ act, title });
  useIsomorphicLayoutEffect(() => { live.current = { act, title }; });
  const [nodePort, edgePort] = [props.locate, edgePress?.locate];
  useIsomorphicLayoutEffect(() => {
    const locate = { ...(nodePort && { nodes: nodePort }), ...(edgePort && { edges: edgePort }) };
    const mounted = networkSurface(svgRef.current!, {
      label: live.current.title, act: (gesture, on) => live.current.act(gesture, on), say: announce, onState: setTold,
      sink: undefined, // `useChartDescription` above speaks to the assistant
      locate: layout ? layout.ports(locate, svgRef) : locate,
    });
    surface.current = mounted;
    return () => mounted.dispose();
  }, [nodePort, edgePort, layout]);
  useIsomorphicLayoutEffect(() => { surface.current!.show(unavailable ? { unavailable } : frame); }, [frame, unavailable, nodePort, edgePort, layout]);

  // ── how each mark stands ───────────────────────────────────────────────────
  const near = nearOf(hovered?.id ?? null, reading.edges);
  const nodes = picture.nodes.map((mark) => {
    const node = props.nodes[at(mark)]!;
    const excluded = set.exclude && inSet(node.id, drawnSet);
    return { mark, node, state: {
      excluded, selected: chosen(mark), reached: reached?.has(node.id) ?? false,
      pointed: isNode(pointed, mark.node), focused: isNode(focused, mark.node),
      dimmed: !reading.nodeSurvives(node.id) || !(near?.has(node.id) ?? true),
    } satisfies NetworkMarkState };
  });
  const lines = picture.edges.map((mark) => {
    // a line that stands for others is no row of the host's, so none of the host's own looks is asked for it
    const edge = edges[inside ? mark.edge : mark.row]!, own = !linesUnder(mark), held = !own ? undefined : byKind ? kinds!.cellOf(mark.row) : mark.key;
    const excluded = shownSet.exclude && held != null && inSet(held, shownSet);
    return { mark, edge, own, kind: kinds?.kindOf(mark.row), state: {
      excluded, selected: chosen(mark), reached: false,
      pointed: isEdge(pointed, mark.edge), focused: isEdge(focused, mark.edge),
      dimmed: !reading.edgeSurvives(edge) || !(hovered === undefined || edge.source === hovered.id || edge.target === hovered.id),
    } satisfies NetworkMarkState };
  });

  const screenMark = useMarkScreen(props.screen, svgRef, ['network', viewId, keyField], props.nodes.length);
  const bodies = useMemo(() => screenMark && new Map(picture.nodes.map((mark) => {
    const node = props.nodes[at(mark)]!;
    const held = set.exclude ? inSet(node.id, drawnSet) : chosen(mark);
    return [mark.node, screenMark({ address: [node.id], label: props.showNodeLabels || channels.label ? nodeName(node) : keyText(node), measure: mark.edgeCount, outline: markOutline(held, set.exclude), inView: layout?.inView })];
  })), [screenMark, picture, props.nodes, props.showNodeLabels, channels, chosen, layout]);

  const tooltip = pointed && [
    markWords(frame, pointed, frame.nameOf!, frame.wordsOf),
    ...(inside ? [inside.hint(pointed)] : 'node' in pointed ? [onEmit && 'click to select or let go', asks && `alt-click ${asks.words(hovered!.id)}`] : [edgePress && 'click to select or let go']),
  ].filter(Boolean).join(' · ');
  const captioned = showEdgeLabels ? lines : edgeLabelsOnFocus ? lines.filter(({ state }) => state.pointed || state.focused || state.selected) : [];

  // where a caption turns inward: the edges of the map, or of the chart
  const { map } = drawn, [right, bottom] = map ? [map.x + map.width, map.y + map.height] : [width, height];
  const drawing = (
    <>
      <g className="vzf-net-links">
        {lines.map(({ mark, edge, own, kind, state }) => (
          <EdgeMark
            key={mark.edge} edge={edge} path={mark.path} points={mark.points} middle={mark.middle} {...(mark.arrow && { arrow: mark.arrow })} kind={kind} {...state}
            draw={own ? props.edge : undefined} paint={own ? props.colorOfEdge?.(edge) : undefined} dash={(own ? props.edgeDashOf?.(edge) : undefined) ?? (kind && (kind.dash || 'none'))} words={state.pointed ? tooltip : undefined} reportThrown={reportThrown}
          />
        ))}
      </g>
      <g className="vzf-net-nodes">
        {nodes.map(({ mark, node, state }) => (
          <NodeMark
            key={mark.node} node={node} x={mark.x} y={mark.y} shape={mark} edgeCount={mark.edgeCount} {...(mark.edgesIn !== undefined && { edgesIn: mark.edgesIn, edgesOut: mark.edgesOut })} {...state}
            textScale={textScale} channels={channels} draw={misshapen.has(at(mark)) ? undefined : props.node?.draw} paint={props.colorOfNode?.(node)}
            words={state.pointed ? tooltip : undefined} body={bodies?.get(mark.node)} reportThrown={reportThrown}
          />
        ))}
      </g>
      {captioned.length > 0 && (
        <g className="vzf-net-edge-labels" aria-hidden="true" pointerEvents="none">
          {captioned.map(({ mark, edge, state }) => (!blank(edge.label ?? '') ? (
            <text key={mark.edge} className={`vzf-net-edge-label${dimClass(!state.dimmed)}`} x={mark.middle.x} y={captionY(mark.middle.y, 6, 14, bottom)} textAnchor={captionAnchor(mark.middle.x, right)}>{edge.label}</text>
          ) : null))}
        </g>
      )}
      {props.showNodeLabels && (
        <g className="vzf-net-node-labels" aria-hidden="true" pointerEvents="none">
          {nodes.map(({ mark, node, state }) => {
            const label = node.label ?? keyText(node); // an empty label hides the caption (`NetworkNode.label`)
            const half = 'r' in mark ? mark.r : mark.height / 2;
            return !blank(label) ? (
              <text key={mark.node} className={`vzf-net-node-label${dimClass(!state.dimmed)}`} x={mark.x} y={captionY(mark.y, half + 6, half + 14, bottom)} textAnchor={captionAnchor(mark.x, right)}>{label}</text>
            ) : null;
          })}
        </g>
      )}
      {!layout && <MarginNotes groups={groups} x={PAD.l} y={PAD.t} />}
    </>
  );
  // a map scrolls and its legend does not, so there the legend is a drawing of its own under the frame
  const { viewBox } = drawn;
  const page = kinds?.withLegend(drawing, { viewBox, width, selection: edgeSelection, apart: Boolean(layout) }) ?? { viewBox, drawn: drawing, under: null };
  const svg = (
    <svg
      ref={svgRef}
      className={`vzf-chart vzf-network vzf-net-picture${pointed && ('node' in pointed ? onEmit : edgePress) ? ' vzf-net-press' : ''}${props.className ? ' ' + props.className : ''}`}
      viewBox={page.viewBox}
      role="application"
      tabIndex={0}
      aria-label={title}
    >
      <desc>{inside?.desc ?? gestureDesc(viewId, keyField, walk) + (edgePress ? `; click an edge to filter ${edgePress.field}` : '')}</desc>
      {page.drawn}
    </svg>
  );
  const chart = <>{layout ? <layout.Frame svg={svgRef} drawn={drawn} focused={focused} height={height} groups={groups} boxes={frame.boxes}>{svg}</layout.Frame> : svg}{page.under}{report}</>;
  return inside ? inside.around(chart, frame) : chart;
}
