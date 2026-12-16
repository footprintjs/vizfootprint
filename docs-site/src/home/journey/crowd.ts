/** People by the dozen, the cards they are handed, and confetti. Each kind is drawn in one go. */
import { CapsuleGeometry, Color, Group, InstancedMesh, Matrix4, Object3D, SphereGeometry, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { rng } from '../film/math.ts';
import { clamp, ease, lerp, paint } from './kit.ts';

const COATS = ['#8a70f5', '#ff4f7b', '#ffc700', '#0b8f84', '#f3eee4', '#d65a1f', '#4f7bff', '#2b2836'];
const SKINS = ['#f0c8a4', '#d99e73', '#b8734a', '#8a5233', '#5c3521'];
const HAIRS = ['#1d1620', '#3b2418', '#6b4226', '#c9a36a', '#8d8d92'];

const mark = new Object3D();
const none = new Matrix4().makeScale(0, 0, 0);

const many = (parent: Group, shape: BufferGeometry, n: number, colours?: readonly string[], seed = 1) => {
  const mesh = new InstancedMesh(shape, paint('#ffffff'), n);
  const random = rng(seed);
  for (let i = 0; i < n; i++) mesh.setColorAt(i, new Color(colours ? colours[Math.floor(random() * colours.length)]! : '#ffffff'));
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  parent.add(mesh);
  return mesh;
};

export interface Someone {
  readonly at: Vector3;
  /** Hop height, and how far the arms are up, 0 to 1. */
  readonly up: number;
  readonly arms: number;
  readonly turn: number;
  readonly size: number;
}

export class Crowd extends Group {
  private readonly parts: readonly InstancedMesh[];

  /** In their own coats, or in suits with a white collar. */
  constructor(readonly count: number, seed: number, coats: readonly string[] = COATS, collars = false) {
    super();
    this.parts = [
      many(this, new CapsuleGeometry(0.27, 0.62, 6, 14), count, coats, seed),
      many(this, new SphereGeometry(0.25, 18, 14), count, SKINS, seed + 1),
      many(this, new SphereGeometry(0.275, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), count, HAIRS, seed + 2),
      many(this, new CapsuleGeometry(0.075, 0.42, 4, 8), count, coats, seed),
      many(this, new CapsuleGeometry(0.075, 0.42, 4, 8), count, coats, seed),
      ...(collars ? [many(this, new TorusGeometry(0.16, 0.06, 8, 20).rotateX(Math.PI / 2), count)] : []),
    ];
  }

  draw(who: (i: number) => Someone | null) {
    for (let i = 0; i < this.count; i++) {
      const one = who(i);
      if (!one) {
        for (const part of this.parts) part.setMatrixAt(i, none);
        continue;
      }
      const { at, up, arms, turn, size } = one;
      const put = (part: number, x: number, y: number, z: number, rx = 0, rz = 0) => {
        mark.position.set(x * size, (y + up) * size, z * size).applyAxisAngle(UP, turn).add(at);
        mark.rotation.set(rx, turn, rz, 'YXZ');
        mark.scale.setScalar(size);
        mark.updateMatrix();
        this.parts[part]!.setMatrixAt(i, mark.matrix);
      };
      put(0, 0, 0.58, 0);
      put(1, 0, 1.36, 0);
      put(2, 0, 1.39, -0.03, -0.5);
      if (this.parts[5]) put(5, 0, 1.13, 0);
      for (const side of [-1, 1]) put(side < 0 ? 3 : 4, side * lerp(0.31, 0.36, arms), lerp(0.68, 1.22, arms), lerp(0.08, 0.1, arms), 0, side * lerp(0.2, -0.16, arms));
    }
    for (const part of this.parts) part.instanceMatrix.needsUpdate = true;
  }
}
const UP = new Vector3(0, 1, 0);

/** Small boxes that fly out from a place and fall. */
export class Confetti extends Group {
  private readonly mesh: InstancedMesh;
  private readonly seeds: readonly (readonly number[])[];

  constructor(count: number) {
    super();
    this.mesh = many(this, new RoundedBoxGeometry(0.2, 0.2, 0.05, 1, 0.02), count, ['#ff4f7b', '#8a70f5', '#ffffff', '#0b8f84', '#18181b', '#ffc700'], 5);
    const random = rng(11);
    this.seeds = Array.from({ length: count }, () => Array.from({ length: 6 }, random));
  }

  draw(bursts: readonly { readonly at: Vector3; readonly age: number; readonly wide: number; readonly high: number }[]) {
    const burst = bursts.find(({ age }) => age > 0 && age < 3.4);
    this.visible = burst !== undefined;
    if (!burst) return;
    const { at, age, wide, high } = burst;
    this.seeds.forEach(([a, b, c, d, e, f], i) => {
      const drag = (1 - Math.exp(-age * 1.9)) / 1.9;
      const round = a! * Math.PI * 2;
      const push = wide * (0.3 + b! * 0.9);
      mark.position.set(at.x + Math.cos(round) * push * drag, at.y + (high * (0.5 + c! * 0.7)) * drag - 1.5 * age * age * (0.5 + d! * 0.5), at.z + Math.sin(round) * push * drag * 0.7);
      mark.rotation.set(age * (3 + e! * 9), age * (2 + f! * 8), a! * 6);
      mark.scale.setScalar((0.6 + d! * 0.9) * Math.min(1, age * 12) * (1 - ease.in(clamp(age / 3.4))));
      mark.updateMatrix();
      this.mesh.setMatrixAt(i, mark.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** The article as small cards, flying from the page into hands. */
export class Cards extends Group {
  private readonly parts: readonly InstancedMesh[];
  constructor(readonly count: number) {
    super();
    this.parts = [many(this, new RoundedBoxGeometry(0.5, 0.72, 0.05, 2, 0.04), count), ...['#0b8f84', '#d65a1f', '#ffc700'].map((colour, i) => many(this, new RoundedBoxGeometry(i === 2 ? 0.36 : 0.11, i === 2 ? 0.07 : i ? 0.26 : 0.17, 0.03, 1, 0.01), count, [colour], 9))];
  }
  draw(where: (i: number) => { readonly at: Vector3; readonly turn: number; readonly lean: number; readonly size: number } | null) {
    for (let i = 0; i < this.count; i++) {
      const one = where(i);
      this.parts.forEach((part, p) => {
        if (!one) return part.setMatrixAt(i, none);
        const [x, y] = [[0, 0], [-0.09, 0.15], [0.07, 0.195], [0, -0.16]][p]!;
        mark.rotation.set(one.lean, one.turn, 0, 'YXZ');
        mark.position.set(x! * one.size, y! * one.size, p ? 0.03 * one.size : 0).applyEuler(mark.rotation).add(one.at);
        mark.scale.setScalar(one.size);
        mark.updateMatrix();
        part.setMatrixAt(i, mark.matrix);
      });
    }
    for (const part of this.parts) part.instanceMatrix.needsUpdate = true;
  }
}
