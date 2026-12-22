/**
 * FROM A GESTURE ON A DRAWN NETWORK TO ONE ORDINARY ACT. A mark is named by its
 * position in the picture, and the act carries the key cells the rows hold.
 * The table of gestures and acts is in `./README.md`.
 */
import type { Cause } from '../cause/index.js';
import { clauseFromWire, matchesClause, neighbourhoodValueFromWire, type PredicateClause } from '../data/index.js';
import { createPointIndex } from '../interaction/pointIndex.js';
import type { NetworkColumns } from '../network/network.js';
import type { NetworkMark, NetworkPicture, PictureEdge } from '../network/picture/types.js';
import type { PickRegion } from '../selection/picking/types.js';
import { bindMarkPicker } from './bindMarkPicker.js';
import { clearAllAction } from './clearAll.js';
import { selectionsOf, type DispatchPort } from './markKey.js';
import type { DispatchAction, DispatchResult, SelectionInfo, WalkAsk } from './types.js';
import type { DispatchOptions } from './types/dispatch.js';
import { clearAction } from './wire.js';

/** Experimental. What a person did on the drawing. New kinds may join this list. */
export type NetworkGesture =
  /** A press. Without a mark it was on empty space. */
  | { readonly kind: 'press'; readonly mark?: NetworkMark | undefined }
  /** Ask for the edges around a node. `walk` names which walk, as `select` takes it: one step around when absent. */
  | { readonly kind: 'walk'; readonly mark: NetworkMark; readonly walk?: WalkAsk }
  /** Draw around nodes, in the picture's own pixels. */
  | { readonly kind: 'area'; readonly region: PickRegion }
  | { readonly kind: 'clear' };

/** Experimental. What became of a gesture. Only `dispatched` reached the session, and its result may be a refusal in words. */
export type NetworkAnswer =
  /** `miss`: nothing there, or nothing to let go. `invalid`: an area no index can read. `unavailable`: no edge layer was named. */
  | { readonly kind: 'miss' | 'invalid' | 'unavailable' }
  | { readonly kind: 'dispatched'; readonly result: DispatchResult };

/** Experimental. */
export interface NetworkBinding {
  /** The layers the acts land on, as the dashboard addresses them. Without `edges` a network's edges take no act. */
  readonly views: { readonly nodes: string; readonly edges?: string };
  /** The columns `networkOf` read. */
  readonly columns: NetworkColumns;
  /** The picture that is drawn now. */
  readonly picture: () => NetworkPicture | undefined;
  /**
   * What is selected now, for a host that has only `dispatch`: the overview's `activeSelections`.
   * A session answers for itself. With neither, a second press selects again.
   */
  readonly selections?: () => readonly SelectionInfo[];
}

type Select = Extract<DispatchAction, { verb: 'select' }>;
type Match = Extract<Select, { exclude?: boolean }>;
/** An act before it has its cause, and how to tell that what it asks for is chosen already. */
interface Ask {
  readonly act: (cause: Cause) => Exclude<Select, { clear: unknown }>;
  readonly intent: string;
  readonly release: string;
  readonly chosen: (clause: PredicateClause, selection: SelectionInfo) => boolean;
}

const same = (a: unknown, b: unknown): boolean => matchesClause({ key: a }, { kind: 'point', field: 'key', value: b });

/** One row by its key. It is chosen when it is the ONE value selected: one of several is narrowed to, as the charts do. */
const askOne = (viewId: string, field: string, value: unknown, what: 'node' | 'edge'): Ask => ({
  act: (cause) => ({ verb: 'select', viewId, field, value, cause }),
  intent: `Select ${what === 'node' ? 'a node' : 'an edge'}`,
  release: `Let go of the selected ${what}`,
  chosen: (clause) => (clause.kind === 'point' || (clause.kind === 'match' && clause.values.length === 1 && !clause.exclude))
    && clause.field === field && matchesClause({ [field]: value }, clause),
});

/** Every row that names two ends, for an edge with no key of its own. The intent says how many lines that is. */
function askEnds(viewId: string, { source, target }: NetworkColumns, drawn: NetworkPicture, edge: PictureEdge): Ask {
  const key = (node: number) => drawn.nodes.find((n) => n.node === node)!.key;
  const between = (from: number, to: number) => drawn.edges.filter((e) => e.source === from && e.target === to).length;
  const ends = [key(edge.source), key(edge.target)] as [string, string]; // a side may hold any plain key; the act's type names the common one
  // with a direction the other way round is another tie, and an edge to itself has no other way round
  const reversed = edge.arrow || edge.source === edge.target ? 0 : between(edge.target, edge.source);
  return {
    act: (cause) => ({ verb: 'select', viewId, fields: [source, target], values: ends, cause }),
    intent: `Select every edge from one node to another · ${between(edge.source, edge.target)} drawn${reversed ? ` · not the ${reversed} whose rows name them the other way round` : ''}`,
    release: 'Let go of the selected edges',
    chosen: (clause) => clause.kind === 'cell' && clause.fields.includes(source) && clause.fields.includes(target)
      && clause.value?.some(Array.isArray) === false && matchesClause({ [source]: ends[0], [target]: ends[1] }, clause),
  };
}

