/** The floor in 3D. `draw` puts everything where it is for a point of the story, so it can go backwards. */
import { AdditiveBlending, AmbientLight, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Fog, Group, HemisphereLight, Mesh, MeshStandardMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Scene, Sprite, SpriteMaterial, TorusGeometry, TubeGeometry, Vector3, WebGLRenderer, type MeshStandardMaterial as Paint } from 'three';
import { Figure, type Reach } from '../journey/figure.ts';
import { INK, SoftBox, clamp, ease, lerp, show, win } from '../journey/kit.ts';
import { rng } from '../film/math.ts';
import { ball, box, clay, foot, put, solid, tipShape, words } from '../road/models.ts';
import type { Picture } from '../scrolled.ts';
import { world } from './land.ts';
import { AT, DAY, DRINKS, LATER, LINES, MOCHA, MORE, PICKS, PIPES, SHOPS, SKY, TEA, TURNS, X, agentAt, dawnAt, holding, isDay, lookAt, personAt, type Line, type Pipe } from './script.ts';

const RIGHT = Math.PI / 2;
const FOV = 26;
const PAPER = '#fffdf8';
const GOLD = '#ffc700';
const VIOLET = '#8a70f5';
type Act = (p: number, clock: number) => void;
/** From when to when, within the beat before a stop. */
const just = (stop: number, from: number, to: number, p: number) => win(stop - 1 + from, stop - 1 + to, p);

const FOG = { day: new Color(DAY), night: new Color(SKY) } as const;

