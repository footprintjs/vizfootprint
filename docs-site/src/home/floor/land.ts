/** The same clay world as the road of the features page, on flat ground and at night. */
import { BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, Mesh, Object3D, Points, PointsMaterial, SphereGeometry } from 'three';
import { paint, win, ease, lerp } from '../journey/kit.ts';
import { rng } from '../film/math.ts';
import { X } from './script.ts';

const [FROM, TO] = [-46, 52];
/** The land takes the colour of what stands on it. */
const LAND = [[X.data, '#2bb3a0'], [X.screen, '#ffc933'], [X.context, '#9a7ff2'], [X.agent, '#5f92f7']] as const;
const landAt = (x: number) => {
  const n = LAND.findIndex(([at]) => at > x);
  if (n === 0) return new Color(LAND[0][1]);
  if (n < 0) return new Color(LAND.at(-1)![1]);
  const [a, b] = [LAND[n - 1]!, LAND[n]!];
  return new Color(a[1]).lerp(new Color(b[1]), ease.inOut(win(a[0] + 2, b[0] - 2, x)));
};

/** A sheet along x, through these points of z and y, with a colour for each. */
function sheet(edge: readonly (readonly [number, number])[], colour: (x: number, i: number) => Color) {
  const many = 160;
  const [at, paints, faces]: [number[], number[], number[]] = [[], [], []];
  for (let k = 0; k <= many; k++) {
    const x = lerp(FROM, TO, k / many);
    edge.forEach(([z, y], i) => { at.push(x, y, z); paints.push(...colour(x, i).toArray()); });
  }
  const n = edge.length;
  for (let k = 0; k < many; k++) for (let i = 0; i < n - 1; i++) { const a = k * n + i; faces.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const shape = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)).setAttribute('color', new Float32BufferAttribute(paints, 3));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  const mesh = new Mesh(shape, paint('#ffffff', { vertexColors: true, roughness: 0.95 }));
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

export function world() {
  const all = new Group();
  const random = rng(11);
  const [white, night] = [new Color('#fffaf0'), new Color('#1d1446')];
  const LAYERS = [0.35, 0, 0, 0, 0, 0.16, 0.16, 0.34, 0.34, 0.1, 0.1];
  all.add(sheet([[-46, -1.2], [-12, -0.1], [-4, 0], [3.6, 0], [3.95, -0.12], [4.1, -0.42], [4.1, -1.05], [4.1, -1.06], [4.1, -1.75], [4.1, -1.76], [4.1, -14]], (x, i) => landAt(x).lerp(i < 7 && i ? white : night, LAYERS[i]!)));
  // a pale path in front, where the two of them walk
  all.add(sheet([[-0.2, 0], [-0.1, 0.05], [0, 0.065], [1.7, 0.065], [1.8, 0.05], [1.9, 0]], (x) => landAt(x).lerp(white, 0.78)));

  const one = new Object3D();
  const ROWS = [[-19, 5, 2.6, 34], [-32, 9, 5.4, 24], [-50, 16, 10, 18]] as const;
  const hills = new InstancedMesh(new SphereGeometry(1, 36, 18), paint('#ffffff', { roughness: 1 }), ROWS.reduce((sum, [, , , n]) => sum + n, 0));
  let h = 0;
  for (const [z, wide, tall, n] of ROWS) for (let k = 0; k < n; k++, h++) {
    const x = lerp(FROM - 10, TO + 10, (k + random() * 0.7) / n);
    one.position.set(x, -1.4, z + random() * 4);
    one.scale.set(wide * (0.8 + random() * 0.6), tall * (0.5 + random() * 0.5), 4);
    one.updateMatrix();
    hills.setMatrixAt(h, one.matrix);
    hills.setColorAt(h, new Color('#4b36b4').lerp(landAt(x), x > X.screen - 9 && x < X.screen + 7 ? 0.04 : 0.26));
  }
  const places = Array.from({ length: 74 }, (_, i) => [lerp(FROM + 4, TO - 4, i / 74) + random(), -6.4 - random() * 6, 0.7 + random() * 0.9] as const);
  const heads = new InstancedMesh(new SphereGeometry(0.62, 20, 16), paint('#ffffff', { roughness: 0.95 }), places.length);
  const sticks = new InstancedMesh(new CylinderGeometry(0.07, 0.09, 1.3, 10), paint('#fff3dc'), places.length);
  places.forEach(([x, z, size], i) => {
    one.scale.setScalar(size);
    one.position.set(x, 0.55 * size, z);
    one.updateMatrix();
    sticks.setMatrixAt(i, one.matrix);
    one.position.y += 0.95 * size;
    one.updateMatrix();
    heads.setMatrixAt(i, one.matrix);
    heads.setColorAt(i, i % 3 ? landAt(x).lerp(white, 0.3) : new Color('#ff8fab'));
  });
  heads.castShadow = sticks.castShadow = true;
  for (const many of [hills, heads, sticks]) many.frustumCulled = false;
  all.add(hills, heads, sticks);

  const dots = Array.from({ length: 1400 }, () => [lerp(FROM - 60, TO + 60, random()), random() * 90 - 6, -80 - random() * 20]).flat();
  const stars = new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(dots, 3)), new PointsMaterial({ color: '#ffffff', size: 2.4, sizeAttenuation: false, toneMapped: false, fog: false }));
  stars.frustumCulled = false;
  all.add(stars);
  return { all, draw(x: number) { stars.position.x = x * 0.6; } };
}
