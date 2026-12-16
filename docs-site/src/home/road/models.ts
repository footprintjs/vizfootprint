/** One small clay model for each stop. Each stands on its own floor, about four wide and four high, and acts out its feature by the clock. */
import { CanvasTexture, CapsuleGeometry, CatmullRomCurve3, ExtrudeGeometry, Group, InstancedMesh, Mesh, Object3D, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, CylinderGeometry, type BufferGeometry, type Material } from 'three';
import { INK, SoftBox, clamp, ease, lerp, paint, print, show, win, type Print } from '../journey/kit.ts';
import { rng } from '../film/math.ts';

type V = readonly [number, number, number];
export interface Model {
  readonly body: Group;
  /** `t` is the clock, in seconds. Every model repeats, so any moment can be drawn. */
  draw(t: number): void;
}
const WHITE = '#fffdf8';
export const clay = (colour: string, more = {}) => paint(colour, { roughness: 0.82, ...more });
export const put = <T extends Object3D>(to: Object3D, what: T, [x, y, z]: V): T => {
  what.position.set(x, y, z);
  to.add(what);
  return what;
};
export const solid = (to: Object3D, shape: BufferGeometry, material: Material, at: V) => {
  const mesh = put(to, new Mesh(shape, material), at);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};
export const box = (to: Object3D, [w, h, d]: V, material: Material, at: V, round = 0.12) => put(to, new SoftBox(material, round).size(w, h, d), at);
export const ball = (to: Object3D, r: number, material: Material, at: V) => solid(to, new SphereGeometry(r, 24, 18), material, at);
export const tube = (to: Object3D, points: readonly V[], r: number, material: Material, bend = 0.2) => solid(to, new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'catmullrom', bend), 48, r, 10), material, [0, 0, 0]);
export const words = (to: Object3D, text: string, high: number, at: V, color = INK, left = false): Print => put(to, print(text, high, { color, left }), at);
/** Through a list of moments, softly from each to the next: [when, value]. */
const keys = (list: readonly (readonly [number, number])[], t: number) => {
  let i = list.findIndex(([when]) => when > t);
  if (i < 0) i = list.length;
  if (i === 0) return list[0]![1];
  if (i === list.length) return list[i - 1]![1];
  const [a, from] = list[i - 1]!;
  const [b, to] = list[i]!;
  return lerp(from, to, ease.inOut(win(a, b, t)));
};
const beat = (t: number, long: number) => ((t % long) + long) % long;

/** Forward, back, and another way. The first way stays. */
function history(hot: string): Model {
  const body = new Group();
  const [first, other, post] = [clay(WHITE), clay('#5a35c8'), clay('#e0a800')];
  const X = [-1.9, -0.65, 0.65, 1.9];
  const [UP, LOW] = [3.1, 1.5];
  tube(body, [[X[0]!, UP, 0], [X[3]!, UP, 0]], 0.13, first);
  for (const x of X) ball(body, 0.36, first, [x, UP, 0]);
  const branch = tube(body, [[X[1]!, UP, 0], [-0.35, 2.2, 0], [0.1, LOW, 0], [X[2]!, LOW, 0], [X[3]!, LOW, 0]], 0.13, other);
  const late = [X[2]!, X[3]!].map((x) => ball(body, 0.36, other, [x, LOW, 0]));
  for (const x of [X[0]!, X[3]!]) solid(body, new CylinderGeometry(0.1, 0.14, UP, 14), post, [x, UP / 2, -0.25]);
  const here = solid(body, new TorusGeometry(0.56, 0.11, 14, 36), clay(hot, { emissive: hot, emissiveIntensity: 0.2 }), [0, 0, 0.1]);
  return {
    body,
    draw(t) {
      const at = beat(t, 8);
      const x = keys([[0.3, 0], [0.8, 1], [1.3, 1], [1.8, 2], [2.3, 2], [2.8, 3], [3.5, 3], [4.3, 1], [4.7, 1], [5.4, 2], [5.8, 2], [6.3, 3], [7.6, 3], [8, 0]], at);
      const down = keys([[4.7, 0], [5.4, 1], [7.6, 1], [8, 0]], at);
      const i = Math.min(2, Math.floor(x));
      here.position.set(lerp(X[i]!, X[i + 1]!, x - i), lerp(UP, LOW, down), 0.12);
      here.rotation.y = Math.sin(at * 1.6) * 0.3;
      const grow = at < 4.7 ? 0 : win(4.7, 6.2, at) * (1 - win(7.6, 7.9, at));
      branch.geometry.setDrawRange(0, Math.floor(48 * grow) * 60);
      late.forEach((one, n) => one.scale.setScalar(Math.max(0.001, win(5.2 + n * 0.8, 5.5 + n * 0.8, at) * (1 - win(7.6, 7.9, at)))));
    },
  };
}