export class Floor implements Picture {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.5, 300);
  private readonly sun = new DirectionalLight('#fff3df', 2.5);
  private readonly person = new Figure('person');
  private readonly agent = new Figure('agent');
  private readonly land = world();
  private readonly fog = new Fog(SKY, 30, 120);
  private readonly acts: Act[] = [];
  private aspect = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    const { scene, sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 12, bottom: -12, near: 1, far: 70 });
    scene.add(sun, sun.target, new HemisphereLight('#ffffff', '#cfc2ff', 1.5), new AmbientLight('#ffffff', 0.3), this.person, this.agent);
    scene.add(this.land.all);
    scene.fog = this.fog;
    this.data();
    this.picks();
    this.screen();
    this.context();
    this.station();
    for (const pipe of PIPES) this.pipe(pipe);
    this.party();
  }

  private stand(x: number) {
    return put(this.scene, new Group(), [x, 0, -1.6]);
  }

  /** A board on two legs, with a coloured head that says what it is. */
  private board(room: Group, name: string, [w, h]: readonly [number, number], colour: string, ink = '#ffffff') {
    for (const x of [-w / 2 + 0.55, w / 2 - 0.55]) box(room, [0.26, 1.1, 0.5], clay(colour), [x, 0.5, 0], 0.1);
    box(room, [w, h, 0.5], clay(PAPER), [0, 0.75 + h / 2, 0], 0.26);
    box(room, [w, 0.85, 0.62], clay(colour), [0, 0.75 + h - 0.42, 0], 0.24);
    words(room, name, 0.42, [-w / 2 + 0.35, 0.75 + h - 0.42, 0.33], ink, true);
  }

  private bubble(text: string, colour: string, high = 0.36) {
    const one = put(this.scene, new Group(), [0, 0, 0]);
    const print = words(one, text, high, [0, 0, 0.16], '#ffffff');
    box(one, [print.wide + 0.6, high * 2, 0.28], clay(colour), [0, 0, 0], 0.16);
    box(one, [0.3, 0.3, 0.2], clay(colour), [0, -high, 0], 0.04).rotation.z = RIGHT / 2;
    return (x: number, y: number, much: number, clock: number) => {
      one.scale.setScalar(Math.max(0.001, much));
      one.position.set(x, y + Math.sin(clock * 2.4) * 0.05, 0.6);
    };
  }

  /** The rows. One of them changes. */
  private data() {
    const room = this.stand(X.data);
    this.board(room, 'Data', [5, 4.3], '#0b8f80');
    const row = (name: string, orders: string, wait: string, i: number, colour: string) => {
      const one = put(room, new Group(), [0, 3.7 - i * 0.76, 0.3]);
      box(one, [4.5, 0.64, 0.2], clay(colour), [0, 0, 0], 0.1);
      for (const [text, x] of [[name, -2], [orders, -0.45], [wait, 0.75]] as const) words(one, text, 0.31, [x, 0, 0.11], INK, true);
      return one;
    };
    DRINKS.forEach(([name, orders, wait], i) => i !== MOCHA && row(name, `${orders}`, `${wait} min`, i, '#dff5f0'));
    const [name, orders, wait] = DRINKS[MOCHA]!;
    const [before, after] = [row(name, `${orders}`, `${wait} min`, MOCHA, '#dff5f0'), row(name, '36', `${LATER} min`, MOCHA, GOLD)];
    this.acts.push((p) => this.flip(before, after, just(AT.data, 0.48, 0.58, p)));
  }

  /** What is picked, by whom and why. It shares a frame with the rows: the pipes are plugged into both. */
  private picks() {
    const room = this.stand(X.picks);
    const [left, right] = [X.data - 2.75 - X.picks, 2.25];
    box(room, [right - left, 4.75, 0.3], clay('#0a6b61'), [(left + right) / 2, 2.9, -0.2], 0.28);
    this.board(room, 'Picks', [4, 4.3], '#ff8a5c', INK);
    const draw = this.lines(room, PICKS, { wide: 3.6, tall: 0.64, top: 3.7, gap: 0.76, text: -0.62, size: 0.29, paper: '#ffece3', lands: [0.62, 0.67] });
    this.acts.push((p) => draw(p));
  }

  /** The lines of a board. One that changes turns over, with the new words on its back, and stays gold until the next stop. */
  private lines(room: Group, all: readonly Line[], { wide, tall, top, gap, text: at, size, paper: plain, lands: [from, to] }: { wide: number; tall: number; top: number; gap: number; text: number; size: number; paper: string; lands: readonly [number, number] }) {
    const [paper, gold] = [new Color(plain), new Color(GOLD)];
    const lines = all.map(({ name, says }, i) => says.map(([when, text]) => {
      const one = put(room, new Group(), [0, top - i * gap, 0.32]);
      const slab = clay(plain);
      box(one, [wide, tall, 0.2], slab, [0, 0, 0], 0.1);
      words(one, name, 0.24, [-wide / 2 + 0.17, 0, 0.11], '#5a5378', true);
      words(one, text, size, [at, 0, 0.11], INK, true);
      return { when, one, slab };
    }));
    return (p: number) => lines.forEach((versions, i) => versions.forEach(({ when, one, slab }, n) => {
      const late = n ? 0 : i * 0.006;
      const came = just(when, from + late, to + late, p);
      const next = versions[n + 1];
      const left = next ? just(next.when, from, to, p) : 0;
      if (n) one.rotation.x = (ease.inOut(came) - 1) * Math.PI;
      else one.scale.setScalar(Math.max(0.001, ease.back(came)));
      if (next && left > 0) one.rotation.x = ease.inOut(left) * Math.PI;
      else if (!n) one.rotation.x = 0;
      one.visible = (n ? came > 0.5 : came > 0.01) && left <= 0.5;
      (slab as Paint).color.copy(paper).lerp(gold, n ? 1 - win(when + 0.55, when + 0.75, p) : 0);
    }));
  }

  /** The old one turns over, and the new one is on its back. */
  private flip(before: Group, after: Group, much: number) {
    const turn = ease.inOut(much) * Math.PI;
    before.visible = turn < RIGHT;
    after.visible = !before.visible;
    before.rotation.x = turn;
    after.rotation.x = turn - Math.PI;
  }

  /** A dashboard of two linked charts. What is picked in the first lights up in the second. A person presses Tea; later the agent's arrow comes to Mocha. */
  private screen() {
    const room = this.stand(X.screen);
    this.board(room, 'Dashboard', [7.6, 4.9], GOLD, INK);
    const [violet, gold] = [new Color(VIOLET), new Color(GOLD)];
    for (const [title, x, wide] of [['Wait, in minutes', -1.95, 3.4], ['Orders by shop', 2.02, 3.1]] as const) {
      box(room, [wide, 3.66, 0.08], clay('#f3eee4'), [x, 2.87, 0.27], 0.04);
      box(room, [wide - 0.3, 0.05, 0.14], clay('#d8d2c6'), [x, 1.55, 0.36], 0.02);
      words(room, title, 0.25, [x - wide / 2 + 0.18, 4.44, 0.33], '#5a5378', true);
    }
    // what links them
    const link = clay('#d8d2c6');
    solid(room, new CylinderGeometry(0.07, 0.07, 0.72, 12), link, [0.11, 2.9, 0.36]).rotation.z = RIGHT;
    const spark = ball(room, 0.15, clay(GOLD, { emissive: GOLD, emissiveIntensity: 0.75 }), [0, 2.9, 0.4]);

    const tall = (wait: number) => wait * 0.2;
    const bars = DRINKS.map(([drink, , wait], i) => {
      const x = -3.2 + i * 0.84;
      const paint = clay(VIOLET);
      words(room, drink, 0.23, [x, 1.28, 0.33]);
      return { x, wait, paint, i, bar: put(room, new SoftBox(paint, 0.09), [x, 2, 0.42]), value: words(room, wait.toFixed(1), 0.26, [x, 2, 0.5]) };
    });
    const newer = words(room, LATER.toFixed(1), 0.26, [bars[MOCHA]!.x, 2, 0.5]);

    const high = (orders: number) => Math.max(0.02, orders / 36);
    const shops = SHOPS.map(([shop, all, of], i) => {
      const x = 1.04 + i * 0.98;
      words(room, shop, 0.23, [x, 1.28, 0.33]);
      const after = i ? 0 : MORE;
      const says = [`${all}`, `${of.Tea}`, `${of.Mocha + after}`].map((text) => words(room, text, 0.26, [x, 2, 0.6]));
      const lit = clay(GOLD);
      return { x, all, after, of, says, whole: put(room, new SoftBox(clay('#b9a8fb'), 0.09), [x, 2, 0.4]), lit, part: put(room, new SoftBox(lit, 0.09), [x, 2, 0.46]) };
    });

    const arrow = put(room, new Group(), [0, 0, 0]);
    const cut = (deep: number, bevel: number, colour: string, z: number) => solid(arrow, new ExtrudeGeometry(tipShape(), { depth: deep, bevelSize: bevel, bevelThickness: 0.03, bevelSegments: 2 }), clay(colour), [0, 0, z]);
    cut(0.12, 0.1, '#ffffff', 0);
    cut(0.2, 0.02, '#6747cb', 0.01);
    this.acts.push((p, clock) => {
      const more = ease.back(just(AT.data, 0.7, 0.79, p));
      const [tea, mocha] = [just(AT.press, 0.76, 0.8, p), just(AT.acts, 0.81, 0.84, p)];
      bars.forEach(({ wait, bar, x, value, paint, i }) => {
        const now = tall(lerp(wait, i === MOCHA ? LATER : wait, more));
        const pressed = i === TEA ? just(AT.press, 0.44, 0.54, p) : i === MOCHA ? just(AT.acts, 0.58, 0.66, p) : 0;
        bar.size(0.6, now, 0.32).position.set(x, 1.58 + now / 2, 0.44 - Math.sin(Math.PI * pressed) * 0.14);
        value.position.y = 1.83 + now;
        show(value, i === MOCHA && more > 0.5 ? 0 : 1);
        if (i === MOCHA) { newer.position.y = 1.83 + now; show(newer, more > 0.5 ? 1 : 0); }
        paint.color.copy(violet).lerp(gold, i === TEA ? tea * (1 - mocha) : i === MOCHA ? mocha : 0);
      });
      // the second chart follows the first, a moment later
      const [teaToo, mochaToo] = [ease.back(just(AT.press, 0.79, 0.83, p)), ease.back(just(AT.acts, 0.83, 0.87, p))];
      shops.forEach(({ x, all, after, of, says, whole, part }) => {
        const sum = high(all + after * more);
        whole.size(0.68, sum, 0.26).position.y = 1.58 + sum / 2;
        const now = Math.max(0.02, lerp(high(of.Tea) * teaToo, high(of.Mocha + after), mochaToo));
        part.visible = teaToo > 0.01 && now > 0.05;
        part.size(0.69, now, 0.3).position.y = 1.58 + now / 2;
        const which = mochaToo > 0.5 ? 2 : teaToo > 0.5 ? 1 : 0;
        says.forEach((one, i) => { show(one, i === which ? 1 : 0); one.position.set(x, 1.83 + (which ? now : sum), 0.62); });
      });
      const runs = [just(AT.press, 0.76, 0.81, p), just(AT.acts, 0.8, 0.85, p)].find((u) => u > 0 && u < 1);
      spark.visible = runs !== undefined;
      if (runs !== undefined) spark.position.x = lerp(-0.3, 0.52, runs);
      (link as Paint).color.set('#d8d2c6').lerp(gold, tea);
      const go = ease.inOut(just(AT.acts, 0.42, 0.58, p));
      arrow.scale.setScalar(Math.max(0.001, 0.72 * ease.back(just(AT.acts, 0.38, 0.46, p))));
      arrow.position.set(lerp(2.6, bars[MOCHA]!.x + 0.1, go), lerp(1.2, 3.1, go), 0.9 - Math.sin(Math.PI * just(AT.acts, 0.58, 0.66, p)) * 0.25);
      arrow.rotation.z = 0.1 + Math.sin(clock * 2) * 0.03;
    });
  }

  /** The context board. It drops in, and its lines turn over when they change. */
  private context() {
    const room = this.stand(X.context);
    this.board(room, 'Context ledger', [5.5, 4.9], '#6747cb');
    const draw = this.lines(room, LINES, { wide: 5.05, tall: 0.55, top: 4.36, gap: 0.625, text: -0.95, size: 0.3, paper: '#eee8ff', lands: [0.92, 0.965] });
    this.acts.push((p) => {
      const here = just(AT.context, 0.12, 0.42, p);
      room.visible = here > 0.01;
      room.position.y = lerp(11, 0, ease.bounce(here));
      draw(p);
    });
  }

  /** Where the agent works, with what it has been given. */
  private station() {
    const room = this.stand(X.agent);
    this.board(room, 'Agent', [4, 3.6], '#2b5fd6');
    const cards = TURNS.map(([from, turn, what], i) => {
      const one = put(room, new Group(), [0, 2.95 - i * 1.15, 0.34]);
      box(one, [3.6, 1, 0.22], clay(i ? GOLD : '#dfe9ff'), [0, 0, 0], 0.12);
      words(one, turn, 0.24, [-1.55, 0.24, 0.12], i ? '#57460a' : '#34508f', true);
      words(one, what, 0.31, [-1.55, -0.18, 0.12], INK, true);
      return { from, one };
    });
    this.acts.push((p) => {
      const here = just(AT.ask, 0.1, 0.42, p);
      room.visible = here > 0.01;
      room.position.y = lerp(11, 0, ease.bounce(here));
      for (const { from, one } of cards) one.scale.setScalar(Math.max(0.001, ease.back(just(from, 0.93, 0.99, p))));
    });
  }

  /** A pipe, which somebody may carry over and plug in, and what goes through it. */
  private pipe({ colour, from, to, lie, over, by, carried: [taken, plugged], runs }: Pipe) {
    const glass = new MeshStandardMaterial({ color: colour, roughness: 0.18, metalness: 0.05 });
    const rim = clay(PAPER);
    const tubes = new Mesh(undefined, glass);
    tubes.castShadow = tubes.receiveShadow = true;
    this.scene.add(tubes);
    const plug = () => {
      const one = put(this.scene, new Group(), from);
      solid(one, new TorusGeometry(0.33, 0.12, 12, 28), rim, [0, 0, 0]);
      solid(one, new CylinderGeometry(0.31, 0.31, 0.22, 24), glass, [0, 0, 0]).rotation.x = RIGHT;
      return one;
    };
    const ends = [plug(), plug()] as const;
    const parcel = ball(this.scene, 0.34, clay(GOLD, { emissive: GOLD, emissiveIntensity: 0.75 }), from);
    const [start, stop] = [new Vector3(...from), new Vector3(...to)];
    const side = Math.sign(to[0] - from[0]);
    const curveTo = (end: Vector3, held: number) => {
      if (over) {
        // up, over what is between, and down again, however far it has been brought
        const high = lerp(start.y + 0.5, over, clamp(Math.abs(end.x - start.x) / 5));
        const bend = Math.min(1.1, Math.abs(end.x - start.x) * 0.2) * side;
        return [start, new Vector3(start.x + bend, high, start.z), start.clone().lerp(end, 0.5).setY(high).setZ(start.z), new Vector3(end.x - bend, high, lerp(end.z, start.z, 0.5)), end];
      }
      if (!lie) {
        const sag = 0.75 + held * 0.25;
        return [start, start.clone().add(new Vector3(side * 0.5, -0.12, 0.1)), start.clone().lerp(end, 0.5).setY(Math.max(0.34, 1.5 - sag)), end.clone().add(new Vector3(-side * 0.5, -0.12, 0)), end];
      }
      // it lies on the floor as far as it has been brought
      const rest = lie.filter(([x], i) => i < 2 || x * side < (end.x - side * 1.2) * side).map((one) => new Vector3(...one));
      while (rest.length && (rest.at(-1)!.x - end.x) * side > -0.6) rest.pop();
      return [start, ...rest, end];
    };
    let drawn = '';
    this.acts.push((p, clock) => {
      const open = !by || p > taken;
      for (const one of [tubes, ...ends]) one.visible = open;
      parcel.visible = false;
      if (!open) return;
      const held = by ? 1 - win(plugged, plugged + 0.05, p) : 0;
      const who = by === 'agent' ? agentAt(p) : personAt(p);
      const hand = new Vector3(who + side * 0.62, 1.3, 0.62);
      const end = stop.clone().lerp(hand, held * ease.inOut(win(taken, taken + 0.04, p)) || 0);
      if (held && p < taken + 0.04) end.copy(start).lerp(hand, ease.inOut(win(taken, taken + 0.04, p)));
      if (end.distanceTo(start) < 0.9) end.copy(start).add(new Vector3(side * 0.9, -0.1, 0.3));
      const curve = new CatmullRomCurve3(curveTo(end, held), false, 'catmullrom', 0.5);
      const key = end.toArray().map((n) => n.toFixed(3)).join();
      if (key !== drawn) {
        drawn = key;
        tubes.geometry.dispose();
        tubes.geometry = new TubeGeometry(curve, lie || over ? 110 : 44, 0.23, 14);
      }
      ends.forEach((one, i) => {
        curve.getPoint(i, one.position);
        one.lookAt(one.position.clone().add(curve.getTangent(i)));
      });
      const now = runs.find(([a, b]) => p > a && p < b);
      const all = p > AT.party - 0.3;
      if (!now && !all) return;
      const gone = now ? win(now[0], now[1], p) : (((clock * 0.5 + from[0] * 0.07) % 1) + 1) % 1;
      const u = now?.[2] ? 1 - gone : gone;
      parcel.visible = true;
      curve.getPoint(u, parcel.position);
      parcel.position.y += 0.12;
    });
  }

  /** The sunrise: once all is connected, the foot comes up over the hills like a sun, with its light on the sky. */
  private readonly sunrise = (() => {
    const logo = foot();
    const soft = document.createElement('canvas');
    soft.width = soft.height = 256;
    const pen = soft.getContext('2d')!;
    const light = pen.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [at, much] of [[0, 1], [0.3, 0.62], [0.62, 0.2], [1, 0]] as const) light.addColorStop(at, `rgb(255 255 255 / ${much * 100}%)`);
    pen.fillStyle = light;
    pen.fillRect(0, 0, 256, 256);
    const map = new CanvasTexture(soft);
    const glow = (colour: string, strong: number) => {
      const one = new Sprite(new SpriteMaterial({ map, color: colour, blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
      this.scene.add(one);
      return { one, strong };
    };
    const [sky, halo] = [glow('#ff7a4d', 0.85), glow('#ffd27a', 0.75)];
    logo.body.traverse((one) => {
      if (!(one instanceof Mesh)) return;
      one.castShadow = one.receiveShadow = false;
      for (const paint of [one.material].flat()) (paint as Paint).fog = false;
    });
    this.scene.add(logo.body);
    /** Where the middle of the picture is, plus so much of it across and up, at this distance. */
    const spot = (across: number, up: number, far: number) => new Vector3(across, up, 0.5).unproject(this.camera).sub(this.camera.position).normalize().multiplyScalar(far).add(this.camera.position);
    return (p: number, clock: number, far: number) => {
      const much = dawnAt(p);
      for (const one of [logo.body, sky.one, halo.one]) one.visible = much > 0.005;
      if (much <= 0.005) return;
      const narrow = this.aspect < 1.2;
      const away = far + 36; // behind the hills
      const view = 2 * away * Math.tan((FOV * Math.PI) / 360);
      const size = view * (narrow ? 0.19 : 0.36);
      const [across, top] = narrow ? [0.56, 0.3] : [0.42, 0.42];
      const up = lerp(-0.75, top, ease.out(much)) + Math.sin(clock * 0.9) * 0.008;
      logo.body.scale.setScalar(size / 7);
      logo.body.position.copy(spot(across, up, away)).y -= size * 0.5;
      logo.draw(clock);
      const breath = 1 + Math.sin(clock * 1.3) * 0.04;
      halo.one.position.copy(spot(across, up, away + 5));
      halo.one.scale.setScalar(size * 3.1 * breath);
      sky.one.position.copy(spot(across * 0.7, narrow ? -0.2 : -0.12, away + 12));
      sky.one.scale.set(view * this.aspect * 2.1, view * 1.15, 1);
      for (const { one, strong } of [sky, halo]) one.material.opacity = strong * much;
    };
  })();

  /** At the end paper rains. */
  private party() {
    const random = rng(9);
    const bits = Array.from({ length: 90 }, (_, i) => ({ bit: box(this.scene, [0.2, 0.3, 0.05], clay([GOLD, '#ff6f94', '#16b8a3', VIOLET, '#3f82ff'][i % 5]!), [0, 0, 0], 0.02), x: (random() - 0.5) * 40 + 2, z: random() * 5 - 2.5, fast: 0.12 + random() * 0.12, from: random(), turn: random() * 6 }));
    this.acts.push((p, clock) => {
      const much = win(AT.party - 0.35, AT.party - 0.05, p);
      for (const { bit, x, z, fast, from, turn } of bits) {
        bit.visible = much > 0.3;
        const u = (clock * fast + from) % 1;
        bit.position.set(x + Math.sin(clock * 1.4 + turn) * 0.5, lerp(13, 0.1, u), z);
        bit.rotation.set(clock * 2 + turn, clock * 1.3 + turn, 0);
      }
    });
    const [asks, tea, mocha] = [this.bubble('What is on it?', '#2b5fd6'), this.bubble('Tea?', '#cf2552'), this.bubble('Mocha!', '#cf2552')];
    this.acts.push((p, clock) => {
      const during = (stop: number, from: number) => ease.back(just(stop, from, from + 0.1, p)) * (1 - win(stop + 0.15, stop + 0.3, p));
      asks(agentAt(p) + 0.2, 3.3, during(AT.comes, 0.84), clock);
      tea(personAt(p) - 0.1, 3.3, during(AT.press, 0.4), clock);
      mocha(personAt(p) - 0.1, 3.3, during(AT.acts, 0.6), clock);
    });
  }

  resize(w: number, h: number, dpr: number) {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.aspect = this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  draw(p: number, facing: number, going: number, clock: number) {
    const narrow = this.aspect < 1.2;
    const { x, wide } = lookAt(p, narrow);
    const high = Math.max(wide / this.aspect, narrow ? 0 : 10.5);
    const far = high / (2 * Math.tan((FOV * Math.PI) / 360));
    // the floor is low in the picture, so that the card has the room above it
    const to = new Vector3(x, narrow ? 2.5 + high * 0.12 : high * 0.315, 0);
    this.camera.position.set(to.x + Math.sin(clock * 0.35) * far * 0.012 - far * 0.03, to.y + far * 0.13, far);
    this.camera.lookAt(to);
    this.camera.updateMatrixWorld();
    const day = isDay();
    this.fog.color.copy(day ? FOG.day : FOG.night); // the far land fades into whichever sky the page wears
    this.land.draw(x, clock, dawnAt(p), day);
    this.sunrise(p, clock, far);
    [this.fog.near, this.fog.far] = [far + 8, far + 90];
    this.sun.position.set(x - 7, 17, 15);
    this.sun.target.position.set(x, 1, 0);
    for (const act of this.acts) act(p, clock);
    this.people(p, facing, going, clock);
    this.renderer.render(this.scene, this.camera);
  }

  private people(p: number, facing: number, going: number, clock: number) {
    const choose = (...all: Reach[]) => all.filter(({ much }) => much > 0.001).sort((a, b) => b.much - a.much)[0] ?? null;
    const party = win(AT.party - 0.22, AT.party - 0.08, p);
    const hold = holding(p);
    const jump = Math.abs(Math.sin(clock * 4.6)) * party;
    const where = (at: (p: number) => number) => {
      const x = at(p);
      const speed = (at(p + 0.004) - at(p - 0.004)) / 0.008;
      return { x, at: new Vector3(x, 0.07 + jump * 0.55, 0.75), way: clamp(Math.abs(speed) / 2.5) * Math.sign(speed) };
    };
    const [me, it] = [where(personAt), where(agentAt)];
    const joined = me.at.clone().lerp(it.at, 0.5).add(new Vector3(0, 1.1, 0.1));
    const pose = (figure: Figure, { x, at, way }: ReturnType<typeof where>, rest: number, left: Reach | null, right: Reach | null, off: number) => {
      const walks = Math.abs(way) * going * Math.abs(facing);
      figure.pose({
        at, turn: lerp(rest, Math.sign(way) * facing * RIGHT * (1 - hold * 0.4), clamp(walks * 1.5)), step: (x / 1.2) * (Math.sign(way) * facing || 1), stride: 1.2 * walks, air: jump, crouch: 0, sit: 0, lean: 0,
        tilt: Math.sin(clock * 4 + off) * 0.05 * party, look: [0.08, 0.08], hands: [left, right], clock: clock + off, size: 1.2,
      });
    };
    const carries = (by: 'person' | 'agent') => {
      const pipe = PIPES.find((one) => one.by === by && p > one.carried[0] && p < one.carried[1] + 0.05);
      if (!pipe) return null;
      const side = Math.sign(pipe.to[0] - pipe.from[0]);
      return { to: new Vector3((by === 'agent' ? it : me).x + side * 0.62, 1.3, 0.62), much: 1 };
    };
    const high = (who: typeof me, side: number) => ({ to: new Vector3(who.x + side * 0.55, who.at.y + 2.1 + Math.sin(clock * 6 + side) * 0.1, 0.9), much: party });
    const near = (stop: number, from = 0.72) => just(stop, from, from + 0.08, p) * (1 - win(stop + 0.1, stop + 0.2, p));
    const points = Math.max(near(AT.press, 0.4), near(AT.acts, 0.56), near(1, 0.2));
    const rows = near(AT.data, 0.46);
    const carried = [carries('person'), carries('agent')] as const;
    pose(this.person, me, lerp(0.15, 0.75, points) - rows * 0.9,
      choose({ to: new Vector3(me.x - 1.1, 2.1, -0.4), much: rows }, high(me, -1)),
      choose({ to: joined, much: hold * 1.1 }, ...(carried[0] ? [carried[0]] : []), { to: new Vector3(me.x + 1.2, 1.85, -0.3), much: points }), 0);
    const tools = near(AT.acts, 0.2);
    pose(this.agent, it, -0.15 - tools * 0.6,
      choose({ to: joined, much: hold * 1.1 }, ...(carried[1] ? [carried[1]] : []), { to: new Vector3(it.x - 1.1, 1.8, -0.4), much: tools }),
      choose(high(it, 1), { to: new Vector3(it.x + 0.6, 2, 1), much: near(AT.comes, 0.84) }), 0.6);
  }
}
