/**
 * The one board of the film. It lies down as a dashboard, hangs as slides and unrolls as an article.
 * It is never swapped for a picture of itself: the ten bars are the same ten all the way.
 */
import { Article, STEPS, type Reading } from './article.ts';
import { CatmullRomCurve3, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { AIRLINES, AIRPORTS, at, overall, percent } from '../flights.ts';
import { INK, SoftBox, YELLOW, clamp, ease, lerp, paint, pop, print, ring, show, type Print } from './kit.ts';

export const WIDE = 16;
export const TALL = 10;
const COLOURS = ['#0b8f84', '#d65a1f'];
const NUMBERS = ['#07776e', '#b3440f'];
const LYING = 14.6;
const HANGING = 17;

export interface Look {
  /** 0 lies down with the bars standing on it; 1 hangs with the bars on its face. */
  readonly hang: number;
  /** How much the bars have grown. */
  readonly grown: (i: number) => number;
  /** From two totals, 0, to five pairs, 1: for each airport. */
  readonly split: (i: number) => number;
  /** The tick over each airport. */
  readonly tick: (i: number) => number;
  /** The three steps: pressed in, and which one is in view. */
  readonly coin: (i: number) => number;
  readonly active: number;
  /** The small charts at the back. */
  readonly extras: number;
  readonly titles: readonly number[];
  readonly reading: Reading;
  readonly ripple: number;
  readonly clock: number;
  /** The colour of the numbers while they stand against the sky. */
  readonly ink: string;
}

const rates = AIRLINES.map((airline) => ({ all: overall(airline).rate, each: AIRPORTS.map((airport) => at(airline, airport).rate) }));

/** One bar: where it stands, how wide it is, how high it goes. */
export function bar(airline: number, i: number, split: number) {
  const s = ease.inOut(clamp(split));
  const side = airline ? 1 : -1;
  return {
    x: lerp(side * 3 + (i - 2) * 0.8, (i - 2) * 2.8 + side * 0.53, s),
    wide: lerp(0.8, 0.94, s),
    rate: lerp(rates[airline]!.all, rates[airline]!.each[i]!, ease.back(clamp(split))),
    // the two airlines pass each other, one in front and one behind
    aside: -side * Math.sin(Math.PI * s) * 0.95,
  };
}
/** The top of a lying bar, above the board. */
export const height = (rate: number) => rate * LYING;

export class Board extends Group {
  private readonly slab = new SoftBox(paint('#fffdf8', { roughness: 0.9, emissive: '#fff6e6', emissiveIntensity: 0.14 }), 0.3).size(WIDE, TALL, 0.5);
  readonly article = new Article();
  private readonly bars: SoftBox[][];
  private readonly values: Print[][];
  private readonly totals: Print[];
  private readonly names: Print[];
  private readonly places: Print[];
  private readonly ticks: Group[];
  private readonly coins: Group[];
  private readonly titles: Print[];
  private readonly wave: Mesh<RingGeometry, MeshBasicMaterial>;
  private readonly extras = new Group();

  constructor() {
    super();
    this.slab.position.z = -0.25;
    this.add(this.slab, this.article);
    this.bars = AIRLINES.map((_, a) => AIRPORTS.map(() => this.put(new SoftBox(paint(COLOURS[a]!, { roughness: 0.55 }), 0.09))));
    this.values = AIRLINES.map((airline, a) => AIRPORTS.map((airport) => this.put(print(percent(at(airline, airport).rate), 0.4, { color: '#ffffff' }))));
    this.totals = AIRLINES.map((airline, a) => this.put(print(percent(overall(airline).rate), 0.95, { color: '#ffffff', weight: 800 })));
    this.names = AIRLINES.map((airline) => this.put(print(airline, 0.62, { color: '#ffffff' })));
    this.places = AIRPORTS.map((airport) => this.put(print(airport, 0.4)));
    const gold = paint(YELLOW, { roughness: 0.4, emissive: YELLOW, emissiveIntensity: 0.25 });
    const disc = (r: number, words: string, high: number) => {
      const coin = new Group();
      const body = new Mesh(new CylinderGeometry(r, r, 0.16, 36), gold);
      body.rotation.x = Math.PI / 2;
      body.castShadow = true;
      const word = print(words, high, { weight: 800 });
      word.position.z = 0.09;
      coin.add(body, word);
      return this.put(coin);
    };
    this.ticks = AIRPORTS.map(() => disc(0.34, '✓', 0.42));
    this.coins = [1, 2, 3].map((n) => disc(0.42, String(n), 0.52));
    this.titles = ['1. In total, America West looks better', '2. Now the same flights, airport by airport', '3. Alaska is late less often at all five', 'The total said one thing, every airport another'].map((text) => this.put(print(text, 0.66, { weight: 780 })));
    this.wave = this.put(new Mesh(new RingGeometry(0.86, 1, 64), new MeshBasicMaterial({ color: YELLOW, transparent: true, side: DoubleSide, toneMapped: false })));
    this.dress();
  }

  private put<M extends Mesh | Group>(mesh: M): M {
    this.add(mesh);
    return mesh;
  }

  /** The rest of a dashboard, at the back: a line, a ring and a cloud of dots, each on its card. */
  private dress() {
    const card = paint('#efe9fb');
    const violet = paint('#8a70f5');
    for (const x of [-5.1, 0, 5.1]) {
      const back = new SoftBox(card, 0.2).size(4.7, 2.1, 0.16);
      back.position.set(x, 3.35, 0.08);
      this.extras.add(back);
    }
    const hill = new CatmullRomCurve3([-7, -6.2, -5.5, -4.7, -4, -3.2].map((x, i) => new Vector3(x, 3.35, 0.3 + [0.2, 0.8, 0.5, 1.3, 1, 1.7][i]!)));
    const line = new Mesh(new TubeGeometry(hill, 60, 0.09, 8), violet);
    line.castShadow = true;
    const ringed = new Group();
    for (const [from, long, m] of [[0, 4.1, violet], [4.25, 1.9, paint('#ff4f7b')]] as const) {
      const part = new Mesh(new TorusGeometry(0.62, 0.22, 14, 40, long), m);
      part.rotation.z = from;
      part.castShadow = true;
      ringed.add(part);
    }
    ringed.position.set(0, 3.35, 0.4);
    this.extras.add(line, ringed);
    for (let i = 0; i < 14; i++) {
      const dot = new Mesh(new SphereGeometry(0.1 + (i % 3) * 0.05, 12, 10), i % 4 ? violet : paint('#ffc700'));
      dot.position.set(3.2 + ((i * 0.618) % 1) * 3.8, 2.6 + ((i * 0.377) % 1) * 1.5, 0.28);
      dot.castShadow = true;
      this.extras.add(dot);
    }
    this.add(this.extras);
  }

  draw(look: Look) {
    const { hang, clock } = look;
    const base = lerp(-1.25, -3.1, hang);
    const deep = 1.3;
    const some = look.split(2);
    AIRLINES.forEach((_, a) => {
      AIRPORTS.forEach((_, i) => {
        const s = look.split(i);
        const { x, wide, rate, aside } = bar(a, i, s);
        const grow = look.grown(i);
        const lit = look.tick(i) * (a === 0 ? 1 : 0);
        const up = Math.max(0.02, rate * grow * (1 + lit * ring(0, clock % 2.4, 9, 4) * 0.03));
        const tall = lerp(deep, up * HANGING, hang);
        const out = lerp(up * LYING, 0.5, hang);
        const mesh = this.bars[a]![i]!;
        mesh.size(wide, Math.max(0.02, tall), Math.max(0.02, out));
        mesh.position.set(x, lerp(base + deep / 2, base + tall / 2, hang) + aside * (1 - hang), out / 2 + (a ? 0 : Math.sin(Math.PI * clamp(s)) * 0.4 * hang));
        mesh.visible = grow > 0.01;
        const label = this.values[a]![i]!;
        show(label, clamp(s * 3 - 2) * clamp(grow));
        this.stand(label, x, base, tall, out, aside, hang, 0.32);
        label.material.color.set(hang > 0.5 ? NUMBERS[a]! : look.ink);
      });
      const label = this.totals[a]!;
      const { rate } = bar(a, 2, 0);
      const up = rate * look.grown(2);
      show(label, (1 - clamp(some * 4)) * clamp(look.grown(2) * 2 - 1));
      this.stand(label, a ? 3 : -3, base, lerp(deep, up * HANGING, hang), lerp(up * LYING, 0.5, hang), 0, hang, 0.62);
      label.material.color.set(hang > 0.5 ? NUMBERS[a]! : look.ink);
      const name = this.names[a]!;
      name.position.set(lerp(a ? 3 : -3, a ? 2.1 : -1.7, clamp(some)), lerp(base - lerp(0.72, 1.3, clamp(some)), lerp(base - 0.72, 3.2, clamp(some)), hang), 0.03);
      name.scale.setScalar(1 - 0.2 * hang * clamp(some));
      show(name, clamp(look.grown(2)));
      name.material.color.set(clamp(some) > 0.5 ? COLOURS[a]! : INK);
    });
    this.places.forEach((place, i) => {
      place.position.set((i - 2) * 2.8, base - lerp(0.5, 0.42, hang), 0.03);
      show(place, clamp(look.split(i) * 3 - 2));
    });
    this.ticks.forEach((tick, i) => {
      const { x, rate } = bar(0, i, 1);
      const much = look.tick(i);
      tick.visible = much > 0.01;
      const over = lerp(1.15, 1.02, hang);
      tick.position.set(x, lerp(base, base + rate * HANGING + over, hang), lerp(rate * LYING + over, 0.5, hang));
      tick.rotation.set((1 - hang) * 1.25, Math.max(0, 1 - much) * 5, 0);
      tick.scale.setScalar(Math.max(0.001, much));
    });
    this.coins.forEach((coin, i) => {
      const much = look.coin(i);
      const page = ease.inOut(clamp(look.reading.words * 1.4));
      const now = look.active === i ? 1.22 : 0.86;
      coin.visible = much > 0.01;
      const flat = [(i - 1) * 4.6, -4.1] as const;
      const slide = [(i - 1) * 1.15, -4.48] as const;
      coin.position.set(
        lerp(lerp(flat[0], slide[0], hang), STEPS[i]![0], page),
        lerp(lerp(flat[1], slide[1], hang), STEPS[i]![1], page),
        lerp(0.1, 0.12, hang) + Math.sin(Math.PI * page) * 1.5,
      );
      coin.scale.setScalar(Math.max(0.001, much * lerp(lerp(1, now * 0.82, hang), 0.9, page)));
    });
    this.titles.forEach((title, i) => {
      title.position.set(0, 4.05, 0.04);
      show(title, (look.titles[i] ?? 0) * clamp(hang * 3 - 2));
    });
    this.extras.visible = look.extras > 0.01;
    this.extras.scale.set(1, 1, Math.max(0.001, look.extras));
    this.extras.position.z = (look.extras - 1) * 0.3;

    this.article.draw(look.reading);
    // on the page the board is a figure like the others, without edges of its own
    this.slab.position.z = -0.25 - 0.3 * clamp(look.reading.open * 4);
    this.wave.visible = look.ripple > 0 && look.ripple < 1;
    this.wave.position.set(3, -2.6, 0.06);
    this.wave.scale.setScalar(0.4 + look.ripple * 9);
    this.wave.material.opacity = 1 - look.ripple;
  }

  /** A label over a bar: it stands up beside the top of a lying bar, and lies on the face of a hanging one. */
  private stand(label: Print, x: number, base: number, tall: number, out: number, aside: number, hang: number, gap: number) {
    label.position.set(x, lerp(base + aside - 0.02, base + tall + gap, hang), lerp(out + gap + 0.05, 0.4, hang));
    label.rotation.x = (1 - hang) * (Math.PI / 2) * 0.86;
  }
}

export const coinAt = (from: number, t: number) => pop(from, t, 0.45);