/** Four libraries, four blocks, one set of numbers. */
function libraries(hot: string): Model {
  const body = new Group();
  const faces = ['D3', 'visx', 'ECharts', 'Highcharts'].map((name, i) => {
    const block = put(body, new Group(), [i % 2 ? 1.12 : -1.12, i < 2 ? 3.25 : 1.1, 0]);
    box(block, [2.1, 2.05, 1.1], clay(i % 3 ? hot : WHITE), [0, 0, 0], 0.2);
    const on = clay(i % 3 ? WHITE : hot);
    words(block, name, 0.3, [0, -0.7, 0.57], INK);
    const z = 0.6;
    if (i === 0) [0.95, 0.5, 0.72, 0.36].forEach((h, n) => box(block, [0.27, h, 0.2], on, [-0.57 + n * 0.38, -0.4 + h / 2, z], 0.06));
    else if (i === 1) {
      const line: V[] = [[-0.65, 0.5, z], [-0.2, 0.02, z], [0.22, 0.28, z], [0.65, -0.28, z]];
      tube(block, line, 0.06, on);
      for (const at of line) ball(block, 0.13, on, at);
    } else if (i === 2) {
      const area = new Shape();
      area.moveTo(-0.72, -0.4);
      area.lineTo(-0.72, 0.35);
      area.bezierCurveTo(-0.35, 0.4, -0.3, -0.15, 0, 0.1);
      area.bezierCurveTo(0.3, 0.35, 0.3, 0.7, 0.72, 0.5);
      area.lineTo(0.72, -0.4);
      solid(block, new ExtrudeGeometry(area, { depth: 0.12, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 20 }), on, [0, 0, 0.54]);
    } else [[0, 2.1], [2.35, 1.2], [3.8, 2.2]].forEach(([from, long]) => { solid(block, new TorusGeometry(0.42, 0.13, 12, 32, long), on, [0, 0.13, z]).rotation.z = from!; });
    return block;
  });
  return {
    body,
    draw(t) {
      const now = beat(t, 6) / 1.5;
      faces.forEach((block, i) => {
        const much = Math.sin(Math.PI * win(i, i + 1, now)) ** 0.7;
        block.position.z = much * 0.95;
        block.rotation.y = much * Math.sin((now - i) * 5) * 0.18;
      });
    },
  };
}

