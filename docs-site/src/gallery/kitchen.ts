/** A second made-up world, for the networks: how the café makes its drinks. What goes where, and the jobs each thing needs. */
import { buildDashboard } from 'vizfootprint';
import { createSessionView, sessionSource, type SessionView } from 'vizfootprint/ui';
import { orders, type Keep } from './cafe.ts';

// the thing, the area and the corner it is in, what it is, how it is doing, and how much is left
export const things = ([
  ['Water', null, null, 'from the tap', 'running', 'good', null],
  ['Beans', 'Stores', 'Dry shelf', 'a dark roast', 'in stock', 'good', '9 kg'],
  ['Milk', 'Stores', null, 'in the fridge', 'none left', 'bad', '0 l'],
  ['Syrup', 'Stores', 'Dry shelf', 'dark chocolate', 'low', 'warning', '1 kg'],
  ['Kettle', 'Bar', null, 'boils a litre', 'works', 'good', null],
  ['Brewer', 'Bar', 'Machines', 'makes the coffee', 'works', 'good', null],
  ['Steamer', 'Bar', 'Machines', 'heats the milk', 'waits for milk', 'warning', null],
  ['Tea', 'Menu', 'No coffee', 'no milk in it', 'on sale', 'good', null],
  ['Latte', 'Menu', 'With coffee', 'coffee and milk', 'stopped', 'bad', null],
  ['Mocha', 'Menu', 'With coffee', 'with chocolate', 'stopped', 'bad', null],
  ['Cocoa', 'Menu', 'No coffee', 'chocolate and milk', 'stopped', 'bad', null],
] as const).map(([thing, area, corner, what, state, health, left]) => ({ thing, area, corner, what, state, health, left }));

/** What goes from one thing to another: how it travels, and how much of it. */
export const steps = ([
  ['Water', 'Kettle', 'cold', '250 ml'],
  ['Water', 'Brewer', 'cold', '40 ml'],
  ['Beans', 'Brewer', 'dry', '18 g'],
  ['Milk', 'Steamer', 'cold', '200 ml'],
  ['Syrup', 'Mocha', 'dry', '20 g'],
  ['Syrup', 'Cocoa', 'dry', '30 g'],
  ['Kettle', 'Tea', 'hot', '250 ml'],
  ['Brewer', 'Latte', 'hot', '35 ml'],
  ['Brewer', 'Mocha', 'hot', '35 ml'],
  ['Steamer', 'Latte', 'hot', '180 ml'],
  ['Steamer', 'Mocha', 'hot', '150 ml'],
  ['Steamer', 'Cocoa', 'hot', '200 ml'],
] as const).map(([from, to, how, amount], i) => ({ step: i + 1, from, to, how, amount }));

const SHIFTS = ['Morning', 'Noon', 'Evening'] as const;
/** The jobs of a day: which thing needs care, in which shift, and for how many minutes. */
export const jobs = ([
  ['Water', 'Morning', 5], ['Beans', 'Morning', 5], ['Milk', 'Morning', 10], ['Milk', 'Noon', 10], ['Syrup', 'Evening', 5],
  ['Kettle', 'Evening', 5], ['Brewer', 'Morning', 20], ['Brewer', 'Noon', 5], ['Brewer', 'Evening', 30], ['Steamer', 'Noon', 5], ['Steamer', 'Evening', 10],
  ['Tea', 'Noon', 5], ['Latte', 'Morning', 5], ['Mocha', 'Morning', 5], ['Cocoa', 'Noon', 5],
] as const).map(([thing, shift, minutes], i) => ({ job: i + 1, thing, shift, minutes }));

/** The two tables as the network chart takes them. It finds the places itself, so nobody gives any. */
const at = { x: 0, y: 0 }, between = { sx: 0, sy: 0, tx: 0, ty: 0 };
export const nodes = things.map((row) => ({ id: row.thing, ...at, row }));
export const edges = steps.map((row) => ({ source: row.from, target: row.to, ...between, label: row.amount, row }));

/** The minutes of care in each shift. */
export const careBy = (keep: Keep = () => true) =>
  SHIFTS.map((category) => ({ category, count: jobs.filter((row) => row.shift === category && keep(row)).reduce((sum, { minutes }) => sum + minutes, 0) }));

/** How many of the day's orders need one of these things. */
export const ordersWith = (names: readonly unknown[]) => orders.filter(({ drink }) => names.includes(drink)).length;

const view = (label: string) => ({ actor: 'user' as const, label });
/** A session of its own for each example, as in the café. */
export function openKitchen() {
  const session = buildDashboard({
    data: {
      things: { rows: things, key: 'thing', levels: ['area', 'corner'] },
      steps: { rows: steps, key: 'step' },
      jobs: { rows: jobs, key: 'job' },
    },
    defaultTable: 'things',
    actors: { kitchen: view('Kitchen'), care: view('Minutes of care') },
    // one chart on two tables: its layers are addressed as kitchen~things and kitchen~steps
    encodings: [
      { viewId: 'kitchen', chartKind: 'network', channels: ['key'], layers: [
        { layerId: 'things', table: 'things', chartKind: 'network', channels: ['key'] },
        { layerId: 'steps', table: 'steps', chartKind: 'network', channels: ['key'] },
      ] },
      { viewId: 'care', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'jobs', table: 'jobs', chartKind: 'bar', channels: ['x'] }] },
    ],
    capabilities: [{ viewId: 'kitchen', canProbe: true, encodings: ['point', 'match', 'cell', 'neighbourhood'] }],
    relations: [ // `end` says which way a line points
      { from: { table: 'steps', column: 'from' }, to: { table: 'things', column: 'thing' }, end: 'source' },
      { from: { table: 'steps', column: 'to' }, to: { table: 'things', column: 'thing' }, end: 'target' },
      { from: { table: 'jobs', column: 'thing' }, to: { table: 'things', column: 'thing' } },
    ],
    // a walk is recorded on the lines, and the things on it light up too
    links: [{ source: 'kitchen~steps', kind: 'neighbourhood', target: 'kitchen~things', response: 'highlight' }],
  }).createSession();
  return { session, view: createSessionView(sessionSource(session), { as: 'user' }) };
}

export interface KitchenProps {
  readonly view: SessionView;
  readonly session: ReturnType<typeof openKitchen>['session'];
}
