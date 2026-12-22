// THE DOOR FOR WHERE A PERSON IS IN A NETWORK WITH BOXES. It reads the rows the boxes are made of, with nobody's
// clause, at the moment the view shows, and answers the map that the node layer's own pick opens. The pick is the
// only place that says where: this door keeps the rows of one moment, and never the path. The rules are in
// `./README.md`, "Inside a network".
import { clauseFields, clauseFromWire, type PredicateClause, type Row } from 'vizfootprint/data';
import { splitLayerAddress } from 'vizfootprint/def';
import { mapAt, mapOfPick, networkOf, treeOf, type NetworkColumns, type NetworkMap, type NodeTree, type PickedMap } from 'vizfootprint/interaction';
import type { ViewQueryResult } from 'vizfootprint/session';
import { viewTableOf } from '../linkedPhrases/viewTable.js';
import { toHost } from '../primitives/hostError.js';
import { FRAME_ROW_LIMIT } from './frame.js';
import type { LayerRowsSessionLike } from './layerRows.js';
import type { SessionView } from './sessionView.js';
import { pathToRoot } from './stepNav.js';
import type { SessionViewState, TableView } from './types.js';

/** Experimental. The session doors this reads. `commits` says how far a growing source had come at an earlier step. */
export interface NetworkInsideSessionLike extends LayerRowsSessionLike {
  commits?(scope: 'anywhere'): readonly { readonly id: string; readonly extents?: Readonly<Record<string, number>> }[];
}

/** Experimental. Which layers are drawn. The key and the levels come from what the session says about the node table. */
export interface NetworkInsideRequest {
  /** The two layers, as the dashboard addresses them: `map~places` and `map~asks`. */
  readonly views: { readonly nodes: string; readonly edges: string };
  /** The two columns of the edge table that name a node. Absent, the two that the relations declare with `end`. */
  readonly columns?: { readonly source: string; readonly target: string };
  /** An edge points from `source` to `target`. Absent, it does when the relations declare these two columns so. */
  readonly directed?: boolean;
  /** How many rows one read asks for. A table with more is refused, never drawn in part. Default 100,000. */
  readonly limit?: number;
}

/** Experimental. Where a person is, or why nobody can say. Only `ready` holds a map. */
export type NetworkInsideState =
  | { readonly status: 'loading' }
  | { readonly status: 'refused'; readonly rejected: string }
  | {
      readonly status: 'ready';
      readonly map: NetworkMap;
      /** The columns the network was read from, for `networkSurface` and `bindNetwork`. */
      readonly columns: NetworkColumns;
      /** Why a pick shows the first map: the table holds none of it now, or it names no place on a map. */
      readonly reason?: PickedMap['reason'];
    };