/** A map is layers. They come apart, and go back. */
function maps(hot: string): Model {
  const body = new Group();
  const tilted = put(body, new Group(), [0, 0.6, 0]);
  tilted.rotation.set(0.34, -0.42, 0);
  const layers = [0, 1, 2].map(() => put(tilted, new Group(), [0, 0, 0]));
  const [land, roads, places] = layers as [Group, Group, Group];
  box(land, [4.1, 0.3, 3], clay('#a9e3d9'), [0, 0, 0], 0.14);
  const tones = [clay('#e6fbf7'), clay('#7fd0c4'), clay('#d2f3ee')];
  const PARTS: readonly (readonly [number, number, number, number])[] = [[-1.2, -0.75, 1.4, 1.1], [0.55, -0.75, 1.7, 1.1], [-0.75, 0.65, 2.3, 1.3], [1.35, 0.65, 1.15, 1.3]];
  PARTS.forEach(([x, z, w, d], i) => box(land, [w, 0.2, d], tones[i % 3]!, [x, 0.2, z], 0.08));
  tube(roads, [[-1.95, 0.36, 1.1], [-0.6, 0.36, 0.3], [0.1, 0.36, -0.2], [0.9, 0.36, -0.1], [1.95, 0.36, -1]], 0.08, clay('#ffc700'));
  tube(roads, [[-0.4, 0.36, -1.4], [0.1, 0.36, -0.2], [0.5, 0.36, 1.4]], 0.06, clay(WHITE));
  const pin = clay('#ff5c80');
  const pins = ([[-1.25, -0.6], [0.15, -0.2], [1.3, 0.75], [-0.9, 0.85]] as const).map(([x, z]) => {
    const one = put(places, new Group(), [x, 0.32, z]);
    solid(one, new CylinderGeometry(0.24, 0.02, 0.5, 18), pin, [0, 0.25, 0]);
    ball(one, 0.27, pin, [0, 0.6, 0]);
    ball(one, 0.11, clay(WHITE), [0, 0.64, 0.2]);
    return one;
  });
  const block = clay(hot);
  for (const [x, z, h] of [[0.75, -1, 0.9], [1.15, -0.95, 0.55], [-0.4, 0.95, 0.45]] as const) box(places, [0.32, h, 0.32], block, [x, 0.3 + h / 2, z], 0.06);
  return {
    body,
    draw(t) {
      const at = beat(t, 6);
      const apart = keys([[0.6, 0], [1.7, 1], [4, 1], [5, 0]], at);
      roads.position.y = apart * 1;
      places.position.y = apart * 2;
      tilted.rotation.y = -0.42 + Math.sin(t * 0.5) * 0.12;
      pins.forEach((one, i) => { one.position.y = 0.32 + Math.abs(Math.sin(t * 2.2 + i)) * 0.14; });
    },
  };
}

/** One bar is pressed, and the other chart answers. */
function linked(hot: string): Model {
  const body = new Group();
  const [pale, picked, frame] = [clay('#a9c4fa'), clay('#ffc700'), clay(WHITE)];
  const ARC: readonly V[] = [[-1.42, 1.85, 0.6], [-1.1, 3.4, 0.95], [-0.1, 4.25, 0.9], [0.85, 3.6, 0.6], [1.16, 2.35, 0]];
  const near = put(body, new Group(), [-1.25, 0, 0.5]);
  const far = put(body, new Group(), [1.35, 0, -0.3]);
  near.rotation.y = 0.18;
  far.rotation.y = -0.22;
  for (const board of [near, far]) {
    box(board, [2.3, 3.3, 0.3], frame, [0, 1.9, -0.3], 0.16);
    box(board, [1.8, 0.1, 0.4], clay(hot), [0, 0.62, 0.05], 0.05);
  }
  const bars = [1.9, 1.1, 1.5, 0.8].map((h, i) => ({ h, bar: box(near, [0.32, h, 0.32], i === 1 ? picked : pale, [-0.66 + i * 0.44, 0.67 + h / 2, 0.05], 0.07) }));
  const answers = [1.5, 2.1, 1, 1.7].map((h, i) => ({ h, to: [0.6, 1.5, 0.3, 1][i]!, bar: new SoftBox(clay('#a9c4fa'), 0.07), i }));
  answers.forEach(({ bar }) => far.add(bar));
  const gold = answers.map(({ bar }) => bar.material as ReturnType<typeof clay>);
  const thread = tube(body, ARC, 0.06, picked, 0.5);
  const spark = ball(body, 0.15, picked, [0, 0, 0]);
  const path = new CatmullRomCurve3(ARC.map((at) => new Vector3(...at)), false, 'catmullrom', 0.5);
  return {
    body,
    draw(t) {
      const at = beat(t, 5);
      const press = Math.sin(Math.PI * win(0.5, 0.95, at));
      const chosen = bars[1]!;
      chosen.bar.position.z = 0.05 - press * 0.16;
      const fly = win(0.85, 1.55, at);
      thread.geometry.setDrawRange(0, at > 4.5 ? 0 : Math.floor(48 * fly) * 60);
      spark.visible = fly > 0 && fly < 1;
      path.getPoint(fly, spark.position);
      answers.forEach(({ h, to, bar, i }) => {
        const f = ease.back(win(1.5 + i * 0.08, 2.1 + i * 0.08, at)) * (1 - ease.inOut(win(4.3, 4.8, at)));
        const now = Math.max(0.1, lerp(h, to, f));
        bar.size(0.32, now, 0.32).position.set(-0.66 + i * 0.44, 0.67 + now / 2, 0.05);
        gold[i]!.color.set('#a9c4fa').lerp(picked.color, clamp(f));
      });
    },
  };
}