function askWalk(viewId: string, field: string, seed: unknown, walk: WalkAsk | undefined): Ask {
  const { derivation = 'ego', hops = 1, to }: { derivation?: string; hops?: number; to?: unknown } = walk ?? {};
  return {
    act: (cause) => ({ verb: 'select', viewId, field, seed, ...(walk && { walk }), cause }),
    intent: `Walk from a node · ${derivation}`,
    release: 'Let go of the walk',
    chosen: (_, { value }) => {
      const asked = neighbourhoodValueFromWire(value);
      // the hops of the other walks are an answer, not part of the question
      return asked !== null && asked.derivation === derivation && same(seed, asked.seed)
        && (derivation !== 'ego' || asked.hops === hops) && (derivation !== 'path' || same(to, asked.to));
    },
  };
}

/**
 * Experimental. One binding for the life of a drawing: it reads the picture at each gesture. Gestures land one after
 * the other, so a double press selects and lets go, whatever the first one waits for.
 *
 * ```ts
 * const act = bindNetwork(session, { views: { nodes: 'items', edges: 'steps' }, columns, picture: () => picture });
 * await act({ kind: 'press', mark: picture.markAt({ x: 40, y: 12 }, 6) }, { requestedBy: 'user', computedBy: 'user' });
 * // → { kind: 'dispatched', result: { ok: true, … } }, or { kind: 'miss' }
 * ```
 */
export function bindNetwork(session: DispatchPort, { views, columns, picture, selections }: NetworkBinding) {
  const layers = [views.nodes, ...(views.edges === undefined ? [] : [views.edges])];
  let last: Promise<unknown> = Promise.resolve();
  const inForce = () => (selectionsOf(session) ?? selections?.())?.filter(({ viewId }) => layers.includes(viewId));

  function askFor(drawn: NetworkPicture, mark: NetworkMark, walk: false | { readonly walk?: WalkAsk }): Ask | 'miss' | 'unavailable' {
    const { edges } = views;
    if ('node' in mark) {
      const node = drawn.nodes.find((n) => n.node === mark.node);
      if (!node) return 'miss';
      if (!walk) return askOne(views.nodes, columns.key, node.key, 'node');
      return edges === undefined ? 'unavailable' : askWalk(edges, columns.source, node.key, walk.walk);
    }
    const edge = drawn.edges.find((e) => e.edge === mark.edge);
    if (!edge) return 'miss';
    if (edges === undefined) return 'unavailable';
    return columns.edgeKey !== undefined && edge.key != null ? askOne(edges, columns.edgeKey, edge.key, 'edge') : askEnds(edges, columns, drawn, edge);
  }

  async function send(ask: Ask, cause: Omit<Cause, 'intent'>, options?: DispatchOptions): Promise<NetworkAnswer> {
    const act = ask.act({ ...cause, intent: ask.intent });
    const held = inForce()?.find(({ viewId }) => viewId === act.viewId);
    const clause = held && clauseFromWire(held.kind, held.field, held.value, held.fields);
    const release = held && clause && ask.chosen(clause, held);
    return { kind: 'dispatched', result: await session.dispatch(release ? clearAction(held.viewId, clause, { ...cause, intent: ask.release }) : act, options) };
  }

  /** Nothing selected is nothing to do: the session is not asked to refuse it. */
  async function clear(cause: Omit<Cause, 'intent'>, options?: DispatchOptions): Promise<NetworkAnswer> {
    if (inForce()?.length === 0) return { kind: 'miss' };
    return { kind: 'dispatched', result: await session.dispatch(clearAllAction({ ...cause, intent: 'Let go of the selected nodes and edges' }, layers), options) };
  }

  /** `bindMarkPicker` finds the nodes by their place in the picture, and the act carries their keys, of whatever type. */
  function pickArea({ nodes }: NetworkPicture) {
    const port: DispatchPort = {
      dispatch: (action, options) => session.dispatch({ ...(action as Match), values: (action as Match).values!.map((at) => nodes[Number(at)]!.key) }, options),
    };
    return bindMarkPicker(port, {
      viewId: views.nodes, field: columns.key, idField: columns.key, createIndex: createPointIndex,
      read: () => nodes.map(({ x, y }, at) => ({ id: String(at), rowIds: [String(at)], x, y })),
    });
  }

  return async (gesture: NetworkGesture, cause: Omit<Cause, 'intent'>, options?: DispatchOptions): Promise<NetworkAnswer> => {
    // what was under the finger is read now; what is selected is read when this gesture's turn comes
    const drawn = picture();
    let run: () => Promise<NetworkAnswer>;
    if (gesture.kind === 'clear' || (gesture.kind === 'press' && !gesture.mark)) run = () => clear(cause, options);
    else if (!drawn) return { kind: 'miss' };
    else if (gesture.kind === 'area') run = () => pickArea(drawn)(gesture.region, cause, options);
    else {
      const ask = askFor(drawn, gesture.mark!, gesture.kind === 'walk' && gesture);
      if (typeof ask === 'string') return { kind: ask };
      run = () => send(ask, cause, options);
    }
    const answer = last.then(run);
    last = answer.catch(() => undefined);
    return answer;
  };
}
