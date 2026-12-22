/** One made-up table behind every example: orders at a cafe with three shops. */
import { buildDashboard } from 'vizfootprint';
import { createSessionView, sessionSource, type SessionView } from 'vizfootprint/ui';

export interface Order extends Readonly<Record<string, unknown>> {
  readonly id: number;
  readonly shop: string;
  readonly drink: string;
  readonly day: string;
  readonly hour: number;
  readonly wait: number;
  readonly price: number;
}

const SHOPS = ['North', 'South', 'East'];
const DRINKS = ['Latte', 'Tea', 'Mocha', 'Cocoa'];
const PRICE: Record<string, number> = { Latte: 4, Tea: 3, Mocha: 5, Cocoa: 4.5 };

// The same numbers on every visit: each order is worked out from its place in the list.
const noise = (n: number) => ((n * 7919) % 101) / 101;
export const orders: readonly Order[] = Array.from({ length: 144 }, (_, i) => {
  const shop = SHOPS[Math.floor(noise(i + 3) * 1.6 + noise(i * 5 + 1) * 1.3) % 3]!;
  const drink = DRINKS[Math.floor((noise(i * 3 + 2) ** 1.5) * 4)]!;
  const hour = 7 + Math.floor(noise(i * 11 + 5) * 11);
  const rush = Math.max(0, 4 - Math.abs(hour - 9));
  return {
    id: i + 1,
    shop,
    drink,
    day: `2026-03-${String(1 + Math.floor(i / 12)).padStart(2, '0')}`,
    hour,
    wait: Math.round((2 + rush * 1.6 + (drink === 'Mocha' ? 3.5 : drink === 'Cocoa' ? 1.5 : 0) + noise(i * 13 + 7) * 4) * 10) / 10,
    price: PRICE[drink]! + (shop === 'East' ? 0.5 : 0),
  };
});

const COLOURS: Record<string, string> = { Bakery: '#18181b', North: '#6747cb', South: '#0b8f84', East: '#d65a1f', Latte: '#b45f06', Tea: '#0b8f84', Mocha: '#6747cb', Cocoa: '#d65a1f' };
/** A name keeps its colour in every chart. */
export const colourOf = (name: string | undefined) => COLOURS[name ?? ''] ?? '#6747cb';

export type Keep = (row: Readonly<Record<string, unknown>>) => boolean;
const mean = (numbers: readonly number[]) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
const at = (sorted: readonly number[], share: number) => sorted[Math.round((sorted.length - 1) * share)]!;

/** How many orders there are of each name. */
export function countBy(field: 'shop' | 'drink', keep: Keep = () => true, group?: 'shop' | 'drink') {
  const rows = orders.filter(keep);
  return (field === 'shop' ? SHOPS : DRINKS).flatMap((category) =>
    (group ? (group === 'shop' ? SHOPS : DRINKS) : [undefined]).map((name) => ({
      category,
      ...(group && { group: name }),
      count: rows.filter((row) => row[field] === category && (!group || row[group] === name)).length,
    })),
  );
}

/** The waits in steps of two minutes. */
export function waitBins(keep: Keep = () => true) {
  const rows = orders.filter(keep);
  return Array.from({ length: 8 }, (_, i) => ({ x0: i * 2, x1: i * 2 + 2, count: rows.filter(({ wait }) => wait >= i * 2 && wait < i * 2 + 2).length }));
}

/** The mean wait, a day at a time. */
export function waitByDay(keep: Keep = () => true, series: readonly string[] = []) {
  const rows = orders.filter(keep);
  const days = [...new Set(orders.map(({ day }) => day))];
  return (series.length ? series : [undefined]).flatMap((shop) =>
    days.flatMap((date) => {
      const waits = rows.filter((row) => row.day === date && (!shop || row.shop === shop)).map(({ wait }) => wait);
      return waits.length ? [{ date, ...(shop && { series: shop }), value: Math.round(mean(waits) * 10) / 10 }] : [];
    }),
  );
}

/** The middle, the quarters and the ends of the waits for each drink. */
export function waitBoxes(keep: Keep = () => true) {
  return DRINKS.flatMap((category) => {
    const waits = orders.filter((row) => keep(row) && row.drink === category).map(({ wait }) => wait).sort((a, b) => a - b);
    return waits.length ? [{ category, count: waits.length, whiskerLo: waits[0]!, q1: at(waits, 0.25), median: at(waits, 0.5), q3: at(waits, 0.75), whiskerHi: waits.at(-1)!, outliers: [] }] : [];
  });
}

/** Orders in each shop, two hours at a time. */
export const hourCells = (keep: Keep = () => true) =>
  SHOPS.flatMap((y) => [7, 9, 11, 13, 15, 17].map((x0) => ({ y, x0, x1: x0 + 2, count: orders.filter((row) => keep(row) && row.shop === y && row.hour >= x0 && row.hour < x0 + 2).length })));

const square = (x: number, y: number, w: number, h: number) => ({ type: 'Polygon' as const, coordinates: [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]] as const] });
/** A made-up town. Each shop serves one part of it. */
export const town = {
  type: 'FeatureCollection' as const,
  features: [
    { type: 'Feature' as const, properties: { name: 'North' }, geometry: square(0, 0, 5, 2) },
    { type: 'Feature' as const, properties: { name: 'South' }, geometry: square(0, 2, 3, 2) },
    { type: 'Feature' as const, properties: { name: 'East' }, geometry: square(3, 2, 2, 2) },
  ],
};

const view = (label: string) => ({ actor: 'user' as const, label });
/** A session of its own for each example, so a pick in one leaves the others alone. */
export function openCafe() {
  const session = buildDashboard({
    data: { orders: { rows: orders, key: 'id' } },
    defaultTable: 'orders',
    actors: { drinks: view('Orders by drink'), shops: view('Orders by shop'), waits: view('Wait'), days: view('Wait by day'), list: view('Orders'), filter: view('Filter') },
  }).createSession();
  return { session, view: createSessionView(sessionSource(session), { as: 'user' }) };
}
export type Cafe = ReturnType<typeof openCafe>;

export interface ExampleProps {
  readonly view: SessionView;
  readonly session: Cafe['session'];
}

/** Orders and the mean wait, an hour at a time. */
export const byHour = (keep: Keep = () => true) =>
  Array.from({ length: 11 }, (_, i) => i + 7).map((hour) => {
    const waits = orders.filter((row) => row.hour === hour && keep(row)).map(({ wait }) => wait);
    return { hour: String(hour), count: waits.length, wait: waits.length ? Math.round(mean(waits) * 10) / 10 : null };
  });

/** The mean wait of one shop. */
export function waitOf(shop: string, keep: Keep = () => true) {
  const waits = orders.filter((row) => row.shop === shop && keep(row)).map(({ wait }) => wait);
  return waits.length ? Math.round(mean(waits) * 10) / 10 : null;
}

type At = readonly [number, number];
/** Where the shops stand in the made-up town, and the roads between them. */
export const shopsAt: readonly { readonly shop: string; readonly at: At }[] = [{ shop: 'North', at: [2.4, 1] }, { shop: 'South', at: [1.3, 3.1] }, { shop: 'East', at: [4, 3] }];
export const roads: readonly (readonly At[])[] = [[[0, 1], [2.4, 1], [5, 0.8]], [[1.3, 4], [1.3, 3.1], [2.4, 1], [2.4, 0]], [[0, 3.3], [1.3, 3.1], [4, 3], [5, 3.2]]];
