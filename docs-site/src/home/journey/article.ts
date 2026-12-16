/**
 * The article the board becomes: one long page, with a column of words beside the charts they are about.
 * The manner is that of the long data essay, a transit map in the title included. Every mark is worked
 * out from the same flights as the board, which stays on the page as its first figure.
 */
import { CanvasTexture, CatmullRomCurve3, CylinderGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, RingGeometry, SphereGeometry, SRGBColorSpace, TubeGeometry, Vector3 } from 'three';
import { AIRLINES, AIRPORTS, at, count, overall, percent, weight } from '../flights.ts';
import { INK, SoftBox, YELLOW, clamp, ease, lerp, paint, pop, print, show, win, type Print } from './kit.ts';

export const HEAD = 11.8;
export const FOOT = -33.6;
const LEFT = -14.9;
const RIGHT = 8.6;
/** The middle of the page. The board hangs to the right of it, beside the words. */
export const MIDDLE = (LEFT + RIGHT) / 2;
const COLOURS = ['#0b8f84', '#d65a1f'];
const PALE = ['#a9d6d1', '#f3c3a8'];
const DARK = ['#07665e', '#a63c08'];
const total = overall('Alaska').flights + overall('America West').flights;

type Run = string | { readonly link: string };
interface Words extends Print {
  readonly links: readonly { readonly x: number; readonly y: number; readonly wide: number; readonly tall: number }[];
}
/** A paragraph set in a column, its links underlined with dots. The origin is its top left corner. */
function paragraph(runs: readonly Run[], wide: number, high: number): Words {
  const px = 56;
  const lead = 1.42;
  const font = `${px}px Charter, 'Iowan Old Style', Georgia, 'Times New Roman', serif`;
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d')!;
  pen.font = font;
  const most = (wide / high) * px;
  const placed: { word: string; x: number; line: number; link: number; long: number }[] = [];
  let x = 0;
  let line = 0;
  let links = 0;
  for (const run of runs) {
    const link = typeof run === 'string' ? 0 : ++links;
    // a link stays on one line, so what is pressed is one place
    for (const word of typeof run === 'string' ? run.split(/(?<= )/) : [run.link]) {
      const long = pen.measureText(word).width;
      if (x + pen.measureText(word.trimEnd()).width > most && x > 0) {
        x = 0;
        line++;
      }
      placed.push({ word, x, line, link, long });
      x += long;
    }
  }
  canvas.width = Math.ceil(most) + 4;
  canvas.height = Math.ceil((line + 1) * px * lead + 10);
  pen.font = font;
  pen.textBaseline = 'alphabetic';
  const k = high / px;
  const found: { x: number; y: number; wide: number; tall: number }[] = [];
  for (const { word, x: from, line: row, link, long } of placed) {
    const base = row * px * lead + px;
    pen.fillStyle = link ? '#2f6fb5' : '#2b2a31';
    pen.fillText(word, from, base);
    if (!link) continue;
    for (let dot = from; dot < from + long - 4; dot += 8) pen.fillRect(dot, base + 9, 4, 3);
    found.push({ x: from * k, y: -(base - px * 0.36) * k, wide: long * k, tall: px * 1.05 * k });
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const plane = new PlaneGeometry(canvas.width * k, canvas.height * k).translate((canvas.width * k) / 2, (-canvas.height * k) / 2, 0);
  const mesh = new Mesh(plane, new MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false })) as unknown as Words;
  return Object.assign(mesh, { wide, links: found });
}

export interface Reading {
  /** The page: 0 is the board alone, 1 is all of it. */
  readonly open: number;
  /** The time since the page opened, for words, and since each figure came into view. */
  readonly words: number;
  readonly figures: readonly [number, number, number];
  /** How far each link is pressed. */
  readonly presses: readonly [number, number, number];
  readonly clock: number;
}

