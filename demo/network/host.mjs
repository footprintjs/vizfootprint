/**
 * What the three drawings share, and all a host has to write: the tables, the places, the session and the words.
 * It knows no renderer. `../../ui/src/binding/network/README.md` builds the same thing step by step.
 */
import { layered } from 'vizfootprint/analysis';
import { buildDashboard } from 'vizfootprint/def';
import { networkOf, networkPicture } from 'vizfootprint/interaction';
import { bindNetwork } from 'vizfootprint/session';
import { bindChartContext, createDashboardContext, networkNotes, networkSurface, selectionForView, setDashboardPosition } from 'vizfootprint/ui/binding';
import { createSessionView, sessionSource } from 'vizfootprint/ui/session';
import { bakery, columns } from './data.mjs';

const views = { nodes: 'recipe~items', edges: 'recipe~steps' };
const cause = { requestedBy: 'user', computedBy: 'user' };
const SIZE = { width: 84, height: 32 }, MARGIN = 28;

function sessionOver({ items, steps }) {
  return buildDashboard({
    data: { items: { rows: items, key: 'item' }, steps: { rows: steps, key: 'step' } },
    defaultTable: 'items',
    actors: { recipe: { actor: 'user' } },
    encodings: [{ viewId: 'recipe', chartKind: 'network', channels: ['x', 'y'], layers: [
      { layerId: 'items', table: 'items', chartKind: 'point', channels: ['x', 'y'] },
      { layerId: 'steps', table: 'steps', chartKind: 'line', channels: ['x', 'y'] },
    ] }],
    capabilities: [{ viewId: 'recipe', canProbe: true, encodings: ['point', 'match', 'cell', 'neighbourhood'] }],
    relations: [
      { from: { table: 'steps', column: 'uses' }, to: { table: 'items', column: 'item' }, end: 'source' },
      { from: { table: 'steps', column: 'makes' }, to: { table: 'items', column: 'item' }, end: 'target' },
    ],
  }).createSession();
}

/** One network with its own session, for one drawing. `includeValues: false` keeps every name from the assistant. */
export function createHost({ numbers = false, includeValues = true } = {}) {
  const tables = bakery(numbers);
  const session = sessionOver(tables);
  const network = networkOf(tables.items, tables.steps, columns, true);
  if ('rejected' in network) throw new Error(network.rejected);

  const places = layered.place({ nodes: network.nodes.map(() => SIZE), edges: network.edges.map(e => [e.source, e.target]), directed: true, options: {} });
  const picture = networkPicture(network, places.map(([x, y]) => ({ x: x + MARGIN, y: y + MARGIN, ...SIZE })), { around: true });
  const edgeOf = side => Math.max(...picture.nodes.map(n => n[side] + SIZE[side === 'x' ? 'width' : 'height'] / 2)) + MARGIN;
  const size = { width: edgeOf('x'), height: edgeOf('y') };
  const names = new Map(tables.items.map(({ item, name }) => [item, name]));

  const act = bindNetwork(session, { views, columns, picture: () => picture });
  const context = createDashboardContext({ includeValues });
  const view = createSessionView(sessionSource(session), { as: 'user' });
  const listeners = new Set();
  let mode = 'nearest', current;
  /** What to draw now. The same object until something about it changes. */
  function read() {
    const { selections, cursor } = view.getState();
    setDashboardPosition(context, { dataVersion: 'spring', cursor });
    current = {
      network, picture, columns, mode, title: 'What goes into what', nameOf: key => names.get(key),
      selection: selectionForView(selections, views.nodes), edgeSelection: selectionForView(selections, views.edges),
    };
    for (const listener of listeners) listener();
  }
  view.subscribe(read);
  read();
  void view.refresh();

  const host = {
    session, context, picture, size, nameOf: key => names.get(key),
    notes: () => networkNotes(current),
    frame: () => current,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    setMode(next) { mode = next; read(); },
    /** The pointer, the keys and the words over one element. */
    surface: (element, options) => networkSurface(element, {
      ...options, act: gesture => act(gesture, cause), sink: bindChartContext(context, { viewId: 'recipe' }),
    }),
    /** For a tool that paints when it is told to: `draw(frame, state)` runs whenever the drawing has to change. */
    paint(element, options, draw) {
      let state = { pointed: undefined, focused: undefined, area: [] };
      const surface = host.surface(element, { ...options, onState(next) { state = next; draw(current, state); } });
      const update = () => { draw(current, state); surface.show(current); };
      const stop = host.subscribe(update);
      update();
      return () => { stop(); surface.dispose(); };
    },
  };
  return host;
}
