import type { VizNetworkProps, NetworkNode, NetworkEdge } from './types.js';
import { type JSX, useMemo, useRef, useState } from 'react';
import { placedNode, placedEdge } from '../positions/network.js';
import { useMarkWarnings } from '../frameWarnings/markWarnings.js';
import {
  radiusOf, withoutWalks, frameOf, degreeOf, nearOf, landedWords, walkWords, PAD, askOf,
  descGesture, nodeLabel, captionY, captionAnchor,
} from './layout.js';
import { selfSelectedNeighbourhood, type SelfSelectedNeighbourhood } from '../../contract/selection.js';
import { useBrightPredicate, selectedSet, dimClass, inSet, markClass } from '../../primitives/useSelection.js';
import { setAsDrawn } from '../../primitives/heldValues.js';
import { useMarkScreen, markOutline } from '../markScreen.js';
import { numberText } from '../../primitives/amount.js';
import { useChartDescription } from '../../chartContext/useChartDescription.js';
import { toggleInSetEmission, clickEmission, walkEmission, toggleWalkEmission } from '../../primitives/pointSelect.js';
import { usePlotLocator, type MarkAnswer, drawnBox, circleBox, topmostAt, circleHolds } from '../locate/index.js';
import { slotValue } from '../../primitives/slotValues.js';
import { noValueNote } from '../../primitives/scales.js';
import { MarginNotes } from '../frameWarnings/MarginNotes.js';

