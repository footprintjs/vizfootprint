/**
 * The boardroom: a long table, executives in their chairs, and the city in the windows on both sides of
 * the screen. The board of the film is thrown onto the wood in the middle.
 */
import { BoxGeometry, CanvasTexture, CylinderGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import { Crowd } from './crowd.ts';
import { SoftBox, clamp, during, lerp, paint, ring } from './kit.ts';
import { T } from './script.ts';
import { rng } from '../film/math.ts';

const FLOOR = -3.9;
const DESK = -2.35; // the top of the table
const ROWS = [3.9, 6.5, 9.1, 11.7, 14.3];
const SUITS = ['#3f5078', '#5a5966', '#7a3450', '#2f6a66', '#8b8795', '#46406b'];
/** Towards the screen, with the table still at the elbow. */
const facing = (side: number) => Math.atan2(-side * 0.42, -0.9);

/** The city at dusk, a lit window here and there. */
function city() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const pen = canvas.getContext('2d')!;
  const dusk = pen.createLinearGradient(0, 0, 0, 1024);
  for (const [at, colour] of [[0, '#2a1d5c'], [0.42, '#6a3f9c'], [0.66, '#e0708a'], [0.8, '#ffb877']] as const) dusk.addColorStop(at, colour);
  pen.fillStyle = dusk;
  pen.fillRect(0, 0, 2048, 1024);
  const random = rng(33);
  for (const [colour, lamp, low, high, wide] of [['#7a4a8f', '#f6a98c', 300, 560, 90], ['#3d2b6b', '#ffd27a', 220, 470, 120], ['#1c1440', '#ffe2a0', 120, 400, 150]] as const) {
    for (let x = -40; x < 2048;) {
      const w = wide * (0.6 + random() * 0.8);
      const h = low + random() * (high - low);
      pen.fillStyle = colour;
      pen.fillRect(x, 1024 - h, w, h);
      pen.fillStyle = lamp;
      for (let y = 1024 - h + 16; y < 1010; y += 22) for (let across = x + 12; across < x + w - 14; across += 18) if (random() < 0.3) pen.fillRect(across, y, 8, 11);
      x += w + random() * 26;
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return new Mesh(new PlaneGeometry(88, 44), new MeshBasicMaterial({ map, toneMapped: false }));
}

export class Room extends Group {
  private readonly seated = new Crowd(ROWS.length * 2, 5, SUITS, true);

  constructor() {
    super();
    const put = (mesh: Mesh, x: number, y: number, z: number) => {
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      this.add(mesh);
      return mesh;
    };
    const box = (w: number, h: number, d: number, m: ReturnType<typeof paint>) => new Mesh(new BoxGeometry(w, h, d), m);

    const outside = city();
    outside.position.set(0, 9, -16);
    const walnut = paint('#6d452f', { roughness: 0.6 });
    const groove = paint('#4d2e20', { roughness: 0.8 });
    const frame = paint('#17122b', { roughness: 0.6 });
    this.add(outside, this.seated);
    put(new Mesh(new PlaneGeometry(70, 60).rotateX(-Math.PI / 2), paint('#3a2f63', { roughness: 0.95 })), 0, FLOOR, 18);
    put(new SoftBox(paint('#4c3d84', { roughness: 0.9 }), 0.12).size(25, 0.9, 8.4), 0, FLOOR + 0.45, -2.9);
    put(new Mesh(new PlaneGeometry(70, 40).rotateX(Math.PI / 2), paint('#2b2344', { roughness: 1 })), 0, 12.6, 10);
    put(box(20.5, 18, 0.6, walnut), 0, 4.2, -7.5);
    for (let x = -9.6; x <= 9.7; x += 1.2) put(box(0.08, 18, 0.04, groove), x, 4.2, -7.18);
    for (const side of [-1, 1]) {
      for (const x of [10.4, 16.6, 22.8, 29]) put(box(0.26, 18, 0.4, frame), side * x, 4.2, -7.6);
      put(box(24, 0.3, 0.5, frame), side * 22.2, FLOOR + 1.2, -7.6);
      put(box(24, 0.16, 0.3, frame), side * 22.2, 7.6, -7.6);
      const lamp = new Mesh(new BoxGeometry(0.35, 0.1, 18), new MeshBasicMaterial({ color: '#ffe9c4', toneMapped: false }));
      lamp.position.set(side * 5.4, 12.5, 4);
      this.add(lamp);
    }

    // the table and what lies on it
    const long = ROWS.at(-1)! - ROWS[0]! + 3.6;
    const middle = (ROWS[0]! + ROWS.at(-1)!) / 2;
    put(new SoftBox(paint('#8a5636', { roughness: 0.32 }), 0.16).size(6, 0.32, long), 0, DESK - 0.16, middle);
    put(new SoftBox(groove, 0.1).size(2.6, 1.3, long - 3), 0, FLOOR + 0.65, middle);
    const leather = paint('#241d38', { roughness: 0.5 });
    const steel = paint('#b9b6c9', { roughness: 0.35 });
    const paper = paint('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.15 });
    for (const [row, z] of ROWS.entries()) for (const side of [-1, 1]) {
      const chair = new Group();
      const back = new SoftBox(leather, 0.22).size(1.35, 1.75, 0.3);
      back.position.set(0, 1.45, -0.62);
      back.rotation.x = -0.1;
      const seat = new SoftBox(leather, 0.14).size(1.35, 0.3, 1.2);
      seat.position.y = 0.5;
      const leg = new Mesh(new CylinderGeometry(0.08, 0.08, 0.5, 10), steel);
      leg.position.y = 0.22;
      chair.add(back, seat, leg);
      chair.position.set(side * 4.35, FLOOR, z);
      chair.rotation.y = facing(side);
      this.add(chair);
      if ((row + (side > 0 ? 1 : 0)) % 2) {
        const sheet = put(box(0.85, 0.02, 1.1, paper), side * 2.2, DESK + 0.02, z - 0.1);
        sheet.rotation.y = side * 0.3;
      } else {
        put(new SoftBox(steel, 0.04).size(1.3, 0.07, 0.95), side * 2.15, DESK + 0.05, z).rotation.y = side * -1.15;
        const lid = put(new SoftBox(steel, 0.04).size(1.3, 0.9, 0.06), side * 1.65, DESK + 0.48, z - 0.2);
        lid.rotation.y = side * -1.15;
      }
      put(new Mesh(new CylinderGeometry(0.17, 0.13, 0.32, 16), paint(row % 2 ? '#ffc700' : '#ffffff')), side * 1.9, DESK + 0.17, z + 1).castShadow = true;
    }
  }

  /** They start when the board hits the wall, and at the third slide they are on their feet. */
  draw(t: number, clock: number) {
    const stand = during(T.slide3 + 0.9, T.hurl + 0.6, t, 0.35);
    this.seated.draw((i) => {
      const side = i % 2 ? 1 : -1;
      const row = Math.floor(i / 2);
      const jolt = Math.max(0, ring(T.wall + 0.03 + row * 0.03, t, 8, 3)) * 0.22;
      const nod = Math.sin(clock * 1.6 + i * 2.1) * 0.015;
      const hop = stand * Math.abs(Math.sin(clock * (5 + (i % 3)) + i)) * 0.14;
      const asks = i === 3 ? during(T.slide2 + 0.9, T.slide3 + 0.2, t) : 0;
      return { at: new Vector3(side * lerp(4.3, 4.15, stand), FLOOR + 0.6, ROWS[row]!), up: jolt + nod + hop + stand * 0.62, arms: clamp(stand * 1.1 + asks), turn: facing(side) + Math.sin(clock * 0.7 + i) * 0.08, size: 1.26 };
    });
  }
}