const COLUMN = -13.1;
const PARAGRAPHS: readonly { readonly y: number; readonly runs: readonly Run[] }[] = [
  { y: 3.9, runs: ['In total, America West is late less often.'] },
  { y: 0.6, runs: ['But it is Alaska ', { link: 'at every airport.' }] },
  { y: -7.6, runs: [`Why? ${percent(weight('America West', 'Phoenix'), 0)} of America West’s flights used Phoenix, where delays are rare. For Alaska it was ${percent(weight('Alaska', 'Phoenix'), 0)}. `, { link: 'See where they fly.' }] },
  { y: -16.4, runs: ['From Alaska to America West, the line for each airport goes up. What goes down? ', { link: 'Only the total.' }] },
  { y: -25.4, runs: [`Each dot is one flight, ${count(total)} in all. The dark dots were late.`] },
];
/** Where the board's three steps stand on the page: beside the sentence each one became. */
export const STEPS = [[-13.9, 3.45], [-13.9, 0.15], [-13.9, -16.85]] as const;

export class Article extends Group {
  private readonly paper = new SoftBox(paint('#ffffff', { roughness: 0.95, emissive: '#ffffff', emissiveIntensity: 0.6 }), 0.22);
  private readonly head = new Group();
  private readonly texts: readonly Words[];
  private readonly marks: readonly (readonly Mesh[])[];
  private readonly threads: readonly Mesh<TubeGeometry>[][];
  private readonly routes: readonly { readonly line: Mesh<TubeGeometry>; readonly curve: CatmullRomCurve3; readonly stops: readonly Group[] }[];
  private readonly planes: InstancedMesh;
  private readonly halo: Mesh<RingGeometry, MeshBasicMaterial>;
  private readonly slopes: readonly Mesh<TubeGeometry>[];
  private readonly down: Mesh<TubeGeometry>;
  private readonly ends: readonly Print[];
  private readonly dots: readonly Mesh<PlaneGeometry, MeshBasicMaterial>[];
  private readonly titles: readonly Print[][];
  private readonly spokes: readonly Vector3[];

