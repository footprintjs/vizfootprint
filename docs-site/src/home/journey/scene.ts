/**
 * The film, directed. `draw(t, clock)` puts everything where it is at `t` seconds: nothing remembers the
 * moment before, so the film can be paused, scrubbed and tested at any point.
 *
 * Four places in one world, far apart: the meadow, the dashboard, the hall and the square. The board
 * travels between them, and the camera goes with it.
 */
import { AmbientLight, BufferGeometry, CylinderGeometry, DirectionalLight, DoubleSide, ExtrudeGeometry, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, NeutralToneMapping, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, Shape, SphereGeometry, Vector2, Vector3, WebGLRenderer, ConeGeometry, CanvasTexture, Color, Euler, TubeGeometry, CatmullRomCurve3 } from 'three';
import { Board, TALL, bar, coinAt, height } from './board.ts';
import { overall } from '../flights.ts';
import { FOOT, HEAD, MIDDLE } from './article.ts';
import { Cards, Confetti, Crowd } from './crowd.ts';
import { Figure, type Reach } from './figure.ts';
import { INK, SoftBox, clamp, during, ease, lerp, mixColour, paint, pop, ring, soft, win } from './kit.ts';
import { motion, type Move } from './moves.ts';
import { SKIES, T } from './script.ts';
import { rng } from '../film/math.ts';

type V = readonly [number, number, number];
const v = (at: V) => new Vector3(...at);
const RIGHT = Math.PI / 2;
const DECK = -7; // the top of the lying board
const DX = 16;
const HALL = 70;
const STAGE = -3;
const SQUARE = 200; // how far back the square is
const SMALL = 0.2;
const HUNG = 0.5;
const HIGH = 0.4 - FOOT * HUNG; // the board, on a page that reaches the ground
const GROWN = 1.42; // on the stage the two are larger, to be seen from the back row
const TOP = HIGH + HEAD * HUNG; // the top edge of the article

const person: readonly Move[] = [
  { do: 'walk', from: 0.1, to: T.meet, at: [-0.62, 0, 0] },
  { do: 'face', from: T.meet, turn: 0 },
  { do: 'walk', from: T.run, to: T.leap, at: [5.6, 0, 0], stride: 2.1 },
  { do: 'hop', from: T.leap, to: T.land, at: [15.2, DECK, 3.5], high: 3.6 },
  { do: 'face', from: T.land + 0.3, turn: Math.PI * 0.96 },
    { do: 'walk', from: 10, to: T.climb, at: [18.9, DECK, 3.4], stride: 1.4 },
  { do: 'hop', from: T.climb, to: T.top, at: [DX + bar(1, 3, 0).x, DECK + height(bar(1, 3, 0).rate), 1.25], high: 1.5, turn: 0.2 },
  { do: 'face', from: 12.2, turn: -0.4 },
];
const agent: readonly Move[] = [
  { do: 'walk', from: 0.2, to: T.meet, at: [0.62, 0, 0] },
  { do: 'face', from: T.meet, turn: 0 },
  { do: 'walk', from: T.run, to: T.leap, at: [6.5, 0, 0], stride: 2.1 },
  { do: 'hop', from: T.leap, to: T.land, at: [16.4, DECK, 3.5], high: 3.6 },
  { do: 'face', from: T.land + 0.3, turn: Math.PI * 1.04 },
  { do: 'face', from: 12.1, turn: 0.9 },
  { do: 'face', from: 15.2, turn: 0.1 },
  { do: 'hop', from: 19.25, to: 19.9, at: [16.4, DECK, 3.5], high: 0.9 },
];
/** From the aha to the end both do the same, side by side. */
const together = (near: 1 | -1): readonly Move[] => [
  { do: 'hop', from: T.fold, to: T.grab, at: [14.68 + near * 0.42, DECK, near * 0.5], high: 3.1, turn: RIGHT },
  { do: 'hop', from: T.throw + 0.45, to: T.stage, at: [HALL - near * 6.2, STAGE, 0], high: 8.5, turn: RIGHT },
  { do: 'face', from: T.stage + 0.1, turn: near * 0.5 },
  { do: 'hop', from: T.pull, to: T.pull + 0.75, at: [HALL - near * 2, STAGE, 0.2], high: 2.4, turn: 0 },
];

const at3 = (points: readonly (readonly [number, V])[], t: number): Vector3 => {
  if (t <= points[0]![0]) return v(points[0]![1]);
  const n = points.length - 1;
  if (t >= points[n]![0]) return v(points[n]![1]);
  const i = points.findIndex(([when]) => when > t) - 1;
  const [t0, p0] = points[i]!;
  const [t1, p1] = points[i + 1]!;
  const slope = (j: number): Vector3 => {
    if (j <= 0 || j >= n) return new Vector3();
    const [ta, pa] = points[j - 1]!;
    const [tb, pb] = points[j + 1]!;
    return v(pb).sub(v(pa)).divideScalar(tb - ta);
  };
  const long = t1 - t0;
  const u = (t - t0) / long;
  const u2 = u * u;
  const u3 = u2 * u;
  return v(p0).multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(slope(i), (u3 - 2 * u2 + u) * long).addScaledVector(v(p1), 3 * u2 - 2 * u3).addScaledVector(slope(i + 1), (u3 - u2) * long);
};

