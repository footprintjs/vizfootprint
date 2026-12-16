/**
 * What the film draws with: the canvas, the theme and a small vocabulary of shapes.
 *
 * A frame is a pure function of a cursor. Nothing here remembers the last frame, so
 * scrolling is scrubbing, forward or back.
 */
import { TAU, along, clamp, ease, lerp, rng, type Point } from './math';

export interface Theme {
  bg: string;
  ink: string;
  muted: string;
  faint: string;
  line: string;
  lineStrong: string;
  card: string;
  cardAlt: string;
  yellow: string;
  yellowDeep: string;
  yellowInk: string;
  /** The agent's colour. */
  agent: string;
  agentDeep: string;
  /** The two airlines. */
  first: string;
  second: string;
  amber: string;
  shadow: string;
}

const TOKENS: Readonly<Record<keyof Theme, string>> = {
  bg: '--f-bg',
  ink: '--f-ink',
  muted: '--f-muted',
  faint: '--f-faint',
  line: '--f-line',
  lineStrong: '--f-line-strong',
  card: '--f-card',
  cardAlt: '--f-card-alt',
  yellow: '--f-yellow',
  yellowDeep: '--f-yellow-deep',
  yellowInk: '--f-yellow-ink',
  agent: '--f-agent',
  agentDeep: '--f-agent-deep',
  first: '--f-first',
  second: '--f-second',
  amber: '--f-amber',
  shadow: '--f-shadow',
};

const LIGHT: Theme = {
  bg: '#fbfaf8',
  ink: '#18181b',
  muted: '#66666b',
  faint: '#a3a3a3',
  line: '#e7e7e4',
  lineStrong: '#d4d4d0',
  card: '#ffffff',
  cardAlt: '#f6f5f1',
  yellow: '#ffc700',
  yellowDeep: '#e6b400',
  yellowInk: '#7a5e00',
  agent: '#6747cb',
  agentDeep: '#4b2fa3',
  first: '#0b8f84',
  second: '#d65a1f',
  amber: '#b45f06',
  shadow: 'rgba(24,24,27,0.13)',
};

export interface TextStyle {
  size?: number;
  weight?: number;
  mono?: boolean;
  color?: string;
  align?: CanvasTextAlign;
  base?: CanvasTextBaseline;
  alpha?: number;
  /** A rim in this colour, so the words stay clear of whatever runs behind them. */
  halo?: string;
}

export interface BoxStyle {
  r?: number | readonly number[];
  fill?: string;
  stroke?: string;
  lw?: number;
  dash?: readonly number[];
  alpha?: number;
  shadow?: boolean;
}

export interface LineStyle {
  color?: string;
  lw?: number;
  alpha?: number;
  dash?: readonly number[];
  from?: number;
  to?: number;
}

export interface Fit {
  head?: number;
  capZone?: number;
  gutter?: number;
  capW?: number;
  rail?: number;
  still?: boolean;
  portrait?: boolean;
}

/** The family's footprint: a left foot, in a space 36 wide and 56 tall. */
const FOOT = new Path2D(
  'M22 15.5C30 15 36 18 35.5 25 35 30 29 31 28 36 27.5 40 33 43 32.5 50 32 56 27 59 22 58.5 17 58 14 54 13 48 12 41 9 33 9 27 9 20 15 16 22 15.5Z' +
    [[8.5, 17, 2.6], [13.5, 13, 3], [19.5, 10.5, 3.2], [26.5, 9, 3.5], [35, 9, 4.6]]
      .map(([x, y, r]) => `M${x! - r!} ${y}a${r} ${r} 0 1 0 ${r! * 2} 0a${r} ${r} 0 1 0 ${-r! * 2} 0`)
      .join(''),
);

export class Pen {
  readonly c: CanvasRenderingContext2D;
  /** True on a phone, where the scene sits under its caption. */
  P = false;
  /** The design space: 760 x 560, or 360 x 470 on a phone. */
  dw = 760;
  dh = 560;
  th: Theme = { ...LIGHT };
  /** Multiplies every alpha, so a scene can fade as a whole. */
  alpha = 1;
  private W = 800;
  private H = 500;
  private dpr = 1;
  private s = 1;
  private ox = 0;
  private oy = 0;
  private sans = 'system-ui, sans-serif';
  private mono = 'ui-monospace, Menlo, Consolas, monospace';
  private wraps = new Map<string, readonly string[]>();