export function VizNetwork(props: VizNetworkProps): JSX.Element {
  const nodes = useMemo(() => props.nodes.filter(placedNode), [props.nodes]);
  const edges = useMemo(() => props.edges.filter(placedEdge), [props.edges]);
  const omitted = props.nodes.length - nodes.length + props.edges.length - edges.length;
  const { noValue, groups, report } = useMarkWarnings([], { noValue: omitted });
  const { viewId = 'network', keyField, selection, edgeSelection, onEmit, walk, width = 420, height = 340 } = props;
  const question = walk?.question;
  const radius = radiusOf(props.nodeRadius);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // HOVER is local and unrecorded: it never leaves the component, so it needs
  // no capability and lands no commit (contract/types.ts, `RendererCallbacks.hover`).
  // TWO slots, one highlight: each affordance clears only what it set, so a
  // pointer crossing a mark cannot cancel a keyboard user's focus ring. The
  // pointer wins while it is over a mark, and leaving gives focus its own back.
  const [pointed, setPointed] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);

  // THE WALK ALREADY LANDED reads back off the fold: its `ids` are the ANSWER a
  // gesture recorded, so the ego net on screen is the one that walk found and
  // not the one today's rows would give (contract/selection.ts,
  // `selfSelectedNeighbourhood`).
  const walked = selection === undefined ? null : selfSelectedNeighbourhood(selection);
  const ego = useMemo(() => (walked === null ? null : new Set(walked.ids.map(String))), [walked]);

  // WHY the walk is taken OUT of the row predicate: it is a clause over the
  // EDGES table — "both endpoints in the set" — and a node row carries no
  // endpoint column, so folding it in would judge every node against columns it
  // does not have and dim the whole frame. The nodes READ the set instead
  // (`ego` above); the links are narrowed by the host, which owns the rows.
  const bright = useBrightPredicate(useMemo(() => withoutWalks(selection), [selection]));
  // THE EDGES' OWN FOLD (protocol 1.8), judged on the edge rows. No `withoutWalks` here: the
  // walk is a clause over THESE rows' columns, and on this fold it is the SELF clause
  // (`brightPredicate` skips it) — a walk that reached here from another frame is a
  // judgement the edge rows can answer. `null` for a 1.7 host, and then no row is asked.
  const edgeBright = useBrightPredicate(edgeSelection);
  const set = selectedSet(undefined, selection);
  const drawnSet = setAsDrawn(set, props.nodes.map(({ id, cell }) => ({ name: id, cell })));

  // The frame is render-INVARIANT — it depends on the rows and the box, never
  // on the hover — so it is derived once and not on every pointer crossing.
  // …which is why a given domain enters the memo as its four NUMBERS and not as the prop: a host folds a
  // FRESH `{x, y}` object at every update, so a dependency on its identity would recompute the frame on
  // every pointer crossing — exactly what the line above says this does not do.
  const [dx0, dx1] = [props.domain?.x?.[0], props.domain?.x?.[1]];
  const [dy0, dy1] = [props.domain?.y?.[0], props.domain?.y?.[1]];
  const frame = useMemo(() => frameOf(nodes, edges, width, height, props.domain), [nodes, edges, width, height, dx0, dx1, dy0, dy1]);
  const screenMark = useMarkScreen(props.screen, svgRef, ['network', viewId, keyField], props.nodes.length);
  const degree = useMemo(() => degreeOf(edges), [edges]);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n] as const)), [nodes]);

  /**
   * Each node folded through the clause predicates ONCE. WHY a map and not a
   * call per reader: an edge asks about both of its ends, so a hub of degree
   * 500 would have its row folded 501 times for an answer that cannot differ.
   * `?? true` keeps today's law — an endpoint the frame does not carry, or a
   * node with no row, is no evidence to dim by. The ego set is folded in HERE
   * and not at the node mark, so a link is as bright as its two ends by the
   * same answer the nodes are.
   */
  const brightById = useMemo(
    () => new Map(nodes.map((n) => [n.id, (bright && n.row ? bright(n.row) : true) && (ego === null || ego.has(n.id))] as const)),
    [nodes, bright, ego],
  );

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

  /** Does this node survive the OTHER views' clauses? No row is no evidence, so it stays bright. */
  const survivesById = (id: string): boolean => brightById.get(id) ?? true;

  const nodeIsBright = (node: NetworkNode): boolean => survivesById(node.id) && (near === null || near.has(node.id));

  /**
   * The live walk's seed as the frame spells node ids, or `null` when no walk
   * is in force — ONE owner of that reading, read by the focus below and by
   * both alt-click gestures.
   *
   * WHY the null guard: `null` is the recorded sentinel for a walk whose seed
   * is UNNAMED (a clause with no commit behind it — `vizfootprint/data`'s
   * `NeighbourhoodValueBody.seed`), and without it a node whose key is the
   * STRING "null" would wear that walk's focus.
   */
  const liveSeed: string | null = walked === null || walked.seed === null ? null : String(walked.seed);

  /**
   * The live walk, when THIS node is the one it started from — `null` for every
   * other node. Its own gesture is the one that CLEARS the walk, and the body
   * comes back with the answer so the words can name the walk being cleared
   * ({@link landedWords}) without asking the picker.
   *
   * `liveSeed === id` is the whole test: a node id is a string here, so a walk
   * with no named seed (`liveSeed === null`) matches no node.
   */
  const walkedFrom = (id: string): SelfSelectedNeighbourhood | null => (liveSeed === id ? walked : null);
  /** Does this link's OWN row survive the edges layer's fold? No fold, or no row, is no evidence — it stays bright (the `survivesById` rule, on the other table). */
  const survivesOwnFold = (edge: NetworkEdge): boolean => edgeBright === null || edge.row === undefined || edgeBright(edge.row);

  const edgeIsBright = (edge: NetworkEdge): boolean =>
    survivesById(edge.source) && survivesById(edge.target) && survivesOwnFold(edge) && (hovered === null || edge.source === hovered || edge.target === hovered);

  const emit = (key: unknown, additive: boolean): void => {
    // the VizMap rule: a plain click selects (and clears on the selected one),
    // shift/⌘/ctrl toggles the node in this view's own SET (SET-1)
    onEmit?.(additive ? toggleInSetEmission(keyField, key, set) : clickEmission(keyField, key, set));
  };

  /**
   * Is this frame asking for a PATH, and is there a seed to run one FROM? Then
   * the next alt-click names the far end.
   *
   * The seed comes off the FOLD, whatever derivation landed it: a picker moved
   * to `'path'` while an ego walk is in force runs the path from THAT walk's
   * seed, because the chart remembers no click and the trace is the only thing
   * that can say where the reader is. `label` is the seed as this frame spells
   * ids; `seed` is the DATA-space value the fold recorded, which is what the
   * emission has to carry.
   */
  const pathFrom: { readonly label: string; readonly seed: unknown } | null =
    question?.derivation === 'path' && walked !== null && liveSeed !== null ? { label: liveSeed, seed: walked.seed } : null;

  /**
   * The alt-click's own words for ONE node, or nothing at all where the
   * modifier is not a gesture (no walk door). Three states in path mode,
   * because a path is asked in two clicks and the reader must be told which
   * one they are about to make; one state everywhere else.
   */
  const walkTitle = (id: string): string => {
    if (walk === undefined) return '';
    // the CLEAR arm names the walk IN FORCE and not the one the picker is set to: the two can
    // disagree (a walk arrives from a seek, an agent or a saved picture), and what this click
    // clears is what is on screen — so the words come off the landed body (`landedWords`).
    const clearing = walkedFrom(id);
    if (clearing !== null) return ` · alt-click to clear ${landedWords(clearing)}`;
    if (pathFrom !== null) return ` · alt-click for the path from ${pathFrom.label}`;
    if (question?.derivation === 'path') return ' · alt-click to start a path here';
    return ` · alt-click for ${walkWords(question)}`;
  };

  /**
   * ONE reader for both affordances (pointer and keyboard), so a keyboard user
   * reaches every gesture a mouse does. Alt/option ASKS THE WALK — one gesture,
   * one commit; alt on the node already walked FROM clears it (the point's own
   * click-again rule). Without a walk door the modifier is not a gesture here
   * and the click selects, which is the honest answer for a frame that carries
   * no links.
   *
   * The PATH's second click is the one asymmetry, and it reads the seed off the
   * fold rather than remembering it: `pathFrom` is the live walk's own seed, so
   * the gesture after a seek asks about the walk the trace shows.
   */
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

  // WHAT IS SENT is a key and never its text: the node's own (`slotValue`, the one owner) for a press, and the
  // same key as the edges hold it for a walk. The text id only names the node on this frame.
  const act = (node: NetworkNode, mod: { readonly altKey: boolean; readonly shiftKey: boolean; readonly metaKey: boolean; readonly ctrlKey: boolean }): void => {
    if (mod.altKey && walk !== undefined) {
      const key = walk.keyOf === undefined ? slotValue(node.id, node.cell) : walk.keyOf(node);
      if (pathFrom !== null && pathFrom.label !== node.id) walk.emit(walkEmission(walk.field, pathFrom.seed, { derivation: 'path', to: key }));
      else walk.emit(toggleWalkEmission(walk.field, key, liveSeed, askOf(question)));
    } else emit(slotValue(node.id, node.cell), mod.shiftKey || mod.metaKey || mod.ctrlKey);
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
      {/* the DEFAULT question's sentence is unchanged, word for word: a gesture that did not change may not read as though it did */}
      <desc>{`view ${viewId}: click a node to filter ${keyField}; click it again to clear${walk === undefined ? '' : `; alt-click (or alt+Enter) a node ${descGesture(question)}`}`}</desc>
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
              <title>{`${label} · click to ${isSel ? 'clear' : 'select'}${walkTitle(n.id)}`}</title>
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
