/**
 * `<VizNetwork>` — THE NODE-LINK: TWO TABLES ON ONE FRAME. The nodes carry
 * their layout positions, the edges carry BOTH of their endpoints, and ONE
 * pair of linear scales — computed over the UNION of the node positions and
 * the edge endpoints — places every mark of both. That shared pair IS the
 * frame, and it is the whole reason this is one component taking two props
 * rather than two components stacked: two independently scaled charts would
 * put a link's end somewhere its node is not.
 *
 * The law it follows is the transform-ownership rule — the chart draws what it
 * is given. It runs NO layout: the positions arrive as ordinary columns,
 * written by the `layout` builtin at an act's slot and carried onto the edges
 * by `bringOver`, so what is on screen is what is in the trace. It declares no
 * size ceiling either — how many nodes one SVG frame can carry is the
 * WRAPPER's judgement (`networkRenderer`), never a fact about this component.
 *
 * Selection is the contract's clause-addressable fold, read exactly as
 * `<VizScatter>` reads it (dim-not-hide, self-excluded) — and since the frame
 * folds PER LAYER (protocol 1.8) it arrives as TWO props, because two tables
 * are judged here: `selection` is the NODES layer's fold, judged on the node
 * rows, and `edgeSelection` is the EDGES layer's, judged on the edge rows
 * beside the two-ends rule (absent = a 1.7 host, and the links are judged by
 * their ends alone, as they always were) — plus ONE reading no
 * other chart has: the WALK (protocol 1.3). Alt/option on a node asks for that
 * node and everything it links to; the SESSION walks the edges and records the
 * ids, and this chart reads them back to light the walked set. The ask goes out
 * on the EDGES layer's voice (their columns are what the clause names), the
 * answer comes back on the frame's fold, and the two ends of one act are
 * therefore two addresses — which is the whole reason `walk` is a prop of its
 * own and not another `onEmit`.
 *
 * WHICH walk is the host's to choose (protocol 1.4, `walk.question`): one or
 * two hops of ego, a whole component, or a PATH — and a path takes two nodes,
 * so it takes two gestures. The chart holds NO state for that: the first
 * alt-click lands the seed's own neighbourhood (something to see), and the
 * second reads the live seed back off the FOLD and asks for the path from it.
 * A gesture whose memory lived in a `useState` here would answer differently
 * after a seek than the trace says it did.
 *
 * HOVER is the one
 * thing here that is local state and NOT a selection: hovering a node keeps
 * it, the edges touching it and their far endpoints bright and dims the rest —
 * and emits nothing at all, because hover records nothing (contract/README.md,
 * "hover is the case that settles the rule"). The pointer and the keyboard are
 * TWO sources of that one highlight and they keep their own slots: a mouse
 * crossing a mark and leaving must not clear the neighbourhood a focus ring is
 * still promising.
 *
 * First customers: `networkRenderer` (the first first-party renderer to
 * declare `canLayer`) and the CDC demo's disease network.
 */
export type { NetworkNode, NetworkEdge, NetworkWalk, NetworkWalkQuestion, VizNetworkProps } from './VizNetwork/types.js';
export { VizNetwork } from './VizNetwork/chart.js';
