/**
 * THE DRAWING OF ONE MAP OF BOXES. It hands the chart's own drawing the marks of the open map and puts the path on top.
 * It keeps no place of its own: the map is the one the state names, so a chart mounted fresh draws the same. While rows
 * load, and when there is no map to show, the picture is empty and its element stays, so the focus is not lost.
 */
import { useMemo, useRef, type CSSProperties, type JSX } from 'react';
import type { NetworkColumns } from 'vizfootprint/interaction';
import { networkBoxes } from '../../binding/network/boxes.js';
import { linesUnder, type NameOf } from '../../binding/network/frame.js';
import { networkSelectedInside } from '../../binding/network/mapChosen.js';
import { networkSteps } from '../../binding/network/steps.js';
import type { NetworkSurfaceFrame } from '../../binding/network/surface.js';
import { plainName } from '../../binding/network/words.js';
import { NetworkPath } from '../../panels/NetworkPath.js';
import { numberText } from '../../primitives/amount.js';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';
import { useTextScale } from '../../theme/TextScale.js';
import type { NetworkAutoLayout } from './autoLayout.js';
import { NETWORK_EDGE_CEILING, NETWORK_NODE_CEILING } from './ceilings.js';
import { NO_CHANNELS, shapesOf, type DrawnNetwork, type MapParts } from './joined.js';
import type { MapVoices, NetworkMapsState } from './networkMaps.js';
import { nodeName, nodeWords } from './nodeName.js';
import { drawnOn, emptyOn, kindsOnMap, marksOn, readingOn } from './onMap.js';
import { Drawing, Refused } from './pictured.js';
import { useReading } from './reading.js';
import type { NetworkNodeShape, VizNetworkProps } from './types.js';

type Props = VizNetworkProps & { readonly maps: NetworkMapsState };
type Ready = Extract<NetworkMapsState, { status: 'ready' }>;

export function MapNetwork(props: Props): JSX.Element {
  const { layout } = props;
  if (!layout) return <Refused viewId={props.viewId} why="a map of boxes has no positions of its own; add layout: autoLayout(layered)" />;
  if (layout.boxOf === undefined) return <Refused viewId={props.viewId} why="write its layout as autoLayout(layered)" />;
  return <OpenMap props={props} layout={layout} />;
}

const NO_MARKS = { nodes: [], edges: [] };
const cannot = (why: string): string => `this network cannot be drawn: ${why}`;
const tooMany = (count: number, marks: string, most: number): string =>
  `this map has ${numberText(count)} ${marks}, past the ${numberText(most)} one drawing shows; go up and open another box, or give the table one more level`;

/** The places are found once for one map: again for its rows, a size, the layout or the width of the chart. */
function drawnMap({ map, columns }: Ready, shapes: readonly NetworkNodeShape[], layout: NetworkAutoLayout, width: number): DrawnNetwork | { readonly rejected: string } {
  if (map.nodes.length > NETWORK_NODE_CEILING) return { rejected: tooMany(map.nodes.length, 'nodes and boxes', NETWORK_NODE_CEILING) };
  if (map.edges.length > NETWORK_EDGE_CEILING) return { rejected: tooMany(map.edges.length, 'lines', NETWORK_EDGE_CEILING) };
  return drawnOn(map, columns, shapes, layout, width);
}

/** The last answer again while every part it was made of is the same. */
function useKept<Answer>(parts: readonly unknown[], make: () => Answer): Answer {
  const kept = useRef<{ readonly parts: readonly unknown[]; readonly answer: Answer }>();
  const last = kept.current;
  if (!last || last.parts.length !== parts.length || !last.parts.every((part, at) => Object.is(part, parts[at]))) kept.current = { parts, answer: make() };
  return kept.current!.answer;
}

