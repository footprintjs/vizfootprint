/**
 * Where the story turns up: a feed, an inbox, a chat and the news. They are nobody's app in particular.
 * Each keeps an empty place for the story, and the story is flown into it.
 */
import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, type Vector3 } from 'three';
import { AIRLINES, AIRPORTS, at } from '../flights.ts';
import { INK, SoftBox, ease, lerp, paint, pop, ring, win } from './kit.ts';

const FONT = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const PX = 64; // dots to one of the film's units
const GREY = '#e6e2ef';
const SOFT = '#77738a';
const US = 'You and your agent';
const TITLE = 'Which airline is late less often?';

type Pen = CanvasRenderingContext2D;
const sheet = (w: number, h: number, draw: (pen: Pen) => void) => {
  const canvas = document.createElement('canvas');
  canvas.width = w * PX;
  canvas.height = h * PX;
  const pen = canvas.getContext('2d')!;
  pen.scale(PX, PX);
  pen.textBaseline = 'middle';
  draw(pen);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map, transparent: true, alphaTest: 0.5, toneMapped: false }));
};
const box = (pen: Pen, x: number, y: number, w: number, h: number, colour: string, r = 0.2) => {
  pen.fillStyle = colour;
  pen.beginPath();
  pen.roundRect(x, y, w, h, r);
  pen.fill();
};
const dot = (pen: Pen, x: number, y: number, r: number, colour: string) => box(pen, x - r, y - r, r * 2, r * 2, colour, r);
const say = (pen: Pen, words: string, x: number, y: number, high: number, colour = INK, weight = 700, most?: number) => {
  // set at its real size: letters of half a dot are spaced badly
  pen.save();
  pen.scale(1 / PX, 1 / PX);
  pen.fillStyle = colour;
  pen.font = `${weight} ${high * PX}px ${FONT}`;
  pen.fillText(words, x * PX, y * PX, most && most * PX);
  pen.restore();
};
/** Text nobody has to read. */
const lines = (pen: Pen, x: number, y: number, wide: readonly number[], gap = 0.5, high = 0.22) => wide.forEach((w, i) => box(pen, x, y + i * gap, w, high, GREY, high / 2));
/** The two who sent it. */
const face = (pen: Pen, x: number, y: number) => {
  dot(pen, x + 0.34, y, 0.42, '#8a70f5');
  dot(pen, x, y, 0.46, '#ffffff');
  dot(pen, x, y, 0.42, '#ff4f7b');
};

const CARD = [6.4, 4.4] as const;
/** The story, small: its question, and the ten bars of the film. */
const story = () => sheet(...CARD, (pen) => {
  box(pen, 0, 0, ...CARD, '#fffdf8', 0.3);
  say(pen, TITLE, 0.35, 0.55, 0.4, INK, 800, CARD[0] - 0.7);
  AIRPORTS.forEach((airport, i) => AIRLINES.forEach((airline, a) => {
    const high = at(airline, airport).rate * 9.6;
    box(pen, 0.5 + i * 1.14 + a * 0.45, CARD[1] - 0.45 - high, 0.4, high, a ? '#d65a1f' : '#0b8f84', 0.06);
  }));
  box(pen, 0.35, CARD[1] - 0.42, CARD[0] - 0.7, 0.04, '#cfc9dc', 0);
});

interface App {
  readonly wide: number;
  readonly tall: number;
  /** The middle of the story's place, from the middle of the screen, and how wide it is. */
  readonly slot: readonly [x: number, y: number, wide: number];
  readonly draw: (pen: Pen) => void;
  /** Where it stands, on a wide picture and on a tall one. */
  readonly at: readonly (readonly [x: number, y: number, z: number])[];
}
const place = (pen: Pen, x: number, y: number, w: number) => box(pen, x, y, w, (w * CARD[1]) / CARD[0], '#f0edf7', 0.3);