/** Somebody new: a round of clay behind the two, and a welcome. */
function meet(hot: string): Model {
  const body = new Group();
  const back = solid(body, new CylinderGeometry(2.5, 2.5, 0.35, 64), clay('#ffc700'), [0, 2.35, -0.6]);
  back.rotation.x = Math.PI / 2;
  const rays = Array.from({ length: 14 }, (_, i) => {
    const ray = put(body, new Group(), [0, 2.35, -0.6]);
    ray.rotation.z = (i / 14) * Math.PI * 2;
    const one = box(ray, [0.26, 0.7, 0.26], clay(i % 2 ? '#ff4f7b' : WHITE), [0, 3.05, 0], 0.12);
    return { one, i };
  });
  return { body, draw: (t) => rays.forEach(({ one, i }) => { one.position.y = 3.05 + Math.max(0, Math.sin(t * 3 - i * 0.9)) * 0.3; }) };
}

/** A chart on one side. On the other, the same chart in words. */
function context(hot: string): Model {
  const body = new Group();
  const [pale, picked] = [clay('#d9cdfd'), clay('#ffc700')];
  const chart = put(body, new Group(), [-1.45, 0, 0]);
  chart.rotation.y = 0.2;
  box(chart, [2.1, 3.1, 0.3], clay(WHITE), [0, 1.8, -0.3], 0.16);
  [2.1, 1.1, 1.5, 0.8].forEach((h, i) => box(chart, [0.34, h, 0.34], i === 2 ? picked : pale, [-0.66 + i * 0.44, 0.5 + h / 2, 0.02], 0.07));
  const lines = ['bar chart', 'x: drink', '4 marks', 'picked: tea'].map((text, i) => {
    const line = put(body, new Group(), [0, 0, 0]);
    const last = i === 3;
    box(line, [2.35, 0.66, 0.34], clay(last ? '#ffc700' : hot), [0, 0, 0], 0.16);
    words(line, text, 0.34, [0, 0, 0.19], last ? INK : '#ffffff');
    return { line, i };
  });
  return {
    body,
    draw(t) {
      const at = beat(t, 7);
      lines.forEach(({ line, i }) => {
        const f = ease.back(win(0.6 + i * 0.55, 1.15 + i * 0.55, at)) * (1 - win(6.3, 6.7, at));
        line.visible = f > 0.01;
        line.position.set(lerp(-0.7, 1.5, f), 3.35 - i * 0.82, lerp(-0.1, 0.35, f));
        line.scale.setScalar(clamp(f, 0.01, 1.06));
      });
    },
  };
}