  constructor(private readonly canvas: HTMLCanvasElement) {
    const c = canvas.getContext('2d');
    if (!c) throw new Error('The film needs a 2d canvas');
    this.c = c;
  }

  readTheme(el: Element) {
    const style = getComputedStyle(el);
    const next = { ...LIGHT };
    for (const key of Object.keys(TOKENS) as (keyof Theme)[]) {
      const value = style.getPropertyValue(TOKENS[key]).trim();
      if (value) next[key] = value;
    }
    this.th = next;
    if (style.fontFamily) this.sans = style.fontFamily;
    this.wraps.clear();
  }

  resize(W: number, H: number, dpr: number, fit: Fit = {}) {
    this.W = W;
    this.H = H;
    this.dpr = dpr;
    this.canvas.width = Math.round(W * dpr);
    this.canvas.height = Math.round(H * dpr);
    this.P = fit.portrait ?? W < 720;
    this.dw = this.P ? 360 : 760;
    this.dh = this.P ? 470 : 560;
    const gutter = fit.gutter ?? 24;
    const rail = fit.rail ?? 0;
    const head = fit.head ?? 0;
    let box: readonly [number, number, number, number];
    if (fit.still) box = [6, 6, W - 12, H - 12];
    else if (this.P) {
      const top = head + (fit.capZone ?? 0);
      box = [gutter, top, W - gutter * 2, H - top - rail - 4];
    } else {
      const left = gutter + (fit.capW ?? 300) + 12;
      box = [left, head + 6, W - left - gutter * 0.6, H - head - rail - 12];
    }
    this.s = Math.min(box[2] / this.dw, box[3] / this.dh);
    this.ox = box[0] + (box[2] - this.dw * this.s) / 2;
    this.oy = box[1] + (box[3] - this.dh * this.s) / 2;
  }

