/**
 * The world the article stands on. From close by it is pale ground; from far away it is the Earth, with
 * the story on a screen wherever somebody lives.
 */
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Points, PointsMaterial, QuadraticBezierCurve3, SphereGeometry, SRGBColorSpace, TubeGeometry, Vector3 } from 'three';
import { geoEquirectangular, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import world from 'world-atlas/land-110m.json';
import { Cards } from './crowd.ts';
import { clamp, ease, paint, pop, win } from './kit.ts';
import { rng } from '../film/math.ts';

export const ROUND = 48;
/** How high the ground is, away from the middle. */
export const ground = (x: number, z: number) => Math.sqrt(Math.max(0, ROUND * ROUND - x * x - z * z)) - ROUND;

const picture = (w: number, h: number, draw: (pen: CanvasRenderingContext2D) => void) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
};

const SPOTS = 150;
const ARCS = 26;

export class World extends Group {
  private readonly globe: Mesh;
  private readonly snow: Mesh<SphereGeometry, ReturnType<typeof paint>>;
  private readonly stars: Points<BufferGeometry, PointsMaterial>;
  private readonly cards = new Cards(SPOTS);
  private readonly spots: readonly { readonly at: Vector3; readonly far: number; readonly size: number }[];
  private readonly arcs: readonly { readonly line: Mesh<TubeGeometry>; readonly far: number }[];

  constructor() {
    super();
    const land = feature(world as never, world.objects.land as never) as unknown as GeoJSON.FeatureCollection;
    const map = picture(2048, 1024, (pen) => {
      pen.fillStyle = '#6a4fe0';
      pen.fillRect(0, 0, 2048, 1024);
      pen.beginPath();
      geoPath(geoEquirectangular().translate([1024, 512]).scale(2048 / (Math.PI * 2)), pen)(land);
      pen.fillStyle = '#cdbfff';
      pen.fill();
    });
    this.globe = new Mesh(new SphereGeometry(ROUND, 96, 64), paint('#ffffff', { map, roughness: 0.85 }));
    const fade = picture(4, 256, (pen) => {
      const down = pen.createLinearGradient(0, 0, 0, 256);
      for (const [at, much] of [[0, 1], [0.62, 1], [1, 0]] as const) down.addColorStop(at, `rgba(255,255,255,${much})`);
      pen.fillStyle = down;
      pen.fillRect(0, 0, 4, 256);
    });
    this.snow = new Mesh(new SphereGeometry(ROUND + 0.04, 64, 24, 0, Math.PI * 2, 0, 0.8), paint('#f7f2ff', { map: fade, transparent: true, depthWrite: false }));
    this.snow.receiveShadow = true;
    this.globe.position.y = this.snow.position.y = -ROUND;

    const random = rng(4);
    const sky = Array.from({ length: 420 }, () => [(random() - 0.5) * 620, (random() - 0.35) * 420, -130 - random() * 60]).flat();
    this.stars = new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(sky, 3)), new PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, toneMapped: false }));
    this.stars.frustumCulled = false;

    // evenly over the side that is seen, and not where the article stands
    this.spots = Array.from({ length: SPOTS }, (_, i) => {
      const far = Math.acos(1 - (2 * (i + 0.5)) / SPOTS);
      const turn = i * Math.PI * (3 - Math.sqrt(5));
      return { at: new Vector3(Math.sin(far) * Math.sin(turn), Math.cos(far), Math.sin(far) * Math.cos(turn)).multiplyScalar(ROUND + 2.2).add(new Vector3(0, -ROUND, 0)), far, size: 4.4 + random() * 1.8 };
    });
    const shown = this.spots.filter(({ at, far }) => far > 0.5 && far < 2.1 && at.z > -6);
    const colours = ['#ffc700', '#ff4f7b', '#ffffff'];
    this.arcs = Array.from({ length: ARCS }, (_, i) => shown[Math.floor((i * shown.length) / ARCS)]!).map(({ at, far }, i) => {
      const start = new Vector3(0, 12, 0.8);
      const high = start.clone().lerp(at, 0.5).add(new Vector3(0, ROUND, 0)).normalize().multiplyScalar(ROUND * (1.2 + far * 0.16)).add(new Vector3(0, -ROUND, 0));
      const line = new Mesh(new TubeGeometry(new QuadraticBezierCurve3(start, high, at), 60, 0.2, 5), new MeshBasicMaterial({ color: colours[i % 3]!, toneMapped: false }));
      line.frustumCulled = false;
      this.add(line);
      return { line, far };
    });
    this.add(this.globe, this.snow, this.stars, this.cards);
  }

  /** `since` is the time since the camera began to leave. */
  draw(since: number, clock: number) {
    const away = clamp(since / 2.6);
    // the Atlantic in front, the north tipped towards us, turning slowly
    this.globe.rotation.set(0.4, -0.35 - clock * 0.012, 0);
    this.snow.material.opacity = 1 - ease.inOut(win(0.3, 2.2, since)) * 0.85;
    this.stars.visible = away > 0.2;
    this.stars.material.opacity = clamp((away - 0.4) * 2);
    this.cards.visible = since > 0;
    const when = (far: number) => 0.75 + far * 0.95;
    this.arcs.forEach(({ line, far }) => {
      const go = win(when(far) - 0.75, when(far), since);
      line.visible = go > 0;
      line.geometry.setDrawRange(0, Math.floor(60 * ease.inOut(go)) * 30);
    });
    if (!this.cards.visible) return;
    this.cards.draw((i) => {
      const { at, far, size } = this.spots[i]!;
      const much = pop(when(far) - 0.05, since, 0.5);
      if (far < 0.5 || much <= 0.01) return null;
      return { at: at.clone().setY(at.y + Math.sin(clock * 1.2 + i) * 0.25), turn: Math.sin(clock * 0.8 + i * 2) * 0.25, lean: 0, size: size * much };
    });
  }
}