const APPS: readonly App[] = [
  {
    wide: 7.6, tall: 14.6, slot: [0, 0.93, 6.8], at: [[-12.2, 10.4, 1.5], [-13.2, 12, 0]],
    draw: (pen) => {
      say(pen, 'Feed', 0.45, 1, 0.82, INK, 800);
      dot(pen, 6.8, 1, 0.34, GREY);
      face(pen, 0.9, 2.65);
      say(pen, US, 1.85, 2.45, 0.46);
      say(pen, 'Just now', 1.85, 2.95, 0.36, SOFT, 500);
      place(pen, 0.4, 4.03, 6.8);
      say(pen, '♥', 0.45, 9.4, 0.72, '#ff4f7b');
      lines(pen, 1.6, 9.3, [1.2]);
      box(pen, 0, 10.15, 7.6, 0.14, '#f0edf7', 0);
      dot(pen, 0.9, 11.2, 0.42, GREY);
      lines(pen, 1.6, 10.95, [2.8, 1.6]);
      box(pen, 0.4, 12.1, 6.8, 2.1, '#f0edf7', 0.3);
    },
  },
  {
    wide: 13.4, tall: 10.4, slot: [3.95, 1, 4.7], at: [[-21.6, 14.6, -2], [-11.2, 45, 0]],
    draw: (pen) => {
      ['#ff4f7b', '#ffc700', '#0b8f84'].forEach((colour, i) => dot(pen, 0.65 + i * 0.6, 0.6, 0.19, colour));
      say(pen, 'Inbox', 0.45, 1.75, 0.82, INK, 800);
      box(pen, 0.3, 2.4, 12.8, 3.75, '#f1edff', 0.3);
      dot(pen, 0.8, 3.15, 0.17, '#5236cf');
      face(pen, 1.65, 3.15);
      say(pen, US, 2.6, 3.15, 0.5, INK, 800);
      say(pen, 'Which airline is', 1.23, 4.35, 0.62);
      say(pen, 'late less often?', 1.23, 5.15, 0.62);
      box(pen, 8.3, 2.585, 4.7, 3.23, '#ffffff', 0.3);
      [6.9, 8.1, 9.3].forEach((y, i) => {
        dot(pen, 1.65, y, 0.38, GREY);
        lines(pen, 2.6, y - 0.32, [3, 7.5 - i * 1.3], 0.44);
      });
    },
  },
  {
    wide: 7.6, tall: 14.6, slot: [0.35, 1.55, 6.1], at: [[12.2, 10.4, 1.5], [13.2, 12, 0]],
    draw: (pen) => {
      say(pen, 'Messages', 0.45, 1, 0.82, INK, 800);
      lines(pen, 0.45, 2.1, [2.6]);
      box(pen, 0.85, 3.1, 6.6, 5.3, '#8a70f5', 0.6);
      place(pen, 1.1, 3.65, 6.1);
      box(pen, 0.4, 8.9, 5.1, 1.25, '#f0edf7', 0.6);
      say(pen, 'Wow! Every airport?', 0.8, 9.54, 0.48, INK, 700, 4.4);
      box(pen, 4.4, 10.6, 3, 1.25, '#8a70f5', 0.6);
      say(pen, 'Press it!', 4.85, 11.24, 0.48, '#ffffff');
      box(pen, 0.4, 13, 6.8, 1.05, '#f0edf7', 0.5);
    },
  },
  {
    wide: 13.4, tall: 10.4, slot: [-2.75, -0.75, 7.1], at: [[21.6, 14.6, -2], [11.2, 45, 0]],
    draw: (pen) => {
      ['#ff4f7b', '#ffc700', '#0b8f84'].forEach((colour, i) => dot(pen, 0.65 + i * 0.6, 0.6, 0.19, colour));
      say(pen, 'News', 0.45, 1.75, 0.82, INK, 800);
      lines(pen, 9.4, 1.65, [1, 0], 0.4);
      lines(pen, 10.8, 1.65, [1, 0], 0.4);
      lines(pen, 12.2, 1.65, [0.8, 0], 0.4);
      box(pen, 0.4, 2.6, 12.6, 0.07, INK, 0);
      place(pen, 0.4, 3.51, 7.1);
      lines(pen, 8, 3.6, [5, 4.2, 4.8, 3.1], 0.62);
      box(pen, 8, 6.5, 5, 1.9, '#f0edf7', 0.3);
      lines(pen, 0.4, 8.95, [7, 5.2], 0.6);
      lines(pen, 8, 8.95, [5, 3.4], 0.6);
    },
  },
];