  begin() {
    const c = this.c;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.W, this.H);
    c.translate(this.ox, this.oy);
    c.scale(this.s, this.s);
    this.alpha = 1;
  }

  end() {
    this.c.globalAlpha = 1;
  }

  /** Draw with its own origin, scale and turn. */
  within(x: number, y: number, draw: () => void, scale = 1, turn = 0) {
    const c = this.c;
    c.save();
    c.translate(x, y);
    if (turn) c.rotate(turn);
    if (scale !== 1) c.scale(scale, scale);
    draw();
    c.restore();
  }

  /** Draw a whole part at a lower alpha. */
  faded(alpha: number, draw: () => void) {
    if (alpha <= 0) return;
    const before = this.alpha;
    this.alpha = before * clamp(alpha);
    draw();
    this.alpha = before;
  }

  private ga(a: number) {
    this.c.globalAlpha = clamp(this.alpha * a);
  }

  font(size: number, weight = 500, mono = false) {
    return `${weight} ${size.toFixed(1)}px ${mono ? this.mono : this.sans}`;
  }

  width(str: string, size: number, weight = 500, mono = false) {
    this.c.font = this.font(size, weight, mono);
    return this.c.measureText(str).width;
  }

  box(x: number, y: number, w: number, h: number, o: BoxStyle = {}) {
    const a = o.alpha ?? 1;
    if (a <= 0 || w <= 0 || h <= 0) return;
    const c = this.c;
    this.ga(a);
    c.beginPath();
    c.roundRect(x, y, w, h, (o.r as number | number[] | undefined) ?? 12);
    if (o.fill) {
      if (o.shadow) {
        c.shadowColor = this.th.shadow;
        c.shadowBlur = 18 * this.s * this.dpr;
        c.shadowOffsetY = 6 * this.s * this.dpr;
      }
      c.fillStyle = o.fill;
      c.fill();
      c.shadowColor = 'transparent';
      c.shadowBlur = 0;
      c.shadowOffsetY = 0;
    }
    if (o.stroke) {
      c.strokeStyle = o.stroke;
      c.lineWidth = o.lw ?? 1;
      if (o.dash) c.setLineDash(o.dash as number[]);
      c.stroke();
      if (o.dash) c.setLineDash([]);
    }
  }

  shape(points: readonly Point[], o: BoxStyle = {}) {
    const a = o.alpha ?? 1;
    if (a <= 0 || points.length < 2) return;
    const c = this.c;
    this.ga(a);
    c.beginPath();
    c.moveTo(points[0]![0], points[0]![1]);
    for (const p of points.slice(1)) c.lineTo(p[0], p[1]);
    c.closePath();
    c.lineJoin = 'round';
    if (o.fill) {
      c.fillStyle = o.fill;
      c.fill();
    }
    if (o.stroke) {
      c.strokeStyle = o.stroke;
      c.lineWidth = o.lw ?? 1;
      if (o.dash) c.setLineDash(o.dash as number[]);
      c.stroke();
      if (o.dash) c.setLineDash([]);
    }
  }

  text(str: string, x: number, y: number, o: TextStyle = {}) {
    const a = o.alpha ?? 1;
    if (a <= 0 || !str) return;
    const c = this.c;
    this.ga(a);
    c.font = this.font(o.size ?? 13, o.weight ?? 500, o.mono ?? false);
    c.fillStyle = o.color ?? this.th.ink;
    c.textAlign = o.align ?? 'left';
    c.textBaseline = o.base ?? 'alphabetic';
    if (o.halo) {
      c.strokeStyle = o.halo;
      c.lineWidth = 5;
      c.lineJoin = 'round';
      c.strokeText(str, x, y);
    }
    c.fillText(str, x, y);
  }

  lines(str: string, maxW: number, size: number, weight = 500, mono = false): readonly string[] {
    const font = this.font(size, weight, mono);
    const key = `${font}|${maxW}|${str}`;
    const hit = this.wraps.get(key);
    if (hit) return hit;
    this.c.font = font;
    const out: string[] = [];
    let line = '';
    for (const word of str.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && this.c.measureText(next).width > maxW) {
        out.push(line);
        line = word;
      } else line = next;
    }
    if (line) out.push(line);
    this.wraps.set(key, out);
    return out;
  }

  /** Wrapped text from its top edge. Returns the height it used. `shown` types it out. */
  para(str: string, x: number, y: number, maxW: number, o: TextStyle & { lh?: number; shown?: number } = {}) {
    const size = o.size ?? 13;
    const lh = o.lh ?? size * 1.32;
    const lines = this.lines(str, maxW, size, o.weight ?? 500, o.mono ?? false);
    let left = o.shown === undefined ? Infinity : Math.floor(str.length * clamp(o.shown));
    lines.forEach((line, i) => {
      if (left <= 0) return;
      this.text(line.slice(0, left), x, y + i * lh, { ...o, size, base: 'top' });
      left -= line.length + 1;
    });
    return lines.length * lh;
  }

  chip(
    cx: number,
    cy: number,
    str: string,
    o: { fg?: string; bg?: string; border?: string; size?: number; mono?: boolean; alpha?: number; scale?: number; turn?: number } = {},
  ) {
    const a = o.alpha ?? 1;
    if (a <= 0 || !str) return 0;
    const size = o.size ?? 11;
    const mono = o.mono ?? false;
    const w = this.width(str, size, 650, mono) + size * 1.5;
    const h = size * 2;
    this.within(cx, cy, () => {
      this.box(-w / 2, -h / 2, w, h, { r: h / 2, fill: o.bg ?? this.th.card, stroke: o.border ?? this.th.lineStrong, alpha: a });
      this.text(str, 0, 0.5, { size, weight: 650, mono, color: o.fg ?? this.th.muted, align: 'center', base: 'middle', alpha: a });
    }, o.scale ?? 1, o.turn ?? 0);
    return w;
  }

  glow(x: number, y: number, r: number, color: string, a: number) {
    if (a <= 0) return;
    const c = this.c;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, clear(color));
    this.ga(a);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /** A path, or the part of it between `from` and `to`. */
  path(points: readonly Point[], o: LineStyle = {}) {
    const a = o.alpha ?? 1;
    const f0 = clamp(o.from ?? 0);
    const f1 = clamp(o.to ?? 1);
    if (a <= 0 || f1 <= f0 || points.length < 2) return;
    const c = this.c;
    const n = points.length - 1;
    c.beginPath();
    const s = along(points, f0);
    c.moveTo(s[0], s[1]);
    for (let i = Math.ceil(f0 * n + 1e-6); i <= Math.floor(f1 * n); i++) c.lineTo(points[i]![0], points[i]![1]);
    const e = along(points, f1);
    c.lineTo(e[0], e[1]);
    this.ga(a);
    c.strokeStyle = o.color ?? this.th.agent;
    c.lineWidth = o.lw ?? 2;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (o.dash) c.setLineDash(o.dash as number[]);
    c.stroke();
    if (o.dash) c.setLineDash([]);
  }

  dot(x: number, y: number, r: number, color: string, a = 1) {
    if (a <= 0 || r < 0.2) return;
    const c = this.c;
    this.ga(a);
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fillStyle = color;
    c.fill();
  }

  ring(x: number, y: number, r: number, color: string, lw = 2, a = 1) {
    if (a <= 0 || r < 0.2) return;
    const c = this.c;
    this.ga(a);
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.strokeStyle = color;
    c.lineWidth = lw;
    c.stroke();
  }

  /** One ring that opens and fades, for a press. */
  ripple(x: number, y: number, f: number, r: number, color: string, a = 1) {
    if (f <= 0 || f >= 1) return;
    this.ring(x, y, r * ease.out(f), color, 2, a * (1 - f));
  }

  sparks(x: number, y: number, f: number, colors: readonly string[], seed: number, r: number, n = 12) {
    if (f <= 0 || f >= 1) return;
    const R = rng(seed);
    for (let i = 0; i < n; i++) {
      const ang = R() * TAU;
      const d = r * (0.35 + 0.75 * R()) * ease.out(f);
      this.dot(x + Math.cos(ang) * d, y + Math.sin(ang) * d + 26 * f * f, (1 + 2.2 * R()) * (1 - f * 0.5), colors[i % colors.length]!, 1 - f);
    }
  }

  /** A bright head running along a path. */
  comet(points: readonly Point[], f: number, color: string, a = 1, lw = 3) {
    if (a <= 0 || f <= 0 || f >= 1) return;
    this.path(points, { color, lw, alpha: a * 0.9, from: Math.max(0, f - 0.2), to: f });
    const p = along(points, f);
    this.glow(p[0], p[1], 15, color, a * 0.7);
    this.dot(p[0], p[1], lw * 1.15, color, a);
  }

  /** One footprint, pointing the way it walks. `side` is -1 for the left foot and 1 for the right. */
  foot(x: number, y: number, size: number, turn: number, side: number, color: string, a = 1, edge?: string) {
    if (a <= 0) return;
    this.within(x, y, () => {
      const c = this.c;
      const k = size / 56;
      c.scale(side < 0 ? k : -k, k);
      c.translate(-23, -32);
      this.ga(a);
      if (edge) {
        c.strokeStyle = edge;
        c.lineWidth = 2.6 / k;
        c.lineJoin = 'round';
        c.stroke(FOOT);
      }
      c.fillStyle = color;
      c.fill(FOOT);
    }, 1, turn);
  }

  /** A person's hand on the screen: the usual arrow, in yellow, with a name. */
  cursor(x: number, y: number, o: { alpha?: number; press?: number; name?: string; size?: number } = {}) {
    const a = o.alpha ?? 1;
    if (a <= 0) return;
    const k = (o.size ?? 1) * (1 - 0.14 * Math.sin(Math.PI * clamp(o.press ?? 0)));
    this.within(x, y, () => {
      const arrow: Point[] = [[0, 0], [0, 21], [5.2, 16.4], [8.9, 24.6], [12.7, 22.9], [9.1, 14.9], [15.8, 14.5]];
      this.shape(arrow.map(([px, py]) => [px + 1.4, py + 2.2] as const), { fill: this.th.shadow, alpha: a });
      this.shape(arrow, { fill: this.th.yellow, stroke: this.th.ink, lw: 1.5, alpha: a });
      if (o.name) {
        const w = this.width(o.name, 10.5, 700) + 13;
        this.box(14, 23, w, 18, { r: 9, fill: this.th.yellow, alpha: a });
        this.text(o.name, 14 + w / 2, 32.5, { size: 10.5, weight: 700, color: '#18181b', align: 'center', base: 'middle', alpha: a });
      }
    }, k);
  }

  /** The agent: a bar with a face. The yellow light on top is the last point of the library's mark. */
  agent(
    cx: number,
    base: number,
    h: number,
    o: { clock: number; look?: Point; alpha?: number; reach?: Point; happy?: number } = { clock: 0 },
  ) {
    const a = o.alpha ?? 1;
    if (a <= 0) return;
    const c = this.c;
    const th = this.th;
    const w = h * 0.62;
    const foot = h * 0.12;
    const top = base - foot - h;
    const bob = Math.sin(o.clock * 2.1) * h * 0.012;
    if (o.reach) {
      const from: Point = [cx + Math.sign(o.reach[0] - cx || 1) * w * 0.46, top + h * 0.56];
      this.path([from, o.reach], { color: th.agentDeep, lw: Math.max(2, h * 0.035), alpha: a });
      this.dot(o.reach[0], o.reach[1], Math.max(3, h * 0.045), th.yellow, a);
    }
    [-1, 1].forEach((side) => {
      const x = cx + side * w * 0.24;
      this.box(x - h * 0.028, base - foot - 2, h * 0.056, foot, { r: 2, fill: th.agentDeep, alpha: a });
      this.ga(a);
      c.beginPath();
      c.ellipse(x + side * h * 0.025, base, h * 0.1, h * 0.045, 0, 0, TAU);
      c.fillStyle = '#ffffff';
      c.fill();
      c.lineWidth = 1;
      c.strokeStyle = th.lineStrong;
      c.stroke();
    });
    this.path([[cx, top + bob], [cx, top - h * 0.14 + bob]], { color: th.agentDeep, lw: Math.max(1.6, h * 0.026), alpha: a });
    this.glow(cx, top - h * 0.17 + bob, h * 0.16, th.yellow, a * (0.45 + 0.25 * Math.sin(o.clock * 3)));
    this.dot(cx, top - h * 0.17 + bob, h * 0.055, th.yellow, a);
    const g = c.createLinearGradient(0, top, 0, base - foot);
    g.addColorStop(0, '#9b87ff');
    g.addColorStop(1, '#6747cb');
    this.box(cx - w / 2, top + bob, w, h, { r: [w * 0.34, w * 0.34, w * 0.16, w * 0.16], fill: '#6747cb', alpha: a });
    this.ga(a);
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(cx - w / 2, top + bob, w, h, [w * 0.34, w * 0.34, w * 0.16, w * 0.16]);
    c.fill();
    const eyeY = top + h * 0.4 + bob;
    const look = o.look
      ? (() => {
          const dx = o.look[0] - cx;
          const dy = o.look[1] - eyeY;
          const d = Math.hypot(dx, dy) || 1;
          return [(dx / d) * h * 0.028, (dy / d) * h * 0.034] as const;
        })()
      : ([Math.sin(o.clock * 0.7) * h * 0.014, 0] as const);
    const blink = o.clock % 4.3 < 0.12;
    [-1, 1].forEach((side) => {
      const x = cx + side * w * 0.2;
      if (blink) {
        this.path([[x - h * 0.055, eyeY], [x + h * 0.055, eyeY]], { color: '#1c1338', lw: Math.max(1.4, h * 0.02), alpha: a });
        return;
      }
      this.ga(a);
      c.beginPath();
      c.ellipse(x, eyeY, h * 0.082, h * 0.1, 0, 0, TAU);
      c.fillStyle = '#ffffff';
      c.fill();
      this.dot(x + look[0], eyeY + look[1], h * 0.05, '#1c1338', a);
      this.dot(x + look[0] - h * 0.016, eyeY + look[1] - h * 0.018, h * 0.014, '#ffffff', a);
    });
    const smile = lerp(0.1, 0.17, o.happy ?? 0);
    this.ga(a);
    c.beginPath();
    c.arc(cx, eyeY + h * 0.14, h * smile * 0.6, Math.PI * 0.12, Math.PI * 0.88);
    c.strokeStyle = '#1c1338';
    c.lineWidth = Math.max(1.4, h * 0.022);
    c.lineCap = 'round';
    c.stroke();
  }

  lock(x: number, y: number, k: number, color: string, a = 1) {
    if (a <= 0) return;
    this.within(x, y, () => {
      const c = this.c;
      this.ga(a);
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, -3, 4.4, Math.PI, 0);
      c.stroke();
      this.box(-6.5, -3, 13, 10, { r: 2.5, fill: color, alpha: a });
    }, k);
  }

  /** Letters as shapes, for the giant ones. */
  glyph(ch: string, x: number, base: number, size: number, o: { fill?: string; stroke?: string; lw?: number; alpha?: number; draw?: number; weight?: number } = {}) {
    const a = o.alpha ?? 1;
    if (a <= 0) return;
    const c = this.c;
    this.ga(a);
    c.font = this.font(size, o.weight ?? 900);
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    if (o.fill) {
      c.fillStyle = o.fill;
      c.fillText(ch, x, base);
    }
    if (o.stroke) {
      const L = size * 5;
      c.strokeStyle = o.stroke;
      c.lineWidth = o.lw ?? 2;
      c.setLineDash([L * (o.draw ?? 1), L]);
      c.strokeText(ch, x, base);
      c.setLineDash([]);
    }
  }
}

/** A colour at no alpha, so a gradient fades out without passing through grey. */
function clear(color: string) {
  const m = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return 'rgba(255,255,255,0)';
  const n = parseInt(m[1]!, 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},0)`;
}