/** The camera: where it stands and what it looks at, one unbroken move on each side of the cut. */
const EYE: readonly (readonly [number, V, V])[] = [
  [0, [0, 2.5, 13.5], [0, 2.6, 0]],
  [3.2, [0, 2.3, 11.6], [0, 2.35, 0]],
  [4.9, [0.6, 1.7, 8], [0.3, 1.4, 0]],
  [6.6, [6.4, 2.1, 10.5], [5.2, 0.8, 0]],
  [7.9, [12.5, 3, 20], [12, -1.4, 0.6]],
  [9.1, [16, 1.4, 21.5], [16, -4, 0]],
  [11, [17.6, -0.6, 19.5], [16.4, -4, 0.4]],
  [13.2, [17.4, -2, 17], [16.2, -4.1, 1]],
  [14.2, [17, -1.4, 18.6], [16, -3.9, 0.8]],
  [16.4, [15, 1.6, 21], [15.8, -3.3, 0.4]],
  [18.8, [12.6, 2.4, 20], [15.6, -3.5, 0.4]],
  [20.2, [15.6, -0.4, 20], [15.6, -3.5, 0.8]],
  [22.4, [15.9, -4.2, 14.5], [15.5, -4, 0]],
  [24.3, [15.2, -4.6, 13.2], [15.5, -4, 0]],
  [25.4, [36, 0, 17], [38, -0.4, 0]],
  [26.8, [69.5, 2.4, 26], [70, 1.4, -5]],
  [27.4, [HALL, 1.9, 25.6], [HALL, 1.2, -5]],
  [32, [HALL + 2.2, 1.7, 23.4], [HALL, 1.4, -5]],
  [34.6, [HALL - 0.6, 1.3, 23], [HALL, 1.2, -4]],
  [36.3, [HALL, 0.8, 19], [HALL, 1.6, -3]],
  [36.9, [HALL, 1, 19.5], [HALL, 1.8, -3]],
];
const EYE2: readonly (readonly [number, V, V])[] = [
  [T.cut, [0, HIGH, SQUARE + 22], [0, HIGH, SQUARE]],
  [38.3, [-2, HIGH - 0.6, SQUARE + 22], [0, HIGH - 0.4, SQUARE]],
  [40.2, [1.6, HIGH - 1.6, SQUARE + 28], [0, HIGH - 0.2, SQUARE]],
  // down the page, a figure at a time
  [42, [-0.8, HIGH + 0.4, SQUARE + 17], [0, HIGH + 0.7, SQUARE]],
  [43.2, [-0.4, HIGH + 0.2, SQUARE + 17], [0, HIGH + 0.3, SQUARE]],
  [44.6, [1, HIGH - 5.1, SQUARE + 15.6], [0, HIGH - 5.1, SQUARE]],
  [45.8, [0.8, HIGH - 5.5, SQUARE + 15.6], [0, HIGH - 5.5, SQUARE]],
  [47.2, [-1, HIGH - 9.6, SQUARE + 15.6], [0, HIGH - 9.7, SQUARE]],
  [48.2, [-0.8, HIGH - 10, SQUARE + 15.8], [0, HIGH - 10.1, SQUARE]],
  [49.8, [0.6, 4.4, SQUARE + 17.5], [0, 3.7, SQUARE]],
  [51.6, [0, 9.4, SQUARE + 46], [0, 12.9, SQUARE]],
  [53, [0, 13, SQUARE + 45], [0, 14.4, SQUARE]],
  [55.2, [0, TOP + 0.3, SQUARE + 15], [0, TOP + 1.6, SQUARE]],
  [T.end, [0, TOP + 0.7, SQUARE + 13.5], [0, TOP + 1.7, SQUARE]],
];

const SOLE = 'M22 15.5C30 15 36 18 35.5 25 35 30 29 31 28 36 27.5 40 33 43 32.5 50 32 56 27 59 22 58.5 17 58 14 54 13 48 12 41 9 33 9 27 9 20 15 16 22 15.5Z';
const TOES = [[8.5, 17, 2.6], [13.5, 13, 3], [19.5, 10.5, 3.2], [26.5, 9, 3.5], [35, 9, 4.6]] as const;

function footprints() {
  const canvas = document.createElement('canvas');
  canvas.width = 88;
  canvas.height = 128;
  const pen = canvas.getContext('2d')!;
  pen.scale(2, 2);
  pen.fillStyle = '#fff';
  pen.fill(new Path2D(SOLE));
  for (const [x, y, r] of TOES) {
    pen.beginPath();
    pen.arc(x, y, r, 0, 7);
    pen.fill();
  }
  const prints = new InstancedMesh(new PlaneGeometry(0.2, 0.3).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: new CanvasTexture(canvas), transparent: true, depthWrite: false, toneMapped: false }), 48);
  prints.frustumCulled = false;
  const gold = new Color('#e6b400');
  const violet = new Color('#8a70f5');
  for (let i = 0; i < prints.count; i++) prints.setColorAt(i, i % 2 ? violet : gold);
  return prints;
}