export class Screens extends Group {
  private readonly all: readonly { readonly app: App; readonly home: Group; readonly news: Mesh; readonly badge: Group }[];

  constructor() {
    super();
    const shell = paint('#1b1826', { roughness: 0.45 });
    const red = paint('#ff2f63', { emissive: '#ff2f63', emissiveIntensity: 0.35 });
    this.all = APPS.map((app) => {
      const { wide, tall } = app;
      const home = new Group();
      const body = new SoftBox(shell, 0.55).size(wide + 0.5, tall + 0.5, 0.6);
      const glass = sheet(wide, tall, (pen) => {
        box(pen, 0, 0, wide, tall, '#ffffff', 0.45);
        app.draw(pen);
      });
      body.position.z = -0.32;
      glass.position.z = 0.02;
      const badge = new Group();
      badge.add(new Mesh(new SphereGeometry(0.72, 24, 16).scale(1, 1, 0.5), red));
      const one = sheet(1, 1, (pen) => say(pen, '1', 0.29, 0.54, 0.8, '#ffffff', 800));
      one.position.z = 0.4;
      badge.add(one);
      badge.position.set(wide / 2, tall / 2, 0.35);
      home.add(body, glass, badge);
      const news = story();
      this.add(home, news);
      return { app, home, news, badge };
    });
  }

  /**
   * `since` is the time since the first screen came; the story leaves from `from`. On a tall picture two
   * of them hang where the last words will be, so they go when the camera has left. On a wide one the
   * outer two stay inside `edge`, half the width of the picture.
   */
  draw(since: number, clock: number, from: Vector3, edge: number | null, left: number) {
    const tall = edge === null;
    this.visible = since > 0;
    if (!this.visible) return;
    this.all.forEach(({ app, home, news, badge }, i) => {
      const turn = [0, 2, 1, 3][i]!; // a side at a time
      const here = pop(turn * 0.16, since, 0.6) * (tall && i % 2 ? 1 - left : 1);
      const lands = 1.75 + turn * 0.3;
      const [far, y, z] = app.at[tall ? 1 : 0]!;
      const x = tall ? far : Math.sign(far) * Math.min(Math.abs(far), edge - app.wide / 2 - 0.8);
      home.visible = here > 0.01;
      home.scale.setScalar(Math.max(0.001, here));
      home.position.set(x, y + Math.sin(clock * 0.9 + i * 1.7) * 0.22 - ring(lands, since, 15, 5) * 0.4, z);
      home.rotation.set(0, (tall ? 0 : -Math.sign(x) * 0.16) + Math.sin(clock * 0.6 + i) * 0.02, 0);
      badge.scale.setScalar(Math.max(0.001, pop(lands, since, 0.5)));
      home.updateMatrix();
      const fly = win(lands - 0.95, lands, since);
      const go = ease.inOut(fly);
      const [sx, sy, wide] = app.slot;
      news.visible = fly > 0 && home.visible;
      const to = news.position.set(sx, sy, 0.06).applyMatrix4(home.matrix);
      const swing = Math.sin(Math.PI * go);
      to.set(lerp(from.x, to.x, go), lerp(from.y, to.y, go) + swing * 4, lerp(from.z, to.z, go) + swing * 7);
      news.rotation.set(0, home.rotation.y * go + swing * Math.sign(x) * 0.7, swing * -Math.sign(x) * 0.25);
      news.scale.setScalar(Math.max(0.001, lerp(0.35, wide / CARD[0], go) * Math.min(1, fly * 8) * (fly < 1 ? 1 : here)));
    });
  }
}
