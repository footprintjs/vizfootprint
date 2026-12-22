/**
 * THE CLASSIC DRAWING: straight lines from middle to middle under circles that are each a tab stop. It is what a
 * network that uses no new part draws, and `classic.bytes.test.tsx` holds it to 11.2.0 byte for byte.
 */
import type { VizNetworkProps, NetworkNode, NetworkEdge } from './types.js';
import { type JSX, useMemo, useRef, useState } from 'react';
import { useMarkWarnings } from '../frameWarnings/markWarnings.js';
import { radiusOf, degreeOf, nearOf, PAD, gestureDesc, nodeLabel, captionY, captionAnchor } from './layout.js';
import { useReading } from './reading.js';
import { walkGesture } from './walkGesture.js';
import { dimClass, inSet, markClass } from '../../primitives/useSelection.js';
import { useMarkScreen, markOutline } from '../markScreen.js';
import { numberText } from '../../primitives/amount.js';
import { useChartDescription } from '../../chartContext/useChartDescription.js';
import { toggleInSetEmission, clickEmission } from '../../primitives/pointSelect.js';
import { usePlotLocator, type MarkAnswer, drawnBox, circleBox, topmostAt, circleHolds } from '../locate/index.js';
import { slotValue } from '../../primitives/slotValues.js';
import { noValueNote } from '../../primitives/scales.js';
import { MarginNotes } from '../frameWarnings/MarginNotes.js';

