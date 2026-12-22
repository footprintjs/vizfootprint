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
import { clickEmission, sameValue, toggleInSetEmission, type PressedSet } from '../selection/picking/pressed.js';
import type { PickRegion } from '../selection/picking/types.js';
import { bindMarkPicker } from './bindMarkPicker.js';
import { clearAllAction } from './clearAll.js';
import { selectionsOf, type DispatchPort } from './markKey.js';
import type { DispatchAction, DispatchResult, SelectionInfo, WalkAsk } from './types.js';
import type { DispatchOptions } from './types/dispatch.js';
import { clearAction, selectionAction } from './wire.js';

/** Experimental. What a person did on the drawing. New kinds may join this list. */
export type NetworkGesture =
  /** A press. Without a mark it was on empty space. `add`: with Shift, Ctrl or ⌘, so the mark joins what is selected or leaves it. */
  | { readonly kind: 'press'; readonly mark?: NetworkMark | undefined; readonly add?: true }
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
  /**
   * What is selected now, for a host that has only `dispatch`: the overview's `activeSelections`.
   * It must hold a step by the time that step's `dispatch` resolves, or a quick second press starts from the set before it.
   * A session answers for itself. With neither, a second press selects again, and a press that adds selects one.
   */
  readonly selections?: () => readonly SelectionInfo[];
}

type Select = Extract<DispatchAction, { verb: 'select' }>;
type Match = Extract<Select, { exclude?: boolean }>;
/** The selection in force on one layer. */
interface Held {
  readonly info: SelectionInfo;
  readonly clause: PredicateClause;
}
/** One act and why. Without `act`, it lets go of what is held. */
interface Step {
  readonly intent: string;
  readonly act?: (cause: Cause) => DispatchAction;
}
/** What a gesture asks of one layer, answered when its turn comes. */
interface Ask {
  readonly viewId: string;
  readonly step: (held: Held | undefined) => Step;
}

const same = (a: unknown, b: unknown): boolean => matchesClause({ key: a }, { kind: 'point', field: 'key', value: b });

/** The values selected on this column. A selection of another kind, or on another column, holds none of them. */
function valuesOf(clause: PredicateClause | undefined, field: string): PressedSet {
  if (clause?.kind === 'point' && clause.field === field) return { values: [clause.value], exclude: false };
  if (clause?.kind === 'match' && clause.field === field) return { values: clause.values, exclude: clause.exclude === true };
  return { values: [], exclude: false };
}

/** One row by its key, answered by the rule the charts answer a press by. */
const askOne = (viewId: string, field: string, value: unknown, what: 'node' | 'edge', add: boolean): Ask => ({
  viewId,
  step(held) {
    const set = valuesOf(held?.clause, field);
    const { rawValue, encoding: { kind } } = (add ? toggleInSetEmission : clickEmission)(field, value, set);
    const one = what === 'node' ? 'a node' : 'an edge';
    const member = set.values.some((each) => sameValue(each, value));
    if (rawValue === null) return { intent: set.exclude ? `Take back ${one}` : `Let go of the selected ${what}` };
    const intent = kind === 'point' || !set.values.length ? `Select ${one}`
      : set.exclude ? `${member ? 'Take back' : 'Leave out'} ${one}`
        : member ? `Take ${one} out of the selection` : `Add ${one} to the selection`;
    return { intent, act: (cause) => selectionAction({ viewId, kind, field, value: rawValue }, cause) };
  },
});

/** An ask that lets go when what it asks for is chosen already. */
const askOrRelease = (viewId: string, intent: string, release: string, act: (cause: Cause) => Select, chosen: (held: Held) => boolean): Ask => ({
  viewId, step: (held) => (held && chosen(held) ? { intent: release } : { intent, act }),
});

/** Every row that names two ends, for an edge with no key of its own. The intent says how many lines that is. */
function askEnds(viewId: string, { source, target }: NetworkColumns, drawn: NetworkPicture, edge: PictureEdge): Ask {
  const key = (node: number) => drawn.nodes.find((n) => n.node === node)!.key;
  const between = (from: number, to: number) => drawn.edges.filter((e) => e.source === from && e.target === to).length;
  const ends = [key(edge.source), key(edge.target)] as [string, string]; // a side may hold any plain key; the act's type names the common one
  // with a direction the other way round is another tie, and an edge to itself has no other way round
  const reversed = edge.arrow || edge.source === edge.target ? 0 : between(edge.target, edge.source);
  return askOrRelease(
    viewId,
    `Select every edge from one node to another · ${between(edge.source, edge.target)} drawn${reversed ? ` · not the ${reversed} whose rows name them the other way round` : ''}`,
    'Let go of the selected edges',
    (cause) => ({ verb: 'select', viewId, fields: [source, target], values: ends, cause }),
    ({ clause }) => clause.kind === 'cell' && clause.fields.includes(source) && clause.fields.includes(target)
      && clause.value?.some(Array.isArray) === false && matchesClause({ [source]: ends[0], [target]: ends[1] }, clause),
  );
}