export const tipShape = () => {
  const tip = new Shape();
  tip.moveTo(0, 0);
  for (const [x, y] of [[0, -1.5], [0.36, -1.17], [0.6, -1.72], [0.86, -1.6], [0.62, -1.07], [1.08, -1.04]] as const) tip.lineTo(x, y);
  return tip;
};
/** The arrow goes first. A person says yes. Then the bar is picked. */
function screen(hot: string): Model {
  const body = new Group();
  box(body, [4.4, 3.3, 0.35], clay(WHITE), [0, 1.95, -0.4], 0.22);
  const target = clay(hot);
  [1.5, 2.1, 1.2, 0.8].forEach((h, i) => box(body, [0.46, h, 0.4], i === 1 ? target : clay('#a08cf0'), [-1.35 + i * 0.66, 0.55 + h / 2, 0], 0.09));
  const yes = put(body, new Group(), [1.5, 2.95, 0.1]);
  box(yes, [1.15, 0.62, 0.36], clay('#ffc700', { emissive: '#ffc700', emissiveIntensity: 0.15 }), [0, 0, 0], 0.18);
  words(yes, 'Yes', 0.36, [0, 0, 0.2]);
  const arrow = new Group();
  body.add(arrow);
  const cut = (deep: number, bevel: number, colour: string, z: number) => solid(arrow, new ExtrudeGeometry(tipShape(), { depth: deep, bevelSize: bevel, bevelThickness: 0.03, bevelSegments: 2 }), clay(colour), [0, 0, z]);
  cut(0.12, 0.1, WHITE, 0);
  cut(0.2, 0.02, '#6747cb', 0.01);
  const pale = target.color.clone();
  const gold = clay('#ffc700').color;
  return {
    body,
    draw(t) {
      const at = beat(t, 6.5);
      const go = keys([[0.3, 0], [1.5, 1], [5.6, 1], [6.3, 0]], at);
      const tap = Math.sin(Math.PI * win(3, 3.35, at));
      arrow.position.set(lerp(2.6, -0.6, go), lerp(0.9, 2.1, go) + Math.sin(go * Math.PI) * 0.8 - tap * 0.18, 0.75 - tap * 0.25);
      arrow.rotation.z = 0.1;
      yes.scale.setScalar(Math.max(0.001, ease.back(win(1.7, 2.1, at)) * (1 - win(5.6, 5.9, at))));
      yes.position.z = 0.1 - Math.sin(Math.PI * win(2.5, 2.8, at)) * 0.2;
      target.color.copy(pale).lerp(gold, win(3.1, 3.4, at) * (1 - win(5.6, 6, at)));
    },
  };
}

/** From mark to mark with the keyboard, and each one is said. */
function accessible(hot: string): Model {
  const body = new Group();
  const tones = ['#d5f3dc', '#8fd6a5', '#d5f3dc', '#8fd6a5'].map((c) => clay(c));
  const HIGH = [2.3, 1.3, 1.2, 0.95];
  box(body, [4.1, 0.28, 1.1], clay(WHITE), [0, 0.5, 0], 0.12);
  HIGH.forEach((h, i) => box(body, [0.62, h, 0.62], tones[i]!, [-1.35 + i * 0.9, 0.64 + h / 2, 0], 0.12));
  const gold = clay('#ffc700', { emissive: '#ffc700', emissiveIntensity: 0.2 });
  const ring = put(body, new Group(), [0, 0, 0.36]);
  const sides = [0, 1, 2, 3].map(() => { const side = new SoftBox(gold, 0.06); ring.add(side); return side; });
  const says = put(body, new Group(), [0, 3.95, 0.2]);
  box(says, [2.5, 0.8, 0.4], clay(hot), [0, 0, 0], 0.24);
  const tail = box(says, [0.34, 0.34, 0.3], clay(hot), [0, -0.4, 0], 0.06);
  tail.rotation.z = Math.PI / 4;
  const texts = ['latte, 58', 'tea, 32', 'mocha, 30', 'cocoa, 24'].map((text) => words(says, text, 0.42, [0, 0, 0.23], '#ffffff'));
  return {
    body,
    draw(t) {
      const now = beat(t, 6.4) / 1.6;
      const i = Math.floor(now);
      const from = (i + 3) % 4;
      const f = ease.back(win(0, 0.25, now - i));
      const x = -1.35 + lerp(from, i, f) * 0.9;
      const tall = lerp(HIGH[from]!, HIGH[i]!, f) + 0.26;
      const middle = 0.64 + tall / 2 - 0.08;
      sides[0]!.size(0.09, tall, 0.12).position.set(x - 0.43, middle, 0);
      sides[1]!.size(0.09, tall, 0.12).position.set(x + 0.43, middle, 0);
      sides[2]!.size(0.95, 0.09, 0.12).position.set(x, middle + tall / 2, 0);
      sides[3]!.size(0.95, 0.09, 0.12).position.set(x, middle - tall / 2, 0);
      tail.position.x = clamp(x, -1, 1);
      says.position.x = x * 0.35;
      says.scale.setScalar(1 + Math.sin(Math.PI * win(0.02, 0.3, now - i)) * 0.07);
      texts.forEach((text, n) => show(text, n === i ? 1 : 0));
    },
  };
}

