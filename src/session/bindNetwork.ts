/**
 * FROM A GESTURE ON A DRAWN NETWORK TO ONE ORDINARY ACT. A mark is named by its
 * position in the picture, and the act carries the key cells the rows hold. A
 * picture of one map of a network with boxes says so itself, and its map
 * answers which pick a press makes. The two tables are in `./README.md`.
 */
import type { Cause } from '../cause/index.js';
import { clauseFromWire, matchesClause, neighbourhoodValueFromWire, type PredicateClause } from '../data/index.js';
import { createPointIndex } from '../interaction/pointIndex.js';
import type { MapPick } from '../network/gestures.js';
import type { MapEdge, MapNode, NetworkMap } from '../network/map.js';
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
  /** Go to the map at these level values, with nothing chosen on it: a step of the path, or one map up. Only over a map of boxes. */
  | { readonly kind: 'open'; readonly path: readonly unknown[] }
  | { readonly kind: 'clear' };

/** Experimental. What became of a gesture. Only `dispatched` reached the session, and its result may be a refusal in words. */
export type NetworkAnswer =
  /** `miss`: nothing there, nothing to let go, or that map is open already. `invalid`: an area no index can read. `unavailable`: no edge layer was named. */
  | { readonly kind: 'miss' | 'invalid' | 'unavailable' }
  /** Nothing was recorded, and `sentence` says why: a map of boxes takes no walk, no area and no line that stands for others. */
  | { readonly kind: 'refused'; readonly sentence: string }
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
  /** Undefined when it is so already, and there is nothing to record. `known`: somebody could say what is selected. */
  readonly step: (held: Held | undefined, known: boolean) => Step | undefined;
}
type Refused = Extract<NetworkAnswer, { kind: 'refused' }>;

const refuse = (sentence: string): Refused => ({ kind: 'refused', sentence });
/** The map a picture was made of, when its network has boxes. A picture or a network made by hand may carry any field, or no network. */
const mapOf = ({ network }: NetworkPicture): NetworkMap | undefined => (network && 'pickOf' in network ? network as NetworkMap : undefined);
const NO_WALK = refuse('A walk cannot start on a map of boxes. Nothing was recorded.');
const NO_AREA = refuse('An area cannot be drawn on a map of boxes. Press one node or box. Nothing was recorded.');
const standsFor = (rows: readonly number[]): Refused =>
  refuse(`This line stands for ${rows.length} ${rows.length === 1 ? 'line' : 'lines'} from deeper inside, so it cannot be selected. Open a box it ends at to see where ${rows.length === 1 ? 'it goes' : 'they go'}. Nothing was recorded.`);

const same = (a: unknown, b: unknown): boolean => matchesClause({ key: a }, { kind: 'point', field: 'key', value: b });

/** The values selected on this column. A selection of another kind, or on another column, holds none of them. */
function valuesOf(clause: PredicateClause | undefined, field: string): PressedSet {
  if (clause?.kind === 'point' && clause.field === field) return { values: [clause.value], exclude: false };
  if (clause?.kind === 'match' && clause.field === field) return { values: clause.values, exclude: clause.exclude === true };
  return { values: [], exclude: false };
}

/** Does this selection name that one value and nothing else? */
const names = (held: Held | undefined, { field, value }: MapPick): boolean => {
  const { values, exclude } = valuesOf(held?.clause, field);
  return !exclude && values.length === 1 && same(value, values[0]);
};

/** The map with nothing chosen on it: one value of a level column, or no pick at all on the first map. */
const askMap = (viewId: string, pick: MapPick, intent: string): Ask => ({
  viewId,
  step(held, known) {
    if (names(held, pick) || (pick.value === null && !held && known)) return undefined;
    if (pick.value === null && held) return { intent };
    return { intent, act: (cause) => selectionAction({ viewId, kind: 'point', field: pick.field, value: pick.value }, cause) };
  },
});