export class Film {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(32, 1, 0.1, 260);
  private readonly sun = new DirectionalLight('#fff6e8', 3);
  private readonly rim = new DirectionalLight('#cfc4ff', 1.2);
  private readonly sky = new HemisphereLight('#ffffff', '#cfc4ee', 1.5);
  private readonly board = new Board();
  private readonly person = new Figure('person');
  private readonly agent = new Figure('agent');
  private readonly meadow = new Group();
  private readonly disc: Mesh;
  private readonly hall = new Group();
  private readonly square = new Group();
  private readonly beams: Mesh<ConeGeometry, MeshBasicMaterial>[];
  private readonly seats = new Crowd(70, 3);
  private readonly readers = new Crowd(74, 8);
  private readonly cards = new Cards(74);
  private readonly confetti = new Confetti(150);
  private readonly prints = footprints();
  private readonly arrow = new Group();
  private readonly clouds = new Group();
  private readonly seatsAt: readonly { x: number; y: number; z: number; r: number }[];
  private readonly readersAt: readonly { x: number; z: number; from: number; r: number; way: number }[];
  private near = 1;
  private aspect = 1;
  private readonly mouths = { person: new Vector3(), agent: new Vector3() };
  private readonly screen = new Vector2(1, 1);
  /** How far the board has come at each fortieth of its flight. */
  private readonly flown: number[];
  private readonly trail: Mesh<TubeGeometry>[];

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    const { scene, sun, meadow, hall, square } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target, this.rim, this.rim.target, this.sky, new AmbientLight('#ffffff', 0.35));
    scene.add(this.board, this.person, this.agent, meadow, hall, square, this.confetti, this.arrow, this.clouds);

    // the meadow: a long step with an edge to jump from
    const step = new SoftBox(paint('#fffdf8'), 0.35).size(46, 3, 7);
    step.position.set(-16, -1.5, 0);
    meadow.add(step, this.prints);

    this.disc = new Mesh(new CylinderGeometry(3.1, 3.1, 0.5, 64), paint('#fffdf8'));
    this.disc.receiveShadow = true;
    this.disc.position.set(15.4, DECK - 0.25, 0);
    scene.add(this.disc);

    // the hall
    const dark = paint('#241f38', { roughness: 0.9 });
    const stage = new SoftBox(paint('#3a2f63'), 0.2).size(27, 1.4, 8);
    stage.position.set(HALL, STAGE - 0.7, -3);
    const wall = new SoftBox(dark, 0.3).size(64, 52, 1);
    wall.position.set(HALL, 5, -7.4);
    const floor = new Mesh(new PlaneGeometry(58, 60).rotateX(-Math.PI / 2), paint('#17132a'));
    floor.receiveShadow = true;
    floor.position.set(HALL, STAGE - 1.3, 18);
    const curtain = paint('#6747cb', { roughness: 0.9 });
    for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
      const fold = new Mesh(new CylinderGeometry(0.62, 0.72, 22, 14), curtain);
      fold.position.set(HALL + side * (12.8 + i * 1.02), 6.5, -5.6 + (i % 2) * 0.4);
      fold.castShadow = fold.receiveShadow = true;
      hall.add(fold);
    }
    this.beams = [-1, 1].map((side) => {
      const beam = new Mesh(new ConeGeometry(3.4, 26, 40, 1, true), new MeshBasicMaterial({ color: '#fff3cf', transparent: true, opacity: 0.06, side: DoubleSide, depthWrite: false, toneMapped: false }));
      beam.position.set(HALL + side * 12, 7, 2);
      hall.add(beam);
      return beam;
    });
    hall.add(stage, wall, floor, this.seats);
    const random = rng(21);
    this.seatsAt = Array.from({ length: 70 }, (_, i) => {
      const row = Math.floor(i / 14);
      return { x: HALL + ((i % 14) - 6.5) * 1.75 + (row % 2) * 0.8, y: STAGE - 1.3 + row * 0.16, z: 6 + row * 2.15, r: random() };
    });

    // the square
    const ground = new Mesh(new CylinderGeometry(44, 44, 1, 96), paint('#f7f2ff'));
    ground.receiveShadow = true;
    ground.position.set(0, -0.5, SQUARE);
    square.add(ground, this.readers, this.cards);
    this.readersAt = Array.from({ length: 74 }, (_, i) => {
      const round = ((i * 0.618034) % 1) * 2.5 - 1.25;
      const far = 7.4 + Math.sqrt((i + 0.5) / 74) * 8.4;
      return { x: Math.sin(round) * far * 1.35, z: SQUARE + Math.cos(round) * far - 2.2, from: T.cut + 0.5 + random() * 3.2, r: random(), way: random() < 0.5 ? -1 : 1 };
    });
    const puff = paint('#ffffff', { roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.28 });
    for (let i = 0; i < 9; i++) {
      const cloud = new Group();
      for (const [x, y, r] of [[-1, 0, 0.9], [0, 0.35, 1.25], [1.2, 0, 1], [2, -0.15, 0.6]] as const) {
        const ball = new Mesh(new SphereGeometry(r, 20, 16), puff);
        ball.position.set(x, y, 0);
        cloud.add(ball);
      }
      cloud.scale.set(1.2, 0.72, 0.8);
      cloud.position.set(i < 4 ? [-19, -11.5, 12.5, 24][i]! : (i - 6) * 13, i < 4 ? 1.4 + (i % 2) * 1.9 : 9 + i * 2.1, i < 4 ? -15 : SQUARE - 17);
      this.clouds.add(cloud);
    }

    // what the throw leaves in the air
    const way = Array.from({ length: 40 }, (_, i) => this.path(T.throw + (i / 39) * (T.wall - T.throw)).at);
    this.flown = [0];
    for (let i = 1; i < way.length; i++) this.flown.push(this.flown[i - 1]! + way[i]!.distanceTo(way[i - 1]!));
    this.trail = ['#ff4f7b', '#ffffff', '#8a70f5'].map((colour, i) => {
      const curve = new CatmullRomCurve3(way.map((at, n) => at.clone().add(new Vector3(0, (i - 1) * 0.42 * (1 - n / 60) + Math.sin(n * 0.5 + i) * 0.12, -0.4 - n / 60))));
      const ribbon = new Mesh(new TubeGeometry(curve, 200, 0.085, 6), new MeshBasicMaterial({ color: colour, toneMapped: false }));
      ribbon.frustumCulled = false;
      scene.add(ribbon);
      return ribbon;
    });

    // the agent's arrow
    const tip = new Shape();
    tip.moveTo(0, 0);
    for (const [x, y] of [[0, -1.5], [0.36, -1.17], [0.6, -1.72], [0.86, -1.6], [0.62, -1.07], [1.08, -1.04]] as const) tip.lineTo(x, y);
    const cut = (deep: number, bevel: number, m: ReturnType<typeof paint>) => {
      const mesh = new Mesh<BufferGeometry>(new ExtrudeGeometry(tip, { depth: deep, bevelEnabled: true, bevelSize: bevel, bevelThickness: 0.03, bevelSegments: 2 }), m);
      mesh.castShadow = true;
      this.arrow.add(mesh);
      return mesh;
    };
    cut(0.12, 0.1, paint('#ffffff'));
    cut(0.2, 0.02, paint(INK)).position.z = 0.01;
  }

  resize(w: number, h: number, dpr: number) {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.aspect = this.camera.aspect = w / h;
    // a narrow screen stands further back
    this.near = this.aspect >= 1.5 ? 1 : Math.pow(1.5 / this.aspect, 0.8);
    this.screen.set(w, h);
  }

  /** Where on the screen, in pixels, the person or the agent speaks, and the height above which nothing is covered. */
  above(who: 'person' | 'agent', t: number) {
    const put = (at: Vector3) => {
      const { x, y } = at.clone().project(this.camera);
      return { x: ((x + 1) / 2) * this.screen.x, y: ((1 - y) / 2) * this.screen.y };
    };
    const from = put(this.mouths[who]);
    const chart = t < T.bars - 0.5 ? null
      : t < T.climb ? new Vector3(DX, DECK + height(overall('Alaska').rate) + 1.3, 0)
      : t < T.fold ? this.mouths.person
      : t < T.cut ? this.on(0, TALL / 2, 0.3) : null;
    return { ...from, clear: Math.min(from.y, chart ? put(chart).y : from.y) };
  }

  dispose() {
    this.renderer.dispose();
  }

  private look(t: number, clock: number) {
    const list = t < T.cut ? EYE : EYE2;
    const eye = at3(list.map(([when, p]) => [when, p] as const), t);
    const to = at3(list.map(([when, , p]) => [when, p] as const), t);
    const follow = during(T.throw - 0.05, T.wall, t, 0.5);
    if (follow > 0) {
      const { at } = this.path(t);
      const gap = eye.clone().sub(to);
      to.lerp(at.clone().add(new Vector3(-1.5 * this.near, -0.6, 0)), follow);
      eye.copy(to).add(gap);
    }
    const shake = ring(T.land, t, 40, 7) * 0.12 + ring(T.wall, t, 46, 6) * 0.22 + ring(T.split + 0.1, t, 40, 6) * 0.06;
    // up close, and while the page is read, a narrow screen needs its own distance
    const away = lerp(0.72, 1, soft(4.4, 6.4, t)) + during(T.press, T.share, t, 1.2) * 0.14;
    eye.sub(to).multiplyScalar(Math.pow(this.near, away)).add(to);
    eye.x += Math.sin(clock * 0.5) * 0.12;
    eye.y += Math.sin(clock * 0.37) * 0.08 + shake;
    this.camera.position.copy(eye);
    this.camera.lookAt(to);
    // Beside the slides and the article there is a column for the words; on a narrow screen they go on top.
    const { x: w, y: h } = this.screen;
    const beside = this.aspect > 1.25 ? (0.07 * soft(T.fold, T.grab, t) + 0.05 * soft(T.throw, T.wall, t)) * (1 - soft(40.8, T.press, t)) : 0;
    this.camera.setViewOffset(w, h, -w * beside, this.aspect < 1 ? -h * 0.05 : 0, w, h);
    this.camera.updateMatrixWorld();
    return to;
  }

  /** The board: lying, carried, flying, hanging, carried again, and an article at last. */
  private path(t: number) {
    const at = new Vector3(DX, DECK + ring(T.land, t, 11, 3.2) * -0.45 + (t < T.land ? Math.sin(t * 1.3) * 0.12 : 0), 0);
    const turn = new Euler(-RIGHT, 0, 0);
    let scale = 1;
    let hang = 0;
    if (t >= T.fold) {
      const f = ease.inOut(win(T.fold + 0.12, T.grab - 0.05, t));
      hang = f;
      scale = lerp(1, SMALL, f);
      const back = soft(T.grab + 0.35, T.grab + 1.05, t) * 0.5 + soft(T.grab + 1.2, T.throw - 0.3, t) * 0.6 - soft(T.throw - 0.28, T.throw, t) * 1.75;
      at.set(lerp(DX, 15.45, f) - back * 0.62, lerp(DECK, DECK + 2.78, f) - Math.abs(back) * 0.12, 0);
      turn.set(lerp(-RIGHT, 0, f), 0, back * 0.42);
    }
    if (t >= T.throw) {
      const u = win(T.throw, T.wall, t);
      const go = lerp(u, ease.inOut(u), 0.55);
      const from = at.clone();
      at.set(lerp(from.x, HALL, go), lerp(from.y, 4, go) + Math.sin(Math.PI * go) * 5.5, lerp(0, -6.1, ease.in(u)) + Math.sin(Math.PI * go) * 3.5);
      turn.set(Math.sin(Math.PI * u) * 0.3, ease.inOut(win(0.12, 0.9, u)) * Math.PI * 2, -0.27 * (1 - u) ** 2 + Math.sin(Math.PI * 2 * u) * 0.16);
      scale = lerp(SMALL, 0.96, u * u);
      if (u >= 1) turn.set(ring(T.wall, t, 18, 5) * 0.05, 0, ring(T.wall, t, 14, 4) * 0.03);
    }
    if (t >= T.pull) {
      const f = ease.inOut(win(T.pull, T.pull + 0.75, t));
      const dip = soft(T.pull + 0.85, T.hurl - 0.12, t) * 0.5 - soft(T.hurl - 0.12, T.hurl + 0.1, t) * 1.3;
      scale = lerp(0.96, 0.5, f);
      at.set(HALL, lerp(4, STAGE + 1.82 * GROWN + 2.5, f) - dip * 0.5, lerp(-6.1, 0.2, f));
      turn.set(-dip * 0.35 - f * 0.04, 0, 0);
    }
    if (t >= T.cut) {
      const down = ring(T.hang, t, 9, 3.5);
      at.set(-MIDDLE * HUNG * soft(T.unroll, T.unroll + 0.5, t), HIGH + down * 0.35, SQUARE);
      turn.set(0, down * 0.04, 0);
      scale = HUNG;
      hang = 1;
    }
    return { at, turn, scale, hang };
  }

  private carry(t: number, clock: number) {
    const { board, camera } = this;
    const { at, turn, scale, hang } = this.path(t);
    board.position.copy(at);
    board.quaternion.setFromEuler(turn);
    board.scale.setScalar(scale);
    // Thrown at the camera it fills the picture, and the place behind it changes.
    const close = ease.in(win(T.hurl + 0.05, T.cut - 0.06, t)) * (1 - ease.inOut(win(T.cut + 0.06, T.hang, t)));
    if (close > 0) {
      const wideEnough = Math.max(1, this.aspect / 1.6);
      const face = new Vector3(0, 0, -2.1 / wideEnough).applyQuaternion(camera.quaternion).add(camera.position);
      board.position.lerp(face, close);
      board.quaternion.slerp(camera.quaternion, close);
      board.scale.setScalar(lerp(scale, 0.5, close));
    }

    const again = t >= T.wall - 1.2;
    const split = again ? (i: number) => (t < T.slide2 ? 0 : ease.inOut(win(T.slide2 + i * 0.07, T.slide2 + 1 + i * 0.07, t))) : (i: number) => win(T.split + i * 0.14, T.split + 1.15 + i * 0.14, t);
    const ticks = (from: number, i: number, gap: number) => pop(from + i * gap, t, 0.5);
    board.draw({
      hang,
      grown: (i) => (t < T.cut ? pop(T.bars + i * 0.05, t, 0.7) : 1),
      split,
      tick: (i) => (t < T.throw ? ticks(T.ticks, i, 0.36) : t < T.slide3 ? 0 : t < T.cut ? ticks(T.slide3, i, 0.16) : ticks(T.press + 0.75, i, 0.1)),
      coin: (i) => coinAt([T.top, T.split + 0.5, T.aha][i]!, t),
      active: t < T.slide2 ? 0 : t < T.slide3 ? 1 : t < T.cut ? 2 : -1,
      extras: pop(T.bars + 0.4, t, 0.7) * (1 - soft(T.fold - 0.1, T.fold + 0.5, t)),
      titles: [during(T.wall, T.slide2 + 0.1, t, 0.2), during(T.slide2 + 0.1, T.slide3 + 0.05, t, 0.2), t < T.cut ? soft(T.slide3 + 0.05, T.slide3 + 0.3, t) : 0, t < T.cut ? 0 : 1],
      reading: {
        open: win(T.unroll, T.unroll + 1.5, t),
        words: Math.max(0, t - T.unroll - 0.9),
        figures: [t - T.fly, t - T.rates, t - T.flights],
        presses: [win(T.press, T.press + 1, t), win(T.press2, T.press2 + 1, t), win(T.press3, T.press3 + 1, t)],
        clock,
      },
      ripple: win(T.tap + 0.2, T.tap + 1.1, t),
      clock: t,
      ink: t < T.aha ? '#ffffff' : INK,
    });
    board.updateMatrixWorld(true);
  }

  /** A place on the board, in the world. */
  private on(x: number, y: number, z = 0) {
    return this.board.localToWorld(new Vector3(x, y, z));
  }

  private figures(t: number, clock: number) {
    const ride = (x: number, y: number) => {
      const { x: along, rate, aside } = bar(1, 3, win(T.split + 0.42, T.split + 1.57, t));
      return [DX + along + x, DECK + height(rate) + y, 0.6 - aside] as V;
    };
    const top = ride(0, 0);
    const human: Move[] = [...person];
    if (t >= T.split) human.push({ do: 'walk', from: T.split, to: T.split + 0.01, at: top }, { do: 'face', from: T.split, turn: 0 }, { do: 'face', from: 16.9, turn: -0.75 });
    human.push({ do: 'hop', from: T.down, to: T.down + 0.85, at: [17.9, DECK, 3.7], high: 1.1, turn: -0.5 }, ...together(1));
    let p = motion([-8.2, 0, 0], RIGHT, human, t);
    let a = motion([7.8, 0, 0], -RIGHT, [...agent, ...together(-1)], t);
    const last = t >= T.cut;
    const sit = soft(T.sit, T.sit + 0.25, t);
    if (last) {
      // they drop in from above, and sit on the edge of the article
      const drop = (near: number) => motion([near * -0.85, TOP + 14, SQUARE + 0.1], 0, [{ do: 'hop', from: T.sit - 1.1 + (near > 0 ? 0 : 0.14), to: T.sit + (near > 0 ? 0 : 0.14), at: [near * -0.85, TOP + 0.03, SQUARE + 0.08], high: 0.2, turn: 0 }], t);
      p = drop(1);
      a = drop(-1);
    }
    // the agent comes from the right, where the edge is
    const hold = new Vector3().lerpVectors(p.at, a.at, 0.5);
    hold.y += 0.8 + soft(T.run, T.run + 0.4, t) * 0.16 + Math.max(p.air, a.air) * 0.55 + Math.sin(clock * 3) * 0.015;
    const held = clamp(soft(T.hold, T.hold + 0.4, t) * (1 - soft(T.land - 0.1, T.land + 0.35, t)) + (last ? soft(T.sit + 0.4, T.sit + 0.9, t) : 0));
    if (last) hold.y = TOP + 0.62;
    // a high five when they meet
    const five = new Vector3(0, 1.52 + ring(T.meet + 0.32, t, 20, 6) * 0.06, 0.12);
    const clap = during(T.meet - 0.05, T.hold + 0.05, t, 0.28);
    const carried = during(T.grab - 0.3, T.throw + 0.12, t, 0.2);
    const edge = (near: number, side: number) => this.on(-3.4 + near * 2.1 + side * 1.4, -TALL / 2 + 0.1, near * 0.2);
    const lifted = during(T.pull + 0.5, T.hurl + 0.1, t, 0.18);
    const rim = (near: number, side: number) => this.on(-near * 4 + side * 0.9, -TALL / 2 + 0.1, 0);
    const size = last ? 1.25 : lerp(1, GROWN, soft(T.throw + 0.6, T.stage, t));
    const choose = (...all: (Reach | null | false)[]) => all.filter((one): one is Reach => !!one && one.much > 0.001).sort((x, y) => y.much - x.much)[0] ?? null;
    const by = (one: typeof p, x: number, y: number, z: number) => one.at.clone().add(new Vector3(x, y, z).multiplyScalar(size));
    const cheer = (one: typeof p, side: number, much: number, speed = 9): Reach => ({ to: by(one, side * 0.42, 1.95 + Math.sin(clock * speed + side) * 0.07, 0.1), much });
    const aha = Math.max(during(T.aha - 0.05, T.down + 0.15, t, 0.15), during(T.down + 0.9, T.fold - 0.1, t, 0.2));
    const proud = during(T.top, T.tap + 0.1, t, 0.25);
    const wobble = during(T.split + 0.3, T.split + 1.9, t, 0.2);
    const present = during(T.stage + 0.5, T.pull - 0.1, t, 0.4);
    const bow = Math.max(during(T.slide3 + 0.7, T.pull - 0.05, t, 0.25), during(T.hurl - 0.05, T.cut + 0.3, t, 0.15));
    const wave = last ? soft(T.rest + 0.7, T.rest + 1.1, t) * (1 - soft(T.end + 2.4, T.end + 2.9, t + Math.max(0, clock - t))) : 0;
    const tapping = during(T.tap - 0.75, T.split + 0.75, t, 0.3);
    const arrowAt = this.arrow.position;

    const mix = (u: number) => ring(T.split + 0.3, t, 9, 1.6) * u;
    this.person.pose({
      ...p, sit: last ? sit : 0, clock, size,
      lean: (p.stride > 1.3 ? 0.2 : 0) + p.air * 0.12 - clap * 0.04 + during(T.grab + 0.4, T.throw - 0.25, t, 0.4) * -0.28 + during(T.throw - 0.25, T.throw + 0.35, t, 0.12) * 0.42,
      tilt: mix(0.22) + proud * Math.sin(clock * 5) * 0.03,
      look: [during(1.2, T.run, t) * 0.35 * (t > T.meet ? 1 : 0) + (last ? sit * 0.4 * (1 - wave) : 0) - present * 0.25, during(T.split + 0.2, T.aha, t) * -0.35 + during(T.land + 0.6, 9.9, t) * 0.25],
      hands: [
        choose(aha > 0 && cheer(p, -1, aha), proud > 0 && cheer(p, -1, proud * 0.9, 5), { to: by(p, -0.72, 1.28 + mix(0.35), 0), much: wobble }, { to: edge(1, -1), much: carried }, { to: rim(1, -1), much: lifted }, bow > 0 && cheer(p, -1, bow), wave > 0 && { to: by(p, -0.5 + Math.sin(clock * 8) * 0.12, 1.12, 0.1), much: wave }, sit > 0 && last && { to: by(p, -0.36, 0.12, 0.12), much: sit * 0.9 }),
        choose({ to: five, much: clap }, { to: hold, much: held }, aha > 0 && cheer(p, 1, aha), proud > 0 && cheer(p, 1, proud * 0.9, 5), { to: by(p, 0.72, 1.28 - mix(0.35), 0), much: wobble }, { to: edge(1, 1), much: carried }, { to: rim(1, 1), much: lifted }, bow > 0 && cheer(p, 1, bow), { to: by(p, 0.62, 1.35 + Math.sin(clock * 2) * 0.04, 0), much: present }),
      ],
    });
    this.agent.pose({
      ...a, sit: last ? sit : 0, clock: clock + 0.6, size,
      lean: (a.stride > 1.3 ? 0.2 : 0) + a.air * 0.12 - clap * 0.04 + during(T.grab + 0.4, T.throw - 0.25, t, 0.4) * -0.28 + during(T.throw - 0.25, T.throw + 0.35, t, 0.12) * 0.42,
      tilt: during(12.2, 13.3, t) * Math.sin(clock * 11) * 0.05,
      look: [during(T.meet, T.run, t) * -0.35 + (last ? sit * -0.4 * (1 - wave) : 0) + present * 0.25, during(T.split + 0.6, T.aha, t) * 0.3 + during(T.land + 0.6, 9.9, t) * 0.25],
      hands: [
        choose({ to: five, much: clap }, { to: hold, much: held }, aha > 0 && cheer(a, -1, aha), { to: edge(-1, -1), much: carried }, { to: rim(-1, -1), much: lifted }, bow > 0 && cheer(a, -1, bow), { to: by(a, -0.5, 1.5, 0.15), much: present }),
        choose({ to: arrowAt.clone().add(new Vector3(0.2, -0.9, 0)), much: tapping }, aha > 0 && cheer(a, 1, aha), { to: edge(-1, 1), much: carried }, { to: rim(-1, 1), much: lifted }, bow > 0 && cheer(a, 1, bow), wave > 0 && { to: by(a, 0.5 + Math.sin(clock * 8 + 1) * 0.12, 1.12, 0.1), much: wave }, sit > 0 && last && { to: by(a, 0.36, 0.12, 0.12), much: sit * 0.9 }),
      ],
    });
    this.mouths.person.copy(by(p, 0, 2.25, 0));
    this.mouths.agent.copy(by(a, 0, 2.45, 0));
    this.person.visible = this.agent.visible = !last || t > T.sit - 1.1;
  }

  /** The arrow: the agent's on the dashboard and on the slides, a reader's on the article. */
  private point(t: number) {
    const { arrow } = this;
    const tap = (at: number) => Math.max(0, 1 - Math.abs(t - at) / 0.16);
    arrow.rotation.set(0, 0, 0.1);
    if (t < T.fold) {
      const go = ease.inOut(win(T.tap - 0.75, T.tap - 0.1, t));
      arrow.position.set(lerp(16.5, DX + 2.2, go), lerp(DECK + 1.6, DECK + 1.35, go) + Math.sin(go * Math.PI) * 1.2 - tap(T.tap + 0.12) * 0.25, lerp(4, 2.35, go));
      arrow.scale.setScalar(Math.max(0.001, 0.95 * pop(T.tap - 0.85, t, 0.4) * (1 - soft(T.split + 0.5, T.split + 0.9, t))));
    } else if (t < T.cut) {
      const stops: [number, V][] = [[T.stage + 0.6, [5.6, -3.5, 0.9]], [T.stage + 1.5, [3.2, -1, 0.9]], [T.slide2 - 0.3, [2.6, -1.2, 0.9]], [T.slide2 + 0.1, [1.15, -4.5, 0.9]], [T.slide2 + 1.4, [3.5, 1.2, 0.9]], [T.slide3 - 0.15, [1.5, -4.5, 0.9]], [T.slide3 + 0.6, [-6.1, -0.6, 0.9]], [T.slide3 + 1.9, [5.1, 0.1, 0.9]]];
      arrow.position.copy(this.on(...(at3(stops, t).toArray() as [number, number, number])));
      arrow.scale.setScalar(Math.max(0.001, 0.95 * pop(T.stage + 0.5, t, 0.4) * (1 - soft(T.pull - 0.3, T.pull, t))));
    } else {
      const [first, second, third] = [0, 1, 2].map((i) => this.board.article.link(i)) as [V, V, V];
      const stops: [number, V][] = [
        [T.press - 1.2, [3, -9, 3]], [T.press - 0.15, first], [T.press + 0.6, first],
        [T.fly + 0.3, [-9.6, -5.4, 0.9]], [T.press2 - 0.15, second], [T.press2 + 0.6, second],
        [T.rates + 0.3, [-9.4, -15, 0.9]], [T.press3 - 0.15, third], [T.press3 + 0.6, third], [T.flights + 1, [-9, -28.6, 0.9]],
      ];
      const press = Math.max(tap(T.press), tap(T.press2), tap(T.press3));
      arrow.position.copy(this.on(...(at3(stops, t).toArray() as [number, number, number])));
      arrow.position.z -= press * 0.2;
      arrow.position.y -= press * 0.06;
      arrow.scale.setScalar(Math.max(0.001, 0.5 * pop(T.press - 1.2, t, 0.4) * (1 - soft(T.share - 0.5, T.share, t))));
    }
  }

  private people(t: number, clock: number) {
    const { seats, readers, cards } = this;
    if (this.hall.visible) {
      const clap = during(T.slide3 + 0.8, T.hurl + 0.5, t, 0.35);
      seats.draw((i) => {
        const { x, y, z, r } = this.seatsAt[i]!;
        const jolt = Math.max(0, ring(T.wall + 0.03 + (z - 6) * 0.02, t, 8, 3)) * 0.35;
        const hop = clap * Math.abs(Math.sin(clock * (5 + r * 2) + r * 9)) * 0.24;
        return { at: new Vector3(x, y, z), up: jolt + hop - 0.18 + clap * 0.3, arms: clamp(clap * (0.8 + r * 0.4) + (r > 0.86 ? during(T.slide2 + 1, T.slide3, t) : 0)), turn: Math.PI + (r - 0.5) * 0.3 + Math.atan2(x - HALL, 24) * 0.5, size: 1.12 };
      });
    }
    if (this.square.visible) {
      const joy = during(T.share + 0.5, T.rest + 0.6, t, 0.5);
      const home = (i: number) => {
        const { x, z, from, r, way } = this.readersAt[i]!;
        const u = win(from, from + 1.5 + r * 0.6, t);
        const go = 1 - (1 - u) ** 2;
        return { x: x + way * (1 - go) * 24, z: z + (1 - go) * 4, going: u > 0 && u < 1, here: u > 0, r, way, face: Math.atan2(-x, SQUARE - z) };
      };
      readers.draw((i) => {
        const { x, z, going, here, r, way, face } = home(i);
        if (!here) return null;
        const hop = going ? Math.abs(Math.sin(t * 11 + r * 6)) * 0.22 : joy * Math.abs(Math.sin(clock * (4 + r * 2) + r * 9)) * 0.2 + Math.sin(clock * 1.8 + r * 8) * 0.01;
        return { at: new Vector3(x, 0, z), up: hop, arms: joy * (r > 0.45 ? 1 : 0.2), turn: going ? (-way * Math.PI) / 2 : face, size: 0.95 + r * 0.2 };
      });
      const source = this.on(MIDDLE, -17, 0.6);
      cards.draw((i) => {
        const { x, z, r, face } = home(i);
        const u = win(T.share + r * 0.9, T.share + 1.2 + r * 0.9, t);
        if (u <= 0) return null;
        const f = ease.inOut(u);
        const inHand = new Vector3(x + Math.sin(face) * 0.42, 1.55 + r * 0.3 + joy * Math.abs(Math.sin(clock * (4 + r * 2) + r * 9)) * 0.2, z + Math.cos(face) * 0.42);
        const at = source.clone().lerp(inHand, f);
        at.y += Math.sin(Math.PI * f) * (2 + r * 3);
        at.z += Math.sin(Math.PI * f) * 2;
        return { at, turn: (1 - f) * r * 14 + f * (face + Math.PI), lean: -0.35 * f, size: lerp(1.6, 1.15, f) * Math.min(1, u * 6) };
      });
    }
  }

  private walked(t: number) {
    const mark = new Object3D();
    for (let i = 0; i < this.prints.count; i++) {
      const left = i % 4 < 2;
      const who = i % 2;
      const n = Math.floor(i / 2);
      const [from, to, start, end] = who ? [7.8, 0.62, 0.2, T.meet] : [-8.2, -0.62, 0.1, T.meet];
      const f = (n + 0.5) / (this.prints.count / 2);
      const x = lerp(from, to, f);
      const seen = win(lerp(start, end, f) + 0.05, lerp(start, end, f) + 0.2, t);
      mark.position.set(x, 0.012, left ? -0.13 : 0.13);
      mark.rotation.set(0, (who ? 1 : -1) * RIGHT, 0);
      mark.scale.setScalar(Math.max(0.001, seen) * 1.15);
      mark.updateMatrix();
      this.prints.setMatrixAt(i, mark.matrix);
    }
    this.prints.instanceMatrix.needsUpdate = true;
  }

  draw(t: number, clock: number) {
    const before = t < T.cut;
    this.meadow.visible = t < 11;
    this.hall.visible = t > T.throw + 0.9 && before;
    this.square.visible = !before;
    this.clouds.visible = t < 8.4 || !before;
    this.clouds.position.y = before ? soft(T.leap - 0.1, T.leap + 0.7, t) * 14 : 0;
    this.disc.visible = t > T.fold + 0.6 && t < 26;
    this.disc.scale.setScalar(Math.max(0.001, pop(T.fold + 0.6, t, 0.5)));

    const to = this.look(t, clock);
    const part = (from: number, till: number) => {
      const x = win(from, till, t) * 39;
      const i = Math.min(38, Math.floor(x));
      return lerp(this.flown[i]!, this.flown[i + 1]!, x - i) / this.flown[39]!;
    };
    const flown = part(T.throw, T.wall);
    this.trail.forEach((ribbon, i) => {
      const tail = Math.floor(200 * part(T.throw + 0.45 + i * 0.05, T.wall - 0.08 + i * 0.03));
      ribbon.visible = flown > 0 && tail < 200;
      ribbon.geometry.setDrawRange(tail * 36, Math.max(0, Math.floor(200 * flown) - 5 - tail) * 36);
    });
    this.carry(t, clock);
    this.point(t);
    this.figures(t, clock);
    this.people(t, clock);
    if (this.meadow.visible) this.walked(t);
    this.confetti.draw([
      { at: new Vector3(DX, DECK + 1.5, 1.5), age: t - T.aha, wide: 15, high: 15 },
      { at: new Vector3(HALL, STAGE + 2, -1), age: t - T.slide3 - 0.9, wide: 26, high: 24 },
      { at: this.square.visible ? this.on(MIDDLE, -2, 1) : new Vector3(), age: t - T.share - 0.2, wide: 24, high: 14 },
    ]);

    // Light. In the hall the house lights go down and the stage is lit.
    const night = soft(25.3, 26.5, t) * (before ? 1 : 0);
    this.sun.intensity = lerp(2.7, 2.3, night);
    this.sky.intensity = lerp(1.95, 0.6, night);
    this.rim.intensity = lerp(0.9, 2.4, night);
    const focus = to.clone();
    if (night > 0.5) focus.set(HALL, 0, 1);
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).add(new Vector3(lerp(-9, -5, night), 19, lerp(11, 15, night)));
    this.rim.target.position.copy(focus);
    this.rim.position.copy(focus).add(new Vector3(10, 8, -14));
    const reach = t < 7 ? 12 : 20;
    const lens = this.sun.shadow.camera;
    if (lens.right !== reach) {
      Object.assign(lens, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 60 });
      lens.updateProjectionMatrix();
    }
    this.beams.forEach((beam, i) => {
      beam.rotation.z = (i ? -1 : 1) * (0.42 + Math.sin(clock * 0.8 + i) * 0.12);
      beam.material.opacity = 0.07 * night;
    });
    this.renderer.render(this.scene, this.camera);
  }
}

/** The sky at a time, and whether the words on it are light. */
export function skyAt(t: number) {
  let colour = `#${new Color(SKIES[0]![2]).getHexString()}`;
  let dark = false;
  for (const [from, to, next, isDark] of SKIES) {
    if (t < from) break;
    const f = to > from ? win(from, to, t) : 1;
    colour = `#${mixColour(colour, next, f).getHexString()}`;
    if (f > 0.5) dark = isDark;
  }
  return { colour, dark };
}
