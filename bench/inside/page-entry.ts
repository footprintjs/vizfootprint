/** WHAT A PERSON WAITS FOR when they go inside a box, in the page. Bundled and called by `run.mjs`. */
import { layered } from '../../src/analysis/index.js';
import { shopDef } from '../../ui/src/adapter/shop.fixture.js';
import { mountShop } from '../../ui/src/charts/VizNetwork/inside.coverage.helpers.js';
import { autoLayout } from '../../ui/src/charts/VizNetwork.js';
import { spin, timeOnce } from '../layout/measure.js';
import { shopOf, type ShopSize } from '../boxes/shop.js';

/** The frame after the next one: what was drawn before it is on the page. */
const painted = () => new Promise<void>((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done())); });
/** Waits for the map, and never for ever: a chart that refuses to draw says why, and so does this. */
const until = async (ready: () => boolean) => {
  const start = performance.now();
  while (!ready()) {
    if (performance.now() - start > 20_000) throw new Error(`no map after 20 s: ${document.querySelector('.vzf-chart-refusal')?.textContent ?? 'and no reason on the page'}`);
    await new Promise<void>((done) => { requestAnimationFrame(() => done()); });
  }
};

/** The clock's own control: `ms` burned on purpose, read by the clock of the bench. */
export const clock = (ms: number) => timeOnce(() => spin(ms)).ms;

export async function measure(size: ShopSize, reps: number) {
  const { nodes, edges, levels } = shopOf(size);
  const places = nodes.map(({ key, ...boxes }) => ({ place: key, ...boxes }));
  const asks = edges.map((ends, at) => ({ ask: `ask ${at}`, ...ends }));
  const def = shopDef({ places: { rows: places, key: 'place', levels } as never, asks: { rows: asks, key: 'ask' } });
  const el = document.querySelector('main')!;
  const steps = () => el.querySelectorAll('nav button').length;
  const times: Record<string, number[]> = { 'nothing at all, until the page has drawn again': [], 'open the chart on the first map': [], 'press a box, until the map inside it is on the page': [], 'press the first step of the path, until the first map is back': [] };
  const [nothing, opened, inside, up] = Object.values(times) as [number[], number[], number[], number[]];
  const time = async (into: number[], ready: () => boolean, start: () => unknown) => {
    const from = performance.now();
    await start();
    await until(ready);
    await painted();
    into.push(performance.now() - from);
  };
  const drawn = () => ({ places: el.querySelectorAll('[data-node]').length, lines: el.querySelectorAll('[data-edge]').length });
  for (let round = 0; round <= reps; round += 1) await time(nothing, () => true, () => undefined);
  let shop!: Awaited<ReturnType<typeof mountShop>>;
  const open = () => time(opened, () => el.querySelector('[data-node]') !== null, async () => { shop = await mountShop(el, { def, size: { width: 900, height: 600 }, renderer: { layout: autoLayout(layered) } }); });
  // one round more than counted: the first is the warm-up, and thrown away
  for (let round = 0; round <= reps; round += 1) {
    if (round) shop.unmount();
    await open();
  }
  const first = drawn();
  let inner = first;
  for (let round = 0; round <= reps; round += 1) {
    const svg = el.querySelector('svg.vzf-net-picture')!, box = el.querySelector('[data-node="area 0"]')!.getBoundingClientRect();
    const at = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2, pointerId: 1, isPrimary: true, button: 0, bubbles: true };
    await time(inside, () => steps() === 2 && el.querySelector('[data-node]') !== null, () => { for (const type of ['pointerdown', 'pointerup']) svg.dispatchEvent(new PointerEvent(type, at)); });
    inner = drawn();
    await time(up, () => steps() === 1 && el.querySelector('[data-node]') !== null, () => el.querySelector<HTMLElement>('nav button')!.click());
    await new Promise((done) => { setTimeout(done, 600); }); // two presses within half a second are a double click
  }
  const acts = shop.session.commits('path').length;
  shop.unmount();
  return { ...size, first, inside: inner, acts, times: Object.fromEntries(Object.entries(times).map(([step, all]) => [step, all.slice(1)])) };
}