/** An open book. A phrase on one page leads to the bar on the other. */
function story(hot: string): Model {
  const body = new Group();
  const book = put(body, new Group(), [0, 0.75, 0]);
  book.rotation.x = 0.62;
  const cover = clay(hot);
  const pages = [-1, 1].map((side) => {
    const page = put(book, new Group(), [0, 0, 0]);
    page.rotation.y = side * -0.2;
    box(page, [2.3, 3.2, 0.16], cover, [side * 1.15, 1.5, -0.14], 0.08);
    box(page, [2.12, 3, 0.16], clay(WHITE), [side * 1.12, 1.5, 0], 0.07);
    return page;
  }) as [Group, Group];
  const ink = clay('#d9cfc0');
  [1.6, 1.3, 1.6, 1.45, 1.6, 0.9].forEach((w, i) => i !== 2 && box(pages[0], [w, 0.13, 0.08], ink, [-1.95 + w / 2, 2.6 - i * 0.4, 0.1], 0.04));
  const cite = box(pages[0], [1.25, 0.22, 0.14], clay('#6747cb'), [-1.32, 1.8, 0.1], 0.06);
  const bars = [0.9, 1.6, 0.6].map((h, i) => ({ h, bar: new SoftBox(clay(i === 1 ? '#6747cb' : '#ffcf9c'), 0.07), i }));
  bars.forEach(({ bar }) => pages[1].add(bar));
  box(pages[1], [1.7, 0.1, 0.5], cover, [1.12, 0.62, 0.2], 0.04);
  const thread = tube(book, [[-0.75, 1.75, 0.35], [-0.2, 2.2, 1.1], [0.55, 2.5, 1.2], [1.08, 2.15, 0.7]], 0.055, clay('#6747cb'), 0.5);
  return {
    body,
    draw(t) {
      const at = beat(t, 6);
      cite.scale.setScalar(1 + Math.sin(Math.PI * win(0.6, 1, at)) * 0.12);
      thread.geometry.setDrawRange(0, at > 5.4 ? 0 : Math.floor(48 * ease.inOut(win(0.9, 1.8, at))) * 60);
      bars.forEach(({ h, bar, i }) => {
        const up = ease.back(win(1.7 + i * 0.1, 2.3 + i * 0.1, at)) * (1 - ease.inOut(win(5.2, 5.7, at)));
        const now = Math.max(0.12, h * lerp(0.25, 1, up));
        bar.size(0.36, now, 0.36).position.set(0.6 + i * 0.52, 0.66 + now / 2, 0.25);
      });
    },
  };
}