/** Experimental. */
export interface NetworkInside {
  /** The answer for the state the view holds now. The same object while nothing in it changed. */
  getState(): NetworkInsideState;
  /** Called after each change of the view, and when the rows arrive. */
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

type Ready = Extract<NetworkInsideState, { status: 'ready' }>;
// What the read asks for at one moment, or why it cannot.
interface Question {
  readonly moment: string;
  readonly nodes: TableView & Required<Pick<TableView, 'key' | 'levels'>>;
  readonly edges: TableView;
  readonly ends: { readonly source: string; readonly target: string };
  readonly directed: boolean;
}
// The rows of one moment, and what was made of them.
interface Answer extends Pick<Question, 'moment'> {
  readonly columns: ReadonlySet<string>;
  readonly tree: NodeTree | { readonly rejected: string };
  readonly network: NetworkColumns;
  readonly maps: Map<unknown, NetworkMap>;
  /** The view state this read was refused at: another state asks again. */
  readonly refusedAt?: SessionViewState;
}

const LOADING: NetworkInsideState = { status: 'loading' };
const refused = (rejected: string): NetworkInsideState => ({ status: 'refused', rejected });

/**
 * Experimental. Follow where a person is in a network whose node table declares `levels`. Make one for the life of a
 * drawing, beside the view. The guide has a whole page (`ui/src/binding/network/README.md`).
 */
export function networkInside(session: NetworkInsideSessionLike, view: Pick<SessionView, 'getState' | 'subscribe'>, request: NetworkInsideRequest): NetworkInside {
  const { views, limit = FRAME_ROW_LIMIT } = request;
  const listeners = new Set<() => void>();
  let answer: Answer | undefined;
  let asking: { readonly moment: string; readonly columns: ReadonlySet<string> } | undefined;
  let shown: { readonly of: SessionViewState; readonly by: Answer | undefined; readonly is: NetworkInsideState } | undefined;

  /**
   * What the rows of both tables depend on at the step in view: which tables they are and how they came to be, the
   * version and length of each source, the analyses that landed on the way (they add columns, and cut tables), and at
   * an earlier step how far a growing source had come. A pick is none of these.
   */
  function momentOf(state: SessionViewState, cursor: string | null, tables: readonly TableView[], ends: unknown): string {
    const landed = pathToRoot(state.commits, cursor).flatMap(({ id, family }) => (family === 'analysis' ? [id] : []));
    // the last step shows the rows of now, so what its own commit wrote down would only ask for them again
    const extents = cursor === state.head ? undefined : session.commits?.('anywhere').find(({ id }) => id === cursor)?.extents;
    return JSON.stringify([tables, ends, tables.map(({ name }) => [state.sources?.[name], extents?.[name]]), landed]);
  }

  function questionOf(state: SessionViewState, cursor = state.cursor): Question | NetworkInsideState {
    // a view that has not answered yet has no tables, and that is no refusal
    if (state.tables === undefined) return LOADING;
    const found: TableView[] = [];
    for (const address of [views.nodes, views.edges]) {
      const name = viewTableOf(state, address);
      const table = state.tables.find((each) => each.name === name);
      if (table === undefined) return refused(name === undefined ? `no layer "${address}" is on this dashboard` : `table "${name}" is not here at this step`);
      found.push(table);
    }
    const [nodes, edges] = found as [TableView, TableView];
    if (nodes.key === undefined || nodes.levels === undefined) {
      return refused(`table "${nodes.name}" declares no ${nodes.key === undefined ? 'key' : 'levels'}, so nothing says which box a row is in; add ${nodes.key === undefined ? 'a key' : 'levels'} to the table, or draw it with networkOf`);
    }
    const { viewId, layerId } = splitLayerAddress(views.edges);
    const declared = state.views.find((each) => each.viewId === viewId)?.layers?.find((layer) => layer.layerId === layerId)?.ends;
    const { source, target } = request.columns ?? declared ?? {};
    if (source === undefined || target === undefined) {
      return refused(`nothing says which two columns of "${edges.name}" name the ends of an edge; declare \`end: 'source'\` and \`end: 'target'\` on its relations to "${nodes.name}", or pass \`columns\``);
    }
    const directed = request.directed ?? (declared?.source === source && declared.target === target);
    return { moment: momentOf(state, cursor, [nodes, edges], [source, target, directed]), nodes: nodes as Question['nodes'], edges, ends: { source, target }, directed };
  }

  function pickOf(state: SessionViewState): PredicateClause | null {
    const own = state.selections.find(({ viewId }) => viewId === views.nodes);
    return own === undefined ? null : clauseFromWire(own.kind, own.field, own.value, own.fields);
  }

  /** The columns the pick reads and the table has. One the table lacks names no place, and is not asked for. */
  function pickColumns(state: SessionViewState, table: string): string[] {
    const pick = pickOf(state);
    const has = new Set(state.columns[table]?.map(({ field }) => field));
    return pick === null ? [] : clauseFields(pick).filter((field) => has.has(field));
  }

  function made(nodeRows: readonly Row[], edgeRows: readonly Row[], { nodes, directed }: Question, network: NetworkColumns): Answer['tree'] {
    const whole = networkOf(nodeRows, edgeRows, network, { directed });
    return 'rejected' in whole ? whole : treeOf(whole, nodeRows, { key: nodes.key, levels: nodes.levels, boxRows: nodes.boxRows === true });
  }

  /** Is this answer about the moment the view shows, as far as the view knows? */
  function isOf(got: ViewQueryResult & { ok: true }, table: string, moment: string): boolean {
    const state = view.getState();
    if ((state.sources?.[table]?.version ?? null) !== got.version) return false;
    if (got.cursor !== null && !state.commits.some(({ id }) => id === got.cursor)) return false;
    const question = questionOf(state, got.cursor);
    return 'moment' in question && question.moment === moment;
  }

  async function read(question: Question, state: SessionViewState, columns: ReadonlySet<string>): Promise<void> {
    const { moment, nodes, edges, ends: { source, target } } = question;
    const mine = asking = { moment, columns };
    const network: NetworkColumns = { key: nodes.key, source, target, ...(edges.key !== undefined && { edgeKey: edges.key }) };
    const refuse = (rejected: string, again?: true) => ({ moment, columns, network, maps: new Map(), tree: { rejected }, ...(again && { refusedAt: state }) });
    let next: Answer | undefined;
    try {
      const got = await Promise.all([[nodes.name, [...columns]], [edges.name, [...new Set([source, target])]]].map(
        ([table, names]) => session.viewQuery({ viewId: null, table: table as string, columns: names as string[], limit }),
      ));
      const [a, b] = got as [ViewQueryResult, ViewQueryResult];
      const no = got.find((each) => !each.ok);
      if (no !== undefined && !no.ok) next = no.reason === 'version-moved' ? undefined : refuse(no.rejected, true);
      else if (a.ok && b.ok && isOf(a, nodes.name, moment) && isOf(b, edges.name, moment)) {
        const [much, name] = a.count > a.rows.length ? [a, nodes.name] : [b, edges.name];
        next = much.count > much.rows.length
          ? refuse(`table "${name}" has ${much.count} rows and one read gives ${much.rows.length}; pass a larger \`limit\``)
          : { moment, columns, network, maps: new Map(), tree: made(a.rows, b.rows, question, network) };
      }
    } catch (error) {
      next = refuse(error instanceof Error ? error.message : String(error), true);
    }
    // a newer question is under way, or the network left the screen. An answer of a moment that was left waits for the view, which has yet to say so
    if (asking !== mine) return;
    asking = undefined;
    if (next === undefined) return;
    answer = next;
    tell();
  }

  /** Read again only when the moment, or a column a pick names, is not in hand or on its way. */
  function follow(): void {
    const state = view.getState();
    const question = questionOf(state);
    if (!('moment' in question)) {
      asking = undefined;
      return;
    }
    const { moment, nodes } = question;
    const named = pickColumns(state, nodes.name);
    const holds = (it: { readonly moment: string; readonly columns: ReadonlySet<string> } | undefined) => it?.moment === moment && named.every((column) => it.columns.has(column));
    if (holds(asking)) return;
    if (holds(answer) && (answer!.refusedAt === undefined || answer!.refusedAt === state)) {
      asking = undefined;
      return;
    }
    const known = answer?.moment === moment ? [...answer.columns] : [];
    void read(question, state, new Set([nodes.key, ...nodes.levels, ...known, ...named]));
  }

  function stateNow(state: SessionViewState): NetworkInsideState {
    const question = questionOf(state);
    if (!('moment' in question)) return question;
    if (answer?.moment !== question.moment || !pickColumns(state, question.nodes.name).every((column) => answer!.columns.has(column))) return LOADING;
    const { tree, maps, network } = answer;
    if ('rejected' in tree) return refused(tree.rejected);
    const { path, reason } = mapOfPick(tree, pickOf(state));
    const box = tree.boxAt(path);
    let map = maps.get(box);
    if (map === undefined) maps.set(box, map = mapAt(tree, path) as NetworkMap); // the pick named the box, so rows are in it
    return { status: 'ready', map, columns: network, ...(reason && { reason }) };
  }

  const alike = (a: NetworkInsideState, b: NetworkInsideState): boolean => a.status === b.status
    && (['map', 'columns', 'reason', 'rejected'] as const).every((part) => (a as Partial<Ready & { rejected: string }>)[part] === (b as Partial<Ready & { rejected: string }>)[part]);

  function getState(): NetworkInsideState {
    const of = view.getState();
    if (shown?.of !== of || shown.by !== answer) {
      const is = stateNow(of);
      shown = { of, by: answer, is: shown && alike(shown.is, is) ? shown.is : is };
    }
    return shown.is;
  }
  function tell(): void {
    for (const listener of [...listeners]) {
      if (!listeners.has(listener)) continue; // one before it ended this, or took it off
      try {
        listener();
      } catch (error) {
        toHost(error);
      }
    }
  }

  const stop = view.subscribe(() => {
    follow();
    tell();
  });
  follow();
  return {
    getState,
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    dispose() {
      stop();
      listeners.clear();
    },
  };
}
