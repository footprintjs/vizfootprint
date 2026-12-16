/** Small timing helpers. Everything in the film is worked out from a cursor with these. */
export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** How far x is through the window [a, b], held to 0..1. */
export const win = (a: number, b: number, x: number) => clamp((x - a) / (b - a));
export const ease = {
  out: (t: number) => 1 - Math.pow(1 - t, 3),
  in: (t: number) => t * t * t,
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t: number) => {
    const u = t - 1;
    return 1 + 2.70158 * u * u * u + 1.70158 * u * u;
  },
  bounce: (t: number) => {
    const n = 7.5625;
    const d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t - 1.5 / d) ** 2 + 0.75;
    if (t < 2.5 / d) return n * (t - 2.25 / d) ** 2 + 0.9375;
    return n * (t - 2.625 / d) ** 2 + 0.984375;
  },
};

/** A seeded random source, so every visit draws the same film. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Point = readonly [number, number];

/** Points along a cubic curve. */
export function curve(p0: Point, p1: Point, p2: Point, p3: Point, n = 28): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const v = 1 - u;
    const a = v * v * v;
    const b = 3 * v * v * u;
    const c = 3 * v * u * u;
    const d = u * u * u;
    out.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]);
  }
  return out;
}

/** Where a path is at fraction f. */
export function along(path: readonly Point[], f: number): Point {
  const n = path.length - 1;
  const x = clamp(f) * n;
  const i = Math.min(n - 1, Math.floor(x));
  const p = path[i]!;
  const q = path[i + 1]!;
  return [lerp(p[0], q[0], x - i), lerp(p[1], q[1], x - i)];
}

/** Moves through stops `[time, x, y]`, easing between them. */
export function travel(stops: readonly (readonly [number, number, number])[], t: number): Point {
  if (t <= stops[0]![0]) return [stops[0]![1], stops[0]![2]];
  for (let i = 1; i < stops.length; i++) {
    const [t1, x1, y1] = stops[i]!;
    if (t > t1) continue;
    const [t0, x0, y0] = stops[i - 1]!;
    const f = ease.inOut(win(t0, t1, t));
    return [lerp(x0, x1, f), lerp(y0, y1, f)];
  }
  const last = stops[stops.length - 1]!;
  return [last[1], last[2]];
}