/** Every row counted into an answer. */
const ROWS = 720;
function large(hot: string): Model {
  const body = new Group();
  const dots = new InstancedMesh(new SphereGeometry(0.085, 10, 8), clay('#ffffff', { emissive: hot, emissiveIntensity: 0.35 }), ROWS);
  dots.frustumCulled = false;
  dots.castShadow = true;
  body.add(dots);
  const colours = [hot, '#ffc700', '#ff7a9c'].map((c) => clay(c).color);
  const random = rng(7);
  const rows = Array.from({ length: ROWS }, (_, i) => {
    const stack = i < 360 ? 0 : i < 570 ? 1 : 2;
    const n = i - [0, 360, 570][stack]!;
    dots.setColorAt(i, colours[stack]!);
    const [round, up, far] = [random() * Math.PI * 2, random() * 2 - 1, 1 + random() * 1.25];
    const flat = Math.sqrt(1 - up * up);
    return {
      cloud: new Vector3(Math.cos(round) * flat * far * 1.15, 2.7 + up * far * 0.95, Math.sin(round) * flat * far),
      stacked: new Vector3(-1.5 + stack * 1.5 + ((n % 6) - 2.5) * 0.17, 0.5 + Math.floor(n / 24) * 0.19, (Math.floor((n % 24) / 6) - 1.5) * 0.17),
      late: (Math.floor(n / 24) / 15) * 0.9 + random() * 0.25,
    };
  });
  box(body, [4.5, 0.28, 1.3], clay('#4a5fc4'), [0, 0.26, 0], 0.12);
  const one = new Object3D();
  return {
    body,
    draw(t) {
      const at = beat(t, 8);
      const turn = t * 0.35;
      rows.forEach(({ cloud, stacked, late }, i) => {
        const f = ease.inOut(win(1.2 + late, 2.5 + late, at)) * (1 - ease.inOut(win(6.6, 7.8, at)));
        one.position.set(cloud.x * Math.cos(turn) + cloud.z * Math.sin(turn), cloud.y, cloud.z * Math.cos(turn) - cloud.x * Math.sin(turn)).lerp(stacked, f);
        one.updateMatrix();
        dots.setMatrixAt(i, one.matrix);
      });
      dots.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Nothing sold lies flat on the floor. Not known stays an outline. */
function gaps(): Model {
  const body = new Group();
  const [dark, rim] = [clay('#2c2c33'), clay('#6747cb')];
  box(body, [4.7, 0.46, 1.2], clay(WHITE), [0, 0.4, 0], 0.14);
  const bars = [2.6, 1.6].map((h, i) => ({ h, bar: new SoftBox(dark, 0.1), x: -1.7 + i * 1.1 }));
  bars.forEach(({ bar }) => body.add(bar));
  box(body, [0.74, 0.08, 0.74], clay('#ffc700'), [0.5, 0.66, 0], 0.03);
  words(body, '0', 0.4, [0.5, 0.94, 0.4]);
  const [x, wide, tall] = [1.66, 0.8, 2.2];
  const around = (u: number): [number, number, number] => {
    const all = 2 * (wide + tall);
    let d = ((u % 1) + 1) % 1 * all;
    if (d < wide) return [x - wide / 2 + d, 0.72, 0];
    d -= wide;
    if (d < tall) return [x + wide / 2, 0.72 + d, 1];
    d -= tall;
    if (d < wide) return [x + wide / 2 - d, 0.72 + tall, 0];
    return [x - wide / 2, 0.72 + tall - (d - wide), 1];
  };
  const dashes = Array.from({ length: 18 }, (_, i) => ({ dash: solid(body, new CapsuleGeometry(0.055, 0.17, 4, 10), rim, [0, 0, 0]), i }));
  const ask = words(body, '?', 1.2, [x, 1.85, 0.1], '#6747cb');
  words(body, 'no data', 0.28, [x - 0.02, 0.4, 0.62]);
  return {
    body,
    draw(t) {
      const at = beat(t, 7);
      bars.forEach(({ h, bar, x: where }, i) => {
        const now = Math.max(0.1, h * ease.back(win(0.1 + i * 0.15, 0.8 + i * 0.15, at)) * (1 - win(6.6, 6.95, at)));
        bar.size(0.74, now, 0.74).position.set(where, 0.64 + now / 2, 0);
      });
      dashes.forEach(({ dash, i }) => {
        const [dx, dy, up] = around(i / 18 + t * 0.03);
        dash.position.set(dx, dy, 0);
        dash.rotation.z = up ? 0 : Math.PI / 2;
      });
      ask.rotation.z = Math.sin(t * 2.4) * 0.14;
    },
  };
}

/** Where the road begins: one board for each stop, in its colour. */
function sign(): Model {
  const body = new Group();
  const wood = clay('#fff7e6');
  solid(body, new CylinderGeometry(0.13, 0.16, 3.9, 18), wood, [0, 1.95, -0.15]);
  ball(body, 0.24, clay('#ffc700'), [0, 4, -0.15]);
  const boards = ([['History', '#ffc700', INK], ['Maps', '#087a70', '#ffffff'], ['Context', '#6747cb', '#ffffff'], ['Stories', '#ffa24d', INK]] as const).map(([name, colour, ink], i) => {
    const board = put(body, new Group(), [i % 2 ? -0.35 : 0.35, 3.45 - i * 0.68, 0.08]);
    box(board, [2, 0.54, 0.24], clay(colour), [0, 0, 0], 0.1);
    words(board, name, 0.34, [0, 0, 0.14], ink);
    return { board, i };
  });
  return { body, draw: (t) => boards.forEach(({ board, i }) => { board.rotation.set(0, (i % 2 ? 0.12 : -0.12), Math.sin(t * 1.6 + i * 1.3) * 0.035); }) };
}

/** The logo, standing: a foot made of charts. */
const TOES = [[12.6, 1, 7.4, 19.4], [21.6, 5.2, 6.8, 12.4], [29.9, 8.2, 6.3, 8.7], [37.6, 10.4, 5.8, 8], [44.6, 14.4, 5.2, 8]] as const;
export function foot(): Model {
  const body = new Group();
  const k = 0.092;
  // the same line as in the logo, turned the right way up
  const shape = new Shape();
  const px = (x: number) => (x * 0.885 + 1.6 - 32) * k;
  const py = (y: number) => (64 - (y * 0.885 + 9.6)) * k;
  const outline = (to: Shape) => {
    to.moveTo(px(33), py(12.6));
    let [x, y] = [33, 12.6];
    for (const [a, b, c, d, e, f] of [[8.2, -0.6, 16, 3.8, 16, 12.4], [0, 8.8, -4.6, 13.4, -6.4, 21.2], [-1.4, 6.6, -6.6, 13.8, -14, 13.8], [-7, 0, -11.4, -5.4, -10.4, -12.2], [0.8, -5.4, 5.2, -8.8, 5, -14.8], [-0.2, -4.6, -5.6, -5.6, -5.6, -12], [0, -5.6, 6.6, -8, 15.4, -8.4]] as const) {
      to.bezierCurveTo(px(x + a), py(y + b), px(x + c), py(y + d), px(x + e), py(y + f));
      x += e;
      y += f;
    }
  };
  outline(shape);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 768;
  const pen = canvas.getContext('2d')!;
  pen.scale(12, 12);
  pen.fillStyle = '#6f52f2';
  pen.fillRect(0, 0, 64, 64);
  pen.fillStyle = '#ff5c80';
  pen.fillRect(0, 38.9, 64, 26);
  pen.fillStyle = '#12b3a0';
  pen.fill(new Path2D('M28.4 51.4 30.2 38.9H64V70L54.9 65.5Z'));
  pen.lineJoin = pen.lineCap = 'round';
  pen.strokeStyle = '#ffffff';
  pen.lineWidth = 3;
  pen.stroke(new Path2D('M22.4 33.2 28 27.6l5.2 4.4 6.8-6.4'));
  pen.lineWidth = 2;
  pen.stroke(new Path2D('M0 38.9H64M30.2 38.9 28.4 51.4 63.7 70.2'));
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.repeat.set(1 / (64 * k), 1 / (64 * k));
  map.offset.set(0.5, 0);
  const sole = new Mesh(new ExtrudeGeometry(shape, { depth: 0.5, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 5, curveSegments: 28 }), [clay('#ffffff', { map }), clay('#5a3fc0')]);
  sole.castShadow = true;
  body.add(sole);
  const gold = clay('#ffc700', { emissive: '#ffc700', emissiveIntensity: 0.12 });
  const toes = TOES.map(([x, y, w, h], i) => ({ i, w: w * k, h: h * k, low: (64 - y - h) * k, bar: put(body, new SoftBox(gold, 0.14), [(x + w / 2 - 32) * k, 0, 0.25]) }));
  return {
    body,
    draw(t) {
      body.rotation.y = Math.sin(t * 0.7) * 0.22;
      toes.forEach(({ i, w, h, low, bar }) => {
        const now = h * (1 + Math.max(0, Math.sin(t * 2.4 - i * 0.7)) * 0.3);
        bar.size(w, now, 0.55).position.y = low + now / 2;
      });
    },
  };
}

/** The model of a stop. `hot` is the colour of its card. */
export const MODELS: Readonly<Record<string, (hot: string) => Model>> = {
  start: sign, history: () => history('#ff5c80'), 'your-charts': libraries, 'charts-and-maps': maps, 'linked-charts': linked, meet,
  'context-binding': context, 'agent-on-screen': screen, accessible, 'story-building': story, 'large-data': large, 'honest-gaps': gaps, end: foot,
};
