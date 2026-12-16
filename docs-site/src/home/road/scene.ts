/**
 * The road in 3D. `draw` puts everything where it is for a point of the walk, so scrolling back walks it
 * back. Only `facing`, `going` and the clock come from outside, because they are about now, not about where.
 */
import { AmbientLight, BufferGeometry, CanvasTexture, Color, DirectionalLight, Float32BufferAttribute, Fog, Group, HemisphereLight, InstancedMesh, Mesh, MeshBasicMaterial, NeutralToneMapping, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, Scene, SphereGeometry, CylinderGeometry, Vector3, WebGLRenderer } from 'three';
import { Figure, type Reach } from '../journey/figure.ts';
import { clamp, ease, lerp, paint, win } from '../journey/kit.ts';
import { rng } from '../film/math.ts';
import { MODELS, type Model } from './models.ts';
import { GAP, LAST, MEET, STOPS, colourAt, coming, darkAt, grown, high, shaking, spotAt } from './script.ts';

const RIGHT = Math.PI / 2;
const START = -34;
const FINISH = LAST * GAP + 40;
const APART = 0.62; // each of the two, from the middle
const STRIDE = 1.2;
const MODEL: readonly [number, number] = [3.5, -2.1]; // beside the stop, and behind the road
const FOV = 30;