export function ClassicNetwork(props: VizNetworkProps): JSX.Element {
  const reading = useReading(props);
  const { nodes, edges, frame, set, drawnSet, reached: ego } = reading;
  const omitted = props.nodes.length - nodes.length + props.edges.length - edges.length;
  const { noValue, groups, report } = useMarkWarnings([], { noValue: omitted });
  const { viewId = 'network', keyField, selection, edgeSelection, onEmit, walk, width = 420, height = 340 } = props;
  const radius = radiusOf(props.nodeRadius);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // HOVER is local and unrecorded: it never leaves the component, so it needs
  // no capability and lands no commit (contract/types.ts, `RendererCallbacks.hover`).
  // TWO slots, one highlight: each affordance clears only what it set, so a
  // pointer crossing a mark cannot cancel a keyboard user's focus ring. The
  // pointer wins while it is over a mark, and leaving gives focus its own back.
  const [pointed, setPointed] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);

  const screenMark = useMarkScreen(props.screen, svgRef, ['network', viewId, keyField], props.nodes.length);
  const degree = useMemo(() => degreeOf(edges), [edges]);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n] as const)), [nodes]);

  // WHY the hover is narrowed to the frame: a removed circle fires no
  // mouseleave and no blur, so a filter act can leave an id here naming a node
  // these rows no longer carry — and `neighbourhoodOf` would then dim every
  // surviving mark with nothing under the pointer, which is the one state its
  // own contract forbids. A hover the frame does not carry is not a hover.
  const held = pointed ?? focused;
  const hovered = held !== null && byId.has(held) ? held : null;
  const near = nearOf(hovered, edges);
  const title = props.ariaLabel ?? `node-link of ${numberText(nodes.length)} ${keyField} nodes and ${numberText(edges.length)} links`;
  // Positions are layout coordinates. No quantitative field or axis is implied.
  useChartDescription(() => ({
    viewId, kind: 'network', title,
    channels: { node: { field: keyField }, walk: walk && { field: walk.field } },
    marks: nodes.length + edges.length, omitted, selection, outline: set,
    hover: { hovered: hovered === null ? null : new Set([hovered]) },
    actions: nodes.length ? ['hover', ...(onEmit ? ['select'] : []), ...(walk ? ['walk'] : [])] : [],
    details: { nodes: nodes.length, edges: edges.length, edgeClauses: edgeSelection?.clauses.size, walkedNodes: ego?.size },
  }));

  const nodeIsBright = (node: NetworkNode): boolean => reading.nodeSurvives(node.id) && (near === null || near.has(node.id));
  const edgeIsBright = (edge: NetworkEdge): boolean => reading.edgeSurvives(edge) && (hovered === null || edge.source === hovered || edge.target === hovered);

  const emit = (key: unknown, additive: boolean): void => {
    // the VizMap rule: a plain click selects (and clears on the selected one),
    // shift/⌘/ctrl toggles the node in this view's own SET (SET-1)
    onEmit?.(additive ? toggleInSetEmission(keyField, key, set) : clickEmission(keyField, key, set));
  };

  const asks = walk && walkGesture(walk, reading.walked, reading.seed);

  // WHERE IS IT ON SCREEN (`./locate`): a node by its id, the circle drawn for it, read only when the host asks.
  // The positions are the layout's, not a scale the chart draws, so a value or a range has no place here; a link
  // takes no press, so it is no mark. A press lands where the node is drawn on top: a node a later one covers
  // at its centre would hand that press to the other, so it is not answered.
  usePlotLocator(props.locate, svgRef, () => ({
    plot: { left: PAD.l, right: width - PAD.r, top: PAD.t, bottom: height - PAD.b },
    mark: (name): MarkAnswer => {
      if (name.by !== 'row') return { missing: 'not-answered' };
      const node = nodes.find((n) => n.id === name.id);
      return node === undefined ? { missing: props.nodes.some((n) => n.id === name.id) ? 'not-drawn' : 'no-mark' } : drawnBox(circleBox(frame.x(node.x), frame.y(node.y), radius));
    },
    // nodes may overlap: a press lands on the last drawn circle that holds the point, and acts on its id
    onTop: (name, at) => nodes[topmostAt(nodes, at, (n, p) => circleHolds(frame.x(n.x), frame.y(n.y), radius, p))]?.id === (name as { readonly id: string }).id,
  }));

  /**
   * ONE reader for both affordances (pointer and keyboard), so a keyboard user
   * reaches every gesture a mouse does. Alt/option ASKS THE WALK — one gesture,
   * one commit; alt on the node already walked FROM clears it (the point's own
   * click-again rule). Without a walk door the modifier is not a gesture here
   * and the click selects, which is the honest answer for a frame that carries
   * no links.
   */
  // WHAT IS SENT is a key and never its text: the node's own (`slotValue`, the one owner) for a press, and the
  // same key as the edges hold it for a walk. The text id only names the node on this frame.
  const act = (node: NetworkNode, mod: { readonly altKey: boolean; readonly shiftKey: boolean; readonly metaKey: boolean; readonly ctrlKey: boolean }): void => {
    if (mod.altKey && asks) asks.send(node);
    else emit(slotValue(node.id, node.cell), mod.shiftKey || mod.metaKey || mod.ctrlKey);
  };

  return (
    <><svg
      ref={svgRef}
      className={`vzf-chart vzf-network${props.className ? ' ' + props.className : ''}`}
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label={title + noValueNote(noValue)}
    >
      {/* WHY the GESTURE and not the counts: a node's own `aria-label` wins over
          its `<title>` under accname, so "click to clear" reaches a tooltip and
          no assistive technology — the `<desc>` is the only place it can be
          said. The counts are already on the svg's own label, and the
          PROVENANCE is not this chart's to claim: it draws what it is given. */}
      <desc>{gestureDesc(viewId, keyField, walk)}</desc>
      {/* links UNDER nodes — DOM order is paint order, and the nodes are the marks that take the tab */}
      <g className="vzf-net-links">
        {edges.map((e, i) => {
          // an en dash and not an arrow: nothing DRAWN here is directed, whatever the
          // relations declare — the mark has no arrowhead, the degree folds in and
          // out into one number, and the layout read an UNDIRECTED graph
          const pair = `${e.source} — ${e.target}`;
          const stroke = props.colorOfEdge?.(e);
          const strokeDasharray = props.edgeDashOf?.(e);
          // Inline paint overrides the theme without replacing selection or dimming styles.
          const style = stroke === undefined && strokeDasharray === undefined ? undefined : { stroke, strokeDasharray };
          const key = `${e.source}·${e.target}·${i}`;
          const shared = { className: `vzf-net-link${dimClass(edgeIsBright(e))}`, role: 'img', 'aria-label': pair, style };
          // a coincident-endpoint edge is a SELF-LOOP: drawn as a segment it is
          // zero-length and paints nothing (butt linecap), so the counts would
          // report a link the frame never showed
          return e.sx === e.tx && e.sy === e.ty ? (
            <circle key={key} {...shared} fill="none" cx={frame.x(e.sx)} cy={frame.y(e.sy) - radius} r={radius}>
              <title>{pair}</title>
            </circle>
          ) : (
            <line key={key} {...shared} x1={frame.x(e.sx)} y1={frame.y(e.sy)} x2={frame.x(e.tx)} y2={frame.y(e.ty)}>
              <title>{pair}</title>
            </line>
          );
        })}
      </g>
      <g className="vzf-net-nodes">
        {nodes.map((n, i) => {
          const isSel = inSet(n.id, drawnSet);
          const links = degree.get(n.id) ?? 0;
          const label = nodeLabel(n, links);
          const fill = props.colorOfNode?.(n);
          const cx = frame.x(n.x), cy = frame.y(n.y);
          return (
            <circle
              // the index is the same defence the links carry: a nodes table
              // that is not one row per key would otherwise give React two
              // children with one key, and it would reuse one for both
              key={`${n.id}·${i}`}
              ref={cx >= radius && cx <= width - radius && cy >= radius && cy <= height - radius ? screenMark?.({
                address: [n.id], label: props.showNodeLabels ? n.label ?? n.id : n.id,
                measure: links, outline: markOutline(isSel, set.exclude),
              }) : undefined}
              className={`vzf-dot${markClass(n.id, drawnSet)}${dimClass(nodeIsBright(n))}`}
              cx={cx}
              cy={cy}
              r={radius}
              fill="var(--vzf-brand)"
              style={fill === undefined ? undefined : { fill }}
              role="button"
              tabIndex={0}
              aria-pressed={isSel && !set.exclude}
              aria-label={`${label}${isSel && set.exclude ? ' — excluded' : ''}`}
              data-node={n.id}
              onMouseEnter={() => setPointed(n.id)}
              onMouseLeave={() => setPointed(null)}
              onFocus={() => setFocused(n.id)}
              onBlur={() => setFocused(null)}
              onClick={(e) => act(n, e)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                act(n, e);
              }}
            >
              <title>{`${label} · click to ${isSel ? 'clear' : 'select'}${asks ? ` · alt-click ${asks.words(n.id)}` : ''}`}</title>
            </circle>
          );
        })}
      </g>
      {props.showEdgeLabels && (
        <g className="vzf-net-edge-labels" aria-hidden="true" pointerEvents="none">
          {edges.map((e, i) => {
            if (!e.label?.trim()) return null;
            const x = frame.x((e.sx + e.tx) / 2);
            const y = frame.y((e.sy + e.ty) / 2);
            const loop = e.sx === e.tx && e.sy === e.ty;
            return (
              <text
                key={`${e.source}·${e.target}·${i}`}
                className={`vzf-net-edge-label${dimClass(edgeIsBright(e))}`}
                x={x}
                y={captionY(y, loop ? radius * 2 + 20 : 6, loop ? radius + 28 : 14, height)}
                textAnchor={captionAnchor(x, width)}
                aria-hidden="true"
                pointerEvents="none"
              >{e.label}</text>
            );
          })}
        </g>
      )}
      {props.showNodeLabels && (
        <g className="vzf-net-node-labels" aria-hidden="true" pointerEvents="none">
          {nodes.map((n, i) => {
            const label = n.label ?? n.id;
            if (!label.trim()) return null;
            const x = frame.x(n.x);
            const y = frame.y(n.y);
            return (
              <text
                key={`${n.id}·${i}`}
                className={`vzf-net-node-label${dimClass(nodeIsBright(n))}`}
                x={x}
                y={captionY(y, radius + 6, radius + 14, height)}
                textAnchor={captionAnchor(x, width)}
                aria-hidden="true"
                pointerEvents="none"
              >{label}</text>
            );
          })}
        </g>
      )}
      <MarginNotes groups={groups} x={PAD.l} y={PAD.t} />
    </svg>{report}</>
  );
}