function OpenMap({ props, layout }: { readonly props: Props; readonly layout: NetworkAutoLayout }): JSX.Element {
  const { maps, viewId = 'network', keyField, width = 420, height = 340, onEmit, edges, edgePress, edgeKinds, node: slot, nodeChannels: channels = NO_CHANNELS } = props;
  const { drawing } = maps;
  const textScale = useTextScale();
  // while the next rows load, the path of the map before stays as it was, and with it the focus
  const last = useRef<Ready>();
  const path = useRef<NetworkSurfaceFrame>();
  if (maps.status !== 'loading') last.current = maps.status === 'ready' ? maps : undefined;
  const open = last.current, map = open?.map;
  const columns = useMemo((): NetworkColumns => open?.columns ?? { key: keyField, source: 'source', target: 'target' }, [open?.columns, keyField]);

  const marks = useMemo(() => map && marksOn(map, columns, props), [map, columns, props.nodes, props.edges]);
  // read from all rows, as without a map: a kind keeps its line on every map, and the legend stays
  const kinds = useMemo(() => edgeKinds?.read(edges, textScale, true), [edgeKinds, edges, textScale]);
  const onMap = useMemo(() => (kinds && map && marks ? kindsOnMap(kinds, map, marks, edges) : kinds), [kinds, map, marks, edges]);
  const given: VizNetworkProps = { ...props, nodes: marks?.nodes ?? [], edges: marks?.edges ?? [], walk: undefined };
  const rows = useReading(props);
  const reading = useMemo(() => (map && marks ? readingOn(map, marks, rows) : rows), [map, marks, props.selection, props.edgeSelection]);

  const { shapes, thrown } = shapesOf(given, textScale);
  const found = useKept([open, layout, width, ...shapes.flatMap((shape) => ('r' in shape ? [shape.r, null] : [shape.width, shape.height]))], () => open && drawnMap(open, shapes, layout, width));
  const none = useMemo(() => emptyOn(map, columns, layout), [map, columns, layout]);
  const shown = found && !('rejected' in found) ? found : none;
  // while rows load the empty picture is as large as the map before, so a person finds the map where they scrolled it
  const waiting = useMemo((): DrawnNetwork => ({ ...none, map: shown.map!, viewBox: shown.viewBox }), [none, shown]);
  const drawn = maps.status === 'loading' ? waiting : shown;
  const unavailable = maps.status === 'loading' ? 'The map is loading.'
    : maps.status === 'refused' ? cannot(maps.rejected)
      : found && 'rejected' in found ? cannot(found.rejected) : undefined;

  // ── what is said ───────────────────────────────────────────────────────────
  const frame = useMemo((): MapParts['frame'] => {
    // a box is known by its way in. One that a row describes has the name of that row, any other its own level value
    const described = (key: unknown, path: readonly unknown[] | undefined) => {
      const node = marks?.nodeOf(key);
      return node && (path === undefined || map!.boxRow(path) >= 0) ? node : undefined;
    };
    const nameOf: NameOf = (key, path) => { const node = described(key, path); return node ? nodeName(node) : plainName(key); };
    return {
      boxes: networkBoxes, silent: !onEmit, nameOf,
      wordsOf: (key, path) => { const node = described(key, path); return node ? nodeWords(slot, node, { textScale, channels }) : plainName(key); },
    };
  }, [map, marks, slot, channels, textScale, !onEmit]);

  // ── what a gesture does ────────────────────────────────────────────────────
  const voices = useRef<MapVoices>({});
  // a kind is let go of on the map too, also where no edge can be pressed
  const edgeVoice = edgePress?.emit ?? edgeKinds?.emit;
  useIsomorphicLayoutEffect(() => { voices.current = { nodes: onEmit, edges: edgeVoice }; });
  const act = useMemo(() => {
    const send = drawing.bind(columns, Boolean(edgeVoice), () => voices.current);
    const pressed = Boolean(edgePress);
    return ((gesture, on) => {
      const mark = 'mark' in gesture ? gesture.mark : undefined;
      return !pressed && mark && 'edge' in mark && !linesUnder(on.edges.find(({ edge }) => edge === mark.edge)!) ? Promise.resolve({ kind: 'unavailable' }) : send(gesture, on);
    }) satisfies MapParts['act'];
  }, [drawing, JSON.stringify(columns), Boolean(edgeVoice), Boolean(edgePress)]);
  const inside: MapParts = {
    title: `node-link of ${keyField} nodes in boxes`,
    desc: `view ${viewId}: ${onEmit ? 'press a box to open it, or a node to select it' : 'a map of boxes'}`,
    unavailable, frame, act,
    hint: (mark) => ('node' in mark ? onEmit && !map!.nodes[mark.node]!.box?.inside : edgePress && !map!.edges[mark.edge]!.rows) ? 'click to select or let go' : false,
    selectedIn: networkSelectedInside,
    saidAbove: (now) => networkSteps(now).notices.map(({ words }) => words),
    around(picture, now) {
      if (maps.status !== 'loading') path.current = now;
      return (
        <div className="vzf-net-maps" style={{ '--vzf-net-height': `${height}px` } as CSSProperties}>
          {map && <NetworkPath frame={path.current!} act={act} />}
          {unavailable && <p className="vzf-chart-refusal" role={maps.status === 'loading' ? undefined : 'status'}>{unavailable}</p>}
          {picture}
        </div>
      );
    },
  };
  return <Drawing props={given} reading={reading} drawn={drawn} kinds={onMap} textScale={textScale} misshapen={thrown} inside={inside} />;
}