/** One row by its key, answered by the rule the charts answer a press by. On a map, letting go leads to `home`. */
const askOne = (viewId: string, field: string, value: unknown, what: 'node' | 'edge', add: boolean, home?: MapPick): Ask => ({
  viewId,
  step(held) {
    const set = valuesOf(held?.clause, field);
    const { rawValue, encoding: { kind } } = (add ? toggleInSetEmission : clickEmission)(field, value, set);
    const one = what === 'node' ? 'a node' : 'an edge';
    const member = set.values.some((each) => sameValue(each, value));
    if (rawValue === null) {
      const intent = set.exclude ? `Take back ${one}` : `Let go of the selected ${what}`;
      return home ? askMap(viewId, home, intent).step(held, true) : { intent };
    }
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
  const map = mapOf(drawn);
  // on a map a line that stands for others names no row's ends
  const between = (from: number, to: number) => drawn.edges.filter((e) => e.source === from && e.target === to && !(map && 'rows' in e)).length;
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

  /** A press on a box opens it, and one on a node beside goes to its own map with it chosen. So neither of them lets go. */
  function askOnMap(map: NetworkMap, node: MapNode, add: boolean): Ask | Refused {
    const pick = map.pickOf(node);
    if ('refused' in pick) return refuse(`${pick.refused}. Nothing was recorded.`);
    if (node.box?.inside) return askMap(views.nodes, pick, 'Open a box');
    return node.beside && !add ? askMap(views.nodes, pick, 'Select a node') : askOne(views.nodes, pick.field, pick.value, 'node', add, map.pickOfMap(map.path));
  }

  function askFor(drawn: NetworkPicture, gesture: Extract<NetworkGesture, { mark?: unknown }>, mark: NetworkMark): Ask | Refused | 'miss' | 'unavailable' {
    const { edges } = views;
    const add = gesture.kind === 'press' && gesture.add === true;
    const map = mapOf(drawn);
    if ('node' in mark) {
      const node = drawn.nodes.find((n) => n.node === mark.node);
      if (!node) return 'miss';
      if (map) return gesture.kind === 'walk' ? NO_WALK : askOnMap(map, node, add);
      if (gesture.kind === 'press') return askOne(views.nodes, columns.key, node.key, 'node', add);
      return edges === undefined ? 'unavailable' : askWalk(edges, columns.source, node.key, gesture.walk);
    }
    const edge = drawn.edges.find((e) => e.edge === mark.edge);
    if (!edge) return 'miss';
    const rows = map && (edge as MapEdge).rows;
    if (rows) return standsFor(rows);
    if (edges === undefined) return 'unavailable';
    return columns.edgeKey !== undefined && edge.key != null ? askOne(edges, columns.edgeKey, edge.key, 'edge', add) : askEnds(edges, columns, drawn, edge);
  }

  async function send({ viewId, step }: Ask, cause: Omit<Cause, 'intent'>, options?: DispatchOptions): Promise<NetworkAnswer> {
    const now = inForce();
    const info = now?.find((selection) => selection.viewId === viewId);
    const clause = info && clauseFromWire(info.kind, info.field, info.value, info.fields);
    const next = step(clause ? { info, clause } : undefined, now !== undefined);
    if (!next) return { kind: 'miss' };
    const { intent, act } = next;
    const why = { ...cause, intent };
    return { kind: 'dispatched', result: await session.dispatch(act ? act(why) : clearAction(viewId, clause!, why), options) };
  }

  /** Nothing selected is nothing to do: the session is not asked to refuse it. */
  async function clear(cause: Omit<Cause, 'intent'>, options?: DispatchOptions): Promise<NetworkAnswer> {
    if (inForce()?.length === 0) return { kind: 'miss' };
    return { kind: 'dispatched', result: await session.dispatch(clearAllAction({ ...cause, intent: 'Let go of the selected nodes and edges' }, layers), options) };
  }

  /** On a map a selected line goes first, and then what is chosen on this map. The map stays. */
  function letGo(map: NetworkMap, cause: Omit<Cause, 'intent'>, options?: DispatchOptions): Promise<NetworkAnswer> {
    const { nodes, edges } = views;
    const line = edges !== undefined && inForce()?.some(({ viewId }) => viewId === edges);
    return send(line ? { viewId: edges, step: () => ({ intent: 'Let go of the selected edges' }) } : askMap(nodes, map.pickOfMap(map.path), 'Let go of what is selected on this map'), cause, options);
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
    const map = picture && mapOf(picture);
    if (gesture.kind === 'clear' || (gesture.kind === 'press' && !gesture.mark && !gesture.add)) run = () => (map ? letGo(map, cause, options) : clear(cause, options));
    else if (!picture) return { kind: 'miss' };
    else if (gesture.kind === 'open') {
      if (!map) return { kind: 'miss' };
      run = () => send(askMap(views.nodes, map.pickOfMap(gesture.path), gesture.path.length ? 'Open a map' : 'Open the first map'), cause, options);
    } else if (gesture.kind === 'area') {
      if (map) return NO_AREA;
      run = () => pickArea(picture)(gesture.region, cause, options);
    } else {
      const ask = gesture.mark ? askFor(picture, gesture, gesture.mark) : 'miss';
      if (typeof ask === 'string') return { kind: ask };
      if ('kind' in ask) return ask;
      run = () => send(ask, cause, options);
    }
    const answer = last.then(run);
    last = answer.catch(() => undefined);
    return answer;
  };
}