function askWalk(viewId: string, field: string, seed: unknown, walk: WalkAsk | undefined): Ask {
  const { derivation = 'ego', hops = 1, to }: { derivation?: string; hops?: number; to?: unknown } = walk ?? {};
  return askOrRelease(
    viewId, `Walk from a node · ${derivation}`, 'Let go of the walk',
    (cause) => ({ verb: 'select', viewId, field, seed, ...(walk && { walk }), cause }),
    ({ info }) => {
      const asked = neighbourhoodValueFromWire(info.value);
      // the hops of the other walks are an answer, not part of the question
      return asked !== null && asked.derivation === derivation && same(seed, asked.seed)
        && (derivation !== 'ego' || asked.hops === hops) && (derivation !== 'path' || same(to, asked.to));
    },
  );
}

/**
 * Experimental. One binding for the life of a drawing. Hand each gesture over with the picture it was made on, or
 * `undefined` for a `clear` from a button of your own. Gestures land one after the other, so a double press selects
 * and lets go, whatever the first one waits for.
 *
 * ```ts
 * const act = bindNetwork(session, { views: { nodes: 'items', edges: 'steps' }, columns });
 * await act({ kind: 'press', mark: picture.markAt({ x: 40, y: 12 }, 6) }, picture, { requestedBy: 'user', computedBy: 'user' });
 * // → { kind: 'dispatched', result: { ok: true, … } }, or { kind: 'miss' }
 * ```
 */
export function bindNetwork(session: DispatchPort, { views, columns, selections }: NetworkBinding) {
  const layers = [views.nodes, ...(views.edges === undefined ? [] : [views.edges])];
  let last: Promise<unknown> = Promise.resolve();
  const inForce = () => (selectionsOf(session) ?? selections?.())?.filter(({ viewId }) => layers.includes(viewId));

  function askFor(drawn: NetworkPicture, gesture: Extract<NetworkGesture, { mark?: unknown }>, mark: NetworkMark): Ask | 'miss' | 'unavailable' {
    const { edges } = views;
    const add = gesture.kind === 'press' && gesture.add === true;
    if ('node' in mark) {
      const node = drawn.nodes.find((n) => n.node === mark.node);
      if (!node) return 'miss';
      if (gesture.kind === 'press') return askOne(views.nodes, columns.key, node.key, 'node', add);
      return edges === undefined ? 'unavailable' : askWalk(edges, columns.source, node.key, gesture.walk);
    }
    const edge = drawn.edges.find((e) => e.edge === mark.edge);
    if (!edge) return 'miss';
    if (edges === undefined) return 'unavailable';
    return columns.edgeKey !== undefined && edge.key != null ? askOne(edges, columns.edgeKey, edge.key, 'edge', add) : askEnds(edges, columns, drawn, edge);
  }

  async function send({ viewId, step }: Ask, cause: Omit<Cause, 'intent'>, options?: DispatchOptions): Promise<NetworkAnswer> {
    const info = inForce()?.find((selection) => selection.viewId === viewId);
    const clause = info && clauseFromWire(info.kind, info.field, info.value, info.fields);
    const { intent, act } = step(clause ? { info, clause } : undefined);
    const why = { ...cause, intent };
    return { kind: 'dispatched', result: await session.dispatch(act ? act(why) : clearAction(viewId, clause!, why), options) };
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

  return async (gesture: NetworkGesture, picture: NetworkPicture | undefined, cause: Omit<Cause, 'intent'>, options?: DispatchOptions): Promise<NetworkAnswer> => {
    // what was pressed is read now; what is selected is read when this gesture's turn comes
    let run: () => Promise<NetworkAnswer>;
    if (gesture.kind === 'clear' || (gesture.kind === 'press' && !gesture.mark && !gesture.add)) run = () => clear(cause, options);
    else if (!picture) return { kind: 'miss' };
    else if (gesture.kind === 'area') run = () => pickArea(picture)(gesture.region, cause, options);
    else {
      const ask = gesture.mark ? askFor(picture, gesture, gesture.mark) : 'miss';
      if (typeof ask === 'string') return { kind: ask };
      run = () => send(ask, cause, options);
    }
    const answer = last.then(run);
    last = answer.catch(() => undefined);
    return answer;
  };
}