  constructor() {
    super();
    this.add(this.paper, this.head);
    const label = (words: string, high: number, x: number, y: number, more: Parameters<typeof print>[2] = {}, to: Group = this) => {
      const mesh = print(words, high, { left: true, ...more });
      mesh.position.set(x, y, 0.03);
      to.add(mesh);
      return mesh;
    };

    // The title, and a small map of the five airports round it.
    const band = new Mesh(new PlaneGeometry(RIGHT - LEFT - 0.5, HEAD - 5.6), new MeshBasicMaterial({ color: '#eceaf4', toneMapped: false }));
    band.position.set(MIDDLE, (HEAD + 5.1) / 2, 0.012);
    this.head.add(band);
    label('Which airline is', 1.42, LEFT + 0.85, 9.55, { weight: 800 }, this.head);
    label('late less often?', 1.42, LEFT + 0.85, 8.05, { weight: 800 }, this.head);
    label(`An interactive look at ${count(total)} flights`, 0.56, LEFT + 0.9, 6.95, { weight: 500, color: '#56545f' }, this.head);
    label('By a person and an agent', 0.42, LEFT + 0.9, 5.98, { weight: 500, color: '#908e99' }, this.head);
    const hub = new Vector3(5, 7.8, 0.06);
    this.spokes = AIRPORTS.map((_, i) => hub.clone().add(new Vector3(Math.cos(i * 1.2566 + 0.5) * 2.5, Math.sin(i * 1.2566 + 0.5) * 1.75, 0)));
    this.spokes.forEach((end, i) => {
      const tube = new Mesh(new TubeGeometry(new CatmullRomCurve3([hub, end]), 2, 0.055, 6), paint('#c9c6d4'));
      const dot = new Mesh(new SphereGeometry(0.22, 16, 12), paint(i % 2 ? COLOURS[1]! : COLOURS[0]!));
      dot.position.copy(end);
      this.head.add(tube, dot);
    });

    this.texts = PARAGRAPHS.map(({ y, runs }) => {
      const text = paragraph(runs, 4.75, 0.5);
      text.position.set(COLUMN, y, 0.03);
      this.add(text);
      return text;
    });
    const yellow = new MeshBasicMaterial({ color: YELLOW, toneMapped: false });
    this.marks = this.texts.map((text) => text.links.map(({ x, y, wide, tall }) => {
      const mark = new Mesh(new PlaneGeometry(wide, tall).translate(wide / 2, 0, 0), yellow);
      mark.position.set(COLUMN + x, text.position.y + y, 0.015);
      this.add(mark);
      return mark;
    }));

    // Where they fly: two lines of stations, each as large as its number of flights.
    const heading = (words: string, y: number) => label(words, 0.62, -7.4, y, { weight: 780 });
    const names: Print[][] = [[heading('Where they fly', -6.9)], [heading('Share of flights delayed', -15.9)], [heading('Every flight, one dot each', -24.6)]];
    this.routes = AIRLINES.map((airline, a) => {
      const row = a ? -12 : -9.2;
      const curve = new CatmullRomCurve3([[-7.3, row + 0.8], [-6.5, row], [-3, row], [0, row], [3, row], [6.6, row], [7.6, row - 1]].map(([x, y]) => new Vector3(x!, y!, 0.12)), false, 'catmullrom', 0.12);
      const line = new Mesh(new TubeGeometry(curve, 160, 0.13, 8), paint(COLOURS[a]!));
      line.castShadow = true;
      this.add(line);
      names[0]!.push(label(airline, 0.42, -7.4, row + 1.35, { color: COLOURS[a]! }));
      const stops = AIRPORTS.map((airport, i) => {
        const { flights } = at(airline, airport);
        const r = Math.sqrt(flights) * 0.0142;
        const stop = new Group();
        for (const [size, colour, deep] of [[r + 0.1, COLOURS[a]!, 0.5], [r, '#ffffff', 0.56]] as const) {
          const disc = new Mesh(new CylinderGeometry(size, size, deep, 40).rotateX(Math.PI / 2), paint(colour));
          disc.castShadow = true;
          stop.add(disc);
        }
        const big = r > 0.6;
        const number = print(count(flights), big ? 0.46 : 0.34, { color: DARK[a]!, weight: 760 });
        number.position.set(0, big ? 0 : -r - 0.42, 0.3);
        stop.add(number);
        stop.position.set((i - 2) * 2.8, row, 0.14);
        this.add(stop);
        return stop;
      });
      return { line, curve, stops };
    });
    AIRPORTS.forEach((airport, i) => {
      const name = print(airport, 0.36, { weight: 600, color: '#56545f' });
      name.position.set((i - 2) * 2.8, -13.75, 0.03);
      this.add(name);
      names[0]!.push(name);
    });
    this.planes = new InstancedMesh(new SphereGeometry(0.18, 12, 10), paint(INK), 12);
    this.planes.frustumCulled = false;
    this.halo = new Mesh(new RingGeometry(1.2, 1.36, 48), new MeshBasicMaterial({ color: YELLOW, transparent: true, toneMapped: false }));
    this.halo.position.set(-2.8, -12, 0.45);
    this.add(this.planes, this.halo);

    // From one airline to the other: each airport's line goes up, the total's goes down.
    const level = (rate: number) => -22.9 + rate * 20.5;
    const [from, to] = [-4.9, 4.1];
    const slope = (a: number, b: number, thick: number, colour: string, z: number) => {
      const mesh = new Mesh(new TubeGeometry(new CatmullRomCurve3([new Vector3(from, level(a), z), new Vector3(to, level(b), z)]), 60, thick, 8), paint(colour));
      mesh.castShadow = true;
      this.add(mesh);
      return mesh;
    };
    const rates = AIRPORTS.map((airport) => ({ name: airport as string, a: at('Alaska', airport).rate, b: at('America West', airport).rate }));
    this.slopes = rates.map(({ a, b }) => slope(a, b, 0.06, '#8a70f5', 0.1));
    const sum = { name: 'Total', a: overall('Alaska').rate, b: overall('America West').rate };
    this.down = slope(sum.a, sum.b, 0.11, INK, 0.16);
    for (const [x, name, a] of [[from, 'Alaska', 0], [to, 'America West', 1]] as const) {
      const rule = new Mesh(new PlaneGeometry(0.035, 6.4), new MeshBasicMaterial({ color: '#c9c6d4', toneMapped: false }));
      rule.position.set(x, -19.85, 0.02);
      const under = print(name, 0.42, { color: COLOURS[a]! });
      under.position.set(x, -23.4, 0.03);
      this.add(rule, under);
      names[1]!.push(under);
    }
    /** Keeps labels that want the same place from lying on each other. */
    const apart = (wanted: readonly number[]) => {
      const order = wanted.map((y, i) => [y, i] as const).sort((p, q) => p[0] - q[0]);
      const out = [...wanted];
      for (let round = 0; round < 12; round++) for (let n = 1; n < order.length; n++) {
        const [low, high] = [order[n - 1]![1], order[n]![1]];
        const lack = 0.44 - (out[high]! - out[low]!);
        if (lack > 0) {
          out[high] = out[high]! + lack / 2;
          out[low] = out[low]! - lack / 2;
        }
      }
      return out;
    };
    const all = [...rates, sum];
    const lefts = apart(all.map(({ a }) => level(a)));
    const rights = apart(all.map(({ b }) => level(b)));
    this.ends = all.flatMap(({ name, a, b }, i) => {
      const bold = name === 'Total';
      const style = { weight: bold ? 800 : 560, color: bold ? INK : '#56545f' };
      const left = print(percent(a), 0.36, style);
      left.position.set(from - 0.75, lefts[i]!, 0.03);
      this.add(left);
      return [left, label(`${percent(b)} ${name}`, 0.36, to + 0.22, rights[i]!, style)];
    });

    // Every flight.
    const pitch = 12;
    const rows = 40;
    this.dots = AIRLINES.map((airline, a) => {
      const blocks = AIRPORTS.map((airport) => at(airline, airport));
      const columns = blocks.map(({ flights }) => Math.ceil(flights / rows));
      const gap = 2;
      const across = columns.reduce((n, c) => n + c, 0) + gap * 4;
      const canvas = document.createElement('canvas');
      canvas.width = across * pitch;
      canvas.height = rows * pitch;
      const pen = canvas.getContext('2d')!;
      let x = 0;
      blocks.forEach(({ flights, delayed }, b) => {
        for (let n = 0; n < flights; n++) {
          pen.fillStyle = n < delayed ? DARK[a]! : PALE[a]!;
          pen.beginPath();
          pen.arc((x + Math.floor(n / rows) + 0.5) * pitch, canvas.height - ((n % rows) + 0.5) * pitch, pitch * 0.4, 0, 7);
          pen.fill();
        }
        x += columns[b]! + gap;
      });
      const map = new CanvasTexture(canvas);
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 8;
      const k = 0.0815;
      const mesh = new Mesh(new PlaneGeometry(across * k, rows * k).translate((across * k) / 2, 0, 0), new MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }));
      mesh.position.set(-7.4, a ? -31.2 : -27.2, 0.03);
      this.add(mesh);
      names[2]!.push(label(airline, 0.36, a ? -7.4 : -7.4 + across * k + 0.3, a ? -29.25 : -28.6, { color: COLOURS[a]! }));
      return mesh;
    });
    this.titles = names;

    // From a pressed link to what it is about.
    const link = (p: number) => {
      const mark = this.marks[p]![this.marks[p]!.length - 1]!;
      return mark.position.clone().add(new Vector3(this.texts[p]!.links.at(-1)!.wide, 0, 0.1));
    };
    const thread = (p: number, end: Vector3) => {
      const start = link(p);
      const curve = new CatmullRomCurve3([start, start.clone().lerp(end, 0.3).add(new Vector3(0, 0.5, 1.1)), start.clone().lerp(end, 0.75).add(new Vector3(0, 0.6, 1.2)), end]);
      const mesh = new Mesh(new TubeGeometry(curve, 70, 0.06, 6), paint(YELLOW, { emissive: YELLOW, emissiveIntensity: 0.5 }));
      mesh.frustumCulled = false;
      this.add(mesh);
      return mesh;
    };
    this.threads = [
      AIRPORTS.map((airport, i) => thread(1, new Vector3((i - 2) * 2.8 - 0.53, -3.1 + at('Alaska', airport).rate * 17 + 1.02, 0.6))),
      [thread(2, new Vector3(-3.6, -11.2, 0.4))],
      [thread(3, new Vector3(from - 1.35, lefts.at(-1)!, 0.25))],
    ];
  }

  /** Where a reader presses a link: under its last word. */
  link(i: number) {
    const { x, y, wide, tall } = this.texts[i + 1]!.links.at(-1)!;
    return [COLUMN + x + wide * 0.82, this.texts[i + 1]!.position.y + y - tall * 0.45, 0.3] as const;
  }

  draw({ open, words, figures, presses, clock }: Reading) {
    this.visible = open > 0;
    if (!this.visible) return;
    // First to the sides, then down to the ground like a roll of paper let go.
    const wide = ease.inOut(win(0, 0.3, open));
    const down = ease.bounce(win(0.22, 1, open));
    const [left, right] = [lerp(-8, LEFT, wide), lerp(8, RIGHT, wide)];
    const [top, foot] = [lerp(5, HEAD, wide), lerp(-5, FOOT, down)];
    this.paper.size(right - left, top - foot, 0.5).position.set((left + right) / 2, (top + foot) / 2, -0.25);
    this.head.visible = wide > 0.96;
    this.texts.forEach((text, i) => {
      const at = i < 2 ? i * 0.35 : 0.5;
      show(text, win(at, at + 0.4, words));
    });
    this.titles.forEach((group, f) => group.forEach((title, i) => show(title, win(0.1 + i * 0.05, 0.5 + i * 0.05, figures[f]!))));

    const [fly, rates, flights] = figures;
    const trip = new Object3D();
    this.routes.forEach(({ line, curve, stops }, a) => {
      const drawn = ease.inOut(win(a * 0.15, 0.9 + a * 0.15, fly));
      line.visible = drawn > 0;
      line.geometry.setDrawRange(0, Math.floor(160 * drawn) * 48);
      stops.forEach((stop, i) => {
        const much = pop(0.15 + a * 0.15 + i * 0.13, fly, 0.55) * (a && i === 1 ? 1 + Math.sin(clock * 7) * 0.05 * presses[1] : 1);
        stop.visible = much > 0.01;
        stop.scale.setScalar(Math.max(0.001, much));
      });
      for (let n = 0; n < 6; n++) {
        const along = (((clock * (a ? -0.07 : 0.07) + n / 6) % 1) + 1) % 1;
        trip.position.copy(curve.getPointAt(along)).z = 0.18;
        trip.scale.setScalar(Math.max(0.001, win(0.9, 1.2, fly)));
        trip.updateMatrix();
        this.planes.setMatrixAt(a * 6 + n, trip.matrix);
      }
    });
    this.planes.visible = fly > 0.9;
    this.planes.instanceMatrix.needsUpdate = true;
    this.halo.visible = presses[1] > 0.01;
    this.halo.scale.setScalar(1 + (Math.sin(clock * 5) + 1) * 0.05);
    this.halo.material.opacity = presses[1];

    this.slopes.forEach((mesh, i) => mesh.geometry.setDrawRange(0, Math.floor(60 * ease.inOut(win(i * 0.1, 0.7 + i * 0.1, rates))) * 48));
    this.down.geometry.setDrawRange(0, Math.floor(60 * ease.inOut(win(0.7, 1.5, rates))) * 48);
    this.down.position.z = presses[2] * 0.25;
    this.ends.forEach((end, i) => show(end, win(0.2 + i * 0.05, 0.5 + i * 0.05, rates)));

    this.dots.forEach((mesh, a) => {
      const much = Math.max(0.001, ease.inOut(win(a * 0.2, 1.1 + a * 0.2, flights)));
      mesh.visible = much > 0.002;
      mesh.scale.x = much;
      mesh.material.map!.repeat.x = much;
    });

    const pressed = [0, presses[0], presses[1], presses[2], 0];
    this.marks.forEach((marks, p) => marks.forEach((mark) => {
      mark.visible = pressed[p]! > 0.01;
      mark.scale.x = Math.max(0.001, clamp(pressed[p]! * 2));
    }));
    this.threads.forEach((group, p) => group.forEach((mesh, i) => {
      const much = ease.inOut(win(0.1 + i * 0.09, 0.6 + i * 0.09, presses[p]!));
      mesh.visible = much > 0.01;
      mesh.geometry.setDrawRange(0, Math.floor(70 * much) * 36);
    }));
    for (const spoke of this.head.children) if (spoke instanceof Mesh && spoke.geometry instanceof SphereGeometry) spoke.scale.setScalar(1 + Math.sin(clock * 3 + spoke.position.x) * 0.12);
  }
}