/** Ground along the whole way: a line across it, carried along the hills. */
function strip(line: readonly (readonly [z: number, y: number])[], colour: (x: number, i: number) => Color) {
  const at: number[] = [];
  const tint: number[] = [];
  const faces: number[] = [];
  const n = line.length;
  const count = Math.round((FINISH - START) / 0.5);
  for (let s = 0; s <= count; s++) {
    const x = START + s * 0.5;
    line.forEach(([z, y], i) => {
      at.push(x, high(x) + y, z);
      colour(x, i).toArray(tint, tint.length);
      if (s < count && i < n - 1) {
        const a = s * n + i;
        faces.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
      }
    });
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(at, 3));
  shape.setAttribute('color', new Float32BufferAttribute(tint, 3));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  const mesh = new Mesh(shape, paint('#ffffff', { vertexColors: true, roughness: 0.95 }));
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

const SOLE = 'M22 15.5C30 15 36 18 35.5 25 35 30 29 31 28 36 27.5 40 33 43 32.5 50 32 56 27 59 22 58.5 17 58 14 54 13 48 12 41 9 33 9 27 9 20 15 16 22 15.5Z';
const TOES = [[8.5, 17, 2.6], [13.5, 13, 3], [19.5, 10.5, 3.2], [26.5, 9, 3.5], [35, 9, 4.6]] as const;
/** The steps one of them leaves from one point to another, in order, so the first n are the ones already made. */
function steps(colour: string, from: number, to: number, z: number) {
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
  const every = STRIDE / 2;
  const count = Math.floor((to - from) / every);
  const prints = new InstancedMesh(new PlaneGeometry(0.4, 0.46).rotateX(-RIGHT).rotateY(-RIGHT), new MeshBasicMaterial({ map: new CanvasTexture(canvas), color: colour, transparent: true, depthWrite: false, toneMapped: false }), count);
  prints.frustumCulled = false;
  const mark = new Object3D();
  for (let i = 0; i < count; i++) {
    const x = from + i * every;
    const left = i % 2 ? -1 : 1;
    mark.position.set(x, high(x) + 0.075, z - left * 0.17);
    mark.rotation.z = Math.atan2(high(x + 0.1) - high(x - 0.1), 0.2);
    mark.scale.set(1, 1, left);
    mark.updateMatrix();
    prints.setMatrixAt(i, mark.matrix);
  }
  (prints.material as MeshBasicMaterial).side = 2;
  return { prints, until: (x: number) => { prints.count = clamp(Math.floor((x - from) / every), 0, count); } };
}

export class Road {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.5, 300);
  private readonly sun = new DirectionalLight('#fff6e8', 2.8);
  private readonly rim = new DirectionalLight('#cfc4ff', 1);
  private readonly sky = new HemisphereLight('#ffffff', '#e6dcff', 1.7);
  private readonly person = new Figure('person');
  private readonly agent = new Figure('agent');
  private readonly models: readonly { readonly model: Model; readonly i: number }[];
  private readonly walked = steps('#b8860b', -1, LAST * GAP - APART, 0.62);
  private readonly beside = steps('#6747cb', MEET * GAP + APART + 0.6, LAST * GAP + APART, 1.62);
  private readonly clouds = new Group();
  private readonly stars: Points<BufferGeometry, PointsMaterial>;
  private readonly fog = new Fog('#ffffff', 26, 105);
  private back = 16;
  private narrow = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    const { scene, sun } = this;
    scene.fog = this.fog;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    Object.assign(sun.shadow.camera, { left: -11, right: 13, top: 12, bottom: -11, near: 1, far: 60 });
    scene.add(sun, sun.target, this.rim, this.rim.target, this.sky, new AmbientLight('#ffffff', 0.35));

    const white = new Color('#fffaf0');
    const land = (x: number) => new Color(colourAt(x / GAP, 'land'));
    // the land is cut in front, as clay is with a knife, and its layers show
    const LAYERS = [0, 0, 0, 0, 0, 0.16, 0.16, 0.34, 0.34, 0.1, 0.1];
    scene.add(strip([[-46, -1.2], [-12, -0.1], [-4, 0], [2.7, 0], [3.05, -0.12], [3.2, -0.42], [3.2, -1.05], [3.2, -1.06], [3.2, -1.75], [3.2, -1.76], [3.2, -12]], (x, i) => land(x).lerp(i < 7 ? white : new Color('#1d1446'), LAYERS[i]!)));
    scene.add(strip([[-0.1, 0], [0, 0.05], [0.1, 0.065], [2.2, 0.065], [2.3, 0.05], [2.4, 0]], (x) => land(x).lerp(white, 0.82)));
    scene.add(this.walked.prints, this.beside.prints, this.person, this.agent, this.clouds);

    this.models = STOPS.flatMap(({ id, card }, i) => {
      const make = MODELS[id];
      if (!make) return [];
      const model = make(card);
      const [x, z] = id === 'meet' ? [0, -1.6] : id === 'start' ? [2.3, -1.2] : id === 'end' ? [3.6, -1.9] : MODEL;
      model.body.position.set(i * GAP + x, 0, z);
      scene.add(model.body);
      return [{ model, i }];
    });

    const random = rng(11);
    this.hills(random);
    this.trees(random);
    const puff = paint('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.3, roughness: 1, fog: false });
    const round = new SphereGeometry(1, 18, 14);
    for (let i = 0; i < 34; i++) {
      const cloud = new Group();
      for (const [x, y, r] of [[-1, 0, 0.9], [0, 0.35, 1.25], [1.2, 0, 1], [2, -0.15, 0.6]] as const) {
        const ball = new Mesh(round, puff);
        ball.position.set(x, y, 0);
        ball.scale.setScalar(r);
        cloud.add(ball);
      }
      cloud.position.set(START + i * 7.6 + random() * 4, 9 + random() * 6, -24 - random() * 12);
      cloud.scale.set(1.5, 0.85, 1);
      this.clouds.add(cloud);
    }
    const points = Array.from({ length: 900 }, () => [START - 20 + random() * (FINISH - START + 40), random() * 50 - 2, -70 - random() * 20]).flat();
    this.stars = new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3)), new PointsMaterial({ color: '#ffffff', size: 2.4, sizeAttenuation: false, transparent: true, toneMapped: false, fog: false }));
    this.stars.frustumCulled = false;
    scene.add(this.stars);
  }

  /** Round hills behind, three deep. The air makes the far ones pale. */
  private hills(random: () => number) {
    const ROWS = [[-17, 5, 2.4, 60], [-31, 9, 5, 44], [-50, 16, 9.5, 32]] as const;
    const all = ROWS.reduce((sum, [, , , n]) => sum + n, 0);
    const hills = new InstancedMesh(new SphereGeometry(1, 36, 18), paint('#ffffff', { roughness: 1 }), all);
    const one = new Object3D();
    let i = 0;
    for (const [z, wide, tall, n] of ROWS) for (let k = 0; k < n; k++, i++) {
      const x = START - 12 + ((k + random() * 0.7) / n) * (FINISH - START + 24);
      one.position.set(x, -1.4, z + random() * 4);
      one.scale.set(wide * (0.8 + random() * 0.6), tall * (0.7 + random() * 0.7), 4);
      one.updateMatrix();
      hills.setMatrixAt(i, one.matrix);
      hills.setColorAt(i, new Color(colourAt(x / GAP, 'hill')));
    }
    hills.frustumCulled = false;
    this.scene.add(hills);
  }

  /** Round trees on sticks, away from where the models stand. */
  private trees(random: () => number) {
    const at: [number, number, number][] = [];
    for (let i = 0; i < 150; i++) {
      const x = START + 6 + (i / 150) * (FINISH - START - 12) + random();
      const z = -5.8 - random() * 6.5;
      const off = (((x - MODEL[0]) / GAP) % 1 + 1) % 1;
      if (Math.min(off, 1 - off) * GAP > 3.6 || z < -9) at.push([x, z, 0.6 + random() * 0.8]);
    }
    const heads = new InstancedMesh(new SphereGeometry(0.62, 20, 16), paint('#ffffff', { roughness: 0.95 }), at.length);
    const sticks = new InstancedMesh(new CylinderGeometry(0.07, 0.09, 1.3, 10), paint('#fff3dc'), at.length);
    const one = new Object3D();
    at.forEach(([x, z, size], i) => {
      one.scale.setScalar(size);
      one.position.set(x, high(x) - 0.05 + 0.6 * size, z);
      one.updateMatrix();
      sticks.setMatrixAt(i, one.matrix);
      one.position.y += 0.95 * size;
      one.updateMatrix();
      heads.setMatrixAt(i, one.matrix);
      const stop = STOPS[clamp(Math.round(x / GAP), 0, LAST)]!;
      heads.setColorAt(i, new Color(i % 3 ? stop.land : stop.id === 'start' || stop.id === 'end' ? '#ff7a9c' : stop.card).lerp(new Color('#ffffff'), i % 3 ? 0.35 : 0.1));
    });
    heads.castShadow = sticks.castShadow = true;
    heads.frustumCulled = sticks.frustumCulled = false;
    this.scene.add(heads, sticks);
  }

  resize(w: number, h: number, dpr: number) {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.narrow = aspect < 1.2;
    // far enough back to see the two and the model beside them
    const wide = this.narrow ? 7.9 : 14.6;
    this.back = Math.max(this.narrow ? 17 : 14.6, wide / (2 * Math.tan((FOV * Math.PI) / 360) * aspect));
    // the words are on top on a narrow screen, so the road goes down
    this.camera.setViewOffset(w, h, 0, this.narrow ? -h * 0.2 : -h * 0.04, w, h);
  }

  dispose() {
    this.renderer.dispose();
  }

  /** `facing` is 1 down the road and -1 back up it; `going` is 1 while the page moves. */
  draw(p: number, facing: number, going: number, clock: number) {
    const { x, going: between } = spotAt(p);
    const go = between * going;
    const dark = darkAt(p);
    const near = 1 - between; // at a stop the camera comes closer
    const meeting = 1 - win(0.25, 0.6, Math.abs(p - MEET));
    const ending = win(LAST - 0.6, LAST - 0.2, p);

    const centre = this.narrow ? lerp(1.7, 0, meeting) : lerp(lerp(1.3, -1.4, meeting), -0.3, ending);
    const opening = 1 - win(0, 0.4, p);
    const far = this.back * (1 + between * 0.14 - ease.inOut(meeting) * (this.narrow ? 0.06 : 0.14) + opening * 0.1 + ending * 0.2);
    const level = high(x);
    const to = new Vector3(x + lerp(centre, 0, opening) + between * 0.8 * facing, level + lerp(2.05, 1.9, near), -0.6);
    this.camera.position.set(to.x - 0.9 + Math.sin(clock * 0.4) * 0.12, to.y + far * 0.16 + Math.sin(clock * 0.31) * 0.06, to.z + far);
    this.camera.lookAt(to);
    this.camera.updateMatrixWorld();

    this.walk(p, x, level, facing, go, clock);
    this.walked.until(x - APART + 0.05);
    this.beside.until(p > MEET ? x + APART - 0.1 : 0);

    for (const { model, i } of this.models) {
      const much = grown(i, p);
      model.body.visible = much > 0 && Math.abs(p - i) < 1.4;
      if (!model.body.visible) continue;
      model.body.scale.setScalar(Math.max(0.001, ease.back(much)) * (this.narrow ? 0.86 : 1));
      model.body.position.y = (1 - ease.out(much)) * -1.5;
      model.draw(clock);
    }

    const sky = colourAt(p, 'sky');
    this.fog.color.set(sky);
    this.clouds.visible = dark < 0.95;
    this.clouds.position.x = x * 0.35 - Math.sin(clock * 0.05) * 2;
    this.clouds.position.y = dark * 14;
    this.stars.visible = dark > 0.02;
    this.stars.material.opacity = dark;
    this.stars.position.x = x * 0.6;
    this.sun.intensity = lerp(2.8, 2.1, dark);
    this.sky.intensity = lerp(1.7, 1.15, dark);
    this.rim.intensity = lerp(0.9, 2.2, dark);
    this.sun.target.position.set(x + 1, level, 0);
    this.sun.position.set(x - 8, level + 18, 13);
    this.rim.target.position.copy(this.sun.target.position);
    this.rim.position.set(x + 11, level + 8, -14);
    this.renderer.render(this.scene, this.camera);
  }

  private walk(p: number, x: number, level: number, facing: number, go: number, clock: number) {
    const way = Math.abs(facing);
    const side = facing < 0 ? -1 : 1;
    const held = shaking(p);
    const before = p < MEET;
    const away = coming(p);
    const met = ease.inOut(win(MEET + 0.1, MEET + 0.22, p));
    const still = 1 - go * way;
    const first = 1 - win(0.1, 0.3, p);
    const last = win(LAST - 0.3, LAST - 0.18, p);
    const height = (at: number) => high(at) + 0.065;
    const slope = (at: number) => (high(at + 0.3) - high(at - 0.3)) / 0.6;

    // the person: to the right on the way, to us when it stops, to the agent when they meet
    const px = x - APART;
    const turned = facing * RIGHT;
    const rest = lerp(0.5, RIGHT, held);
    const hold = new Vector3(x, level + 0.98 + Math.sin(clock * 7) * 0.07, 1.15);
    const aim = new Vector3(x + 2.1, level + 1.75 + Math.sin(clock * 1.7) * 0.05, -0.3);
    const wave = (at: number, z: number, out: number): Vector3 => new Vector3(at + out, level + 1.9 + Math.abs(Math.sin(clock * 5)) * 0.14, z + 0.1);
    const reach = (a: Reach, b: Reach | null): Reach => (b && b.much > a.much ? b : a);
    const open = still * (1 - first) * (1 - last) * (1 - win(0.5, 0.2, Math.abs(p - MEET)));
    this.person.pose({
      at: new Vector3(px, height(px), lerp(0.62, 1.15, win(MEET - 0.5, MEET - 0.25, p) * (1 - met))),
      turn: lerp(rest, turned, 1 - still),
      step: (px / STRIDE) * side, stride: STRIDE * go * way, air: 0, crouch: 0, sit: 0,
      lean: slope(px) * 0.25 * facing * go, tilt: 0,
      look: [lerp(0.25, 0, held) * still, 0.06 * still],
      hands: [
        reach({ to: hold, much: held }, { to: wave(px, 0.62, -0.5), much: last }),
        reach({ to: aim, much: open * 0.75 }, { to: wave(px, 0.62, 0.45), much: Math.max(first * still, last) }),
      ],
      clock, size: 1,
    });

    // the agent: up from the other side, then along
    const agentAt = before ? MEET * GAP + APART + away : x + APART;
    const ahead = before ? -1 : 1;
    const agentGoing = before ? clamp(away * 1.5) * clamp((13 - away) * 1.5) * Math.max(go, 0) : go;
    const quiet = 1 - agentGoing * way;
    this.agent.visible = p > MEET - 0.95;
    if (!this.agent.visible) return;
    this.agent.pose({
      at: new Vector3(agentAt, height(agentAt), before ? 1.15 : lerp(1.15, 1.62, met)),
      turn: lerp(lerp(-RIGHT, -0.35, met), ahead * turned, 1 - quiet),
      step: (agentAt / STRIDE) * ahead * side + 0.25, stride: STRIDE * agentGoing * way, air: 0, crouch: 0, sit: 0,
      lean: slope(agentAt) * 0.25 * ahead * facing * agentGoing, tilt: Math.sin(clock * 4) * 0.03 * held,
      look: [0.2 * met * quiet, 0],
      hands: [
        reach({ to: hold, much: held }, { to: wave(agentAt, 1.62, -0.45), much: last }),
        reach({ to: new Vector3(agentAt + 1.1, level + 1.5 + Math.sin(clock * 1.9) * 0.05, 0.4), much: open * met * 0.8 }, { to: wave(agentAt, 1.62, 0.5), much: last }),
      ],
      clock: clock + 0.6, size: 1,
    });
  }
}
