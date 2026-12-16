/** Where a figure is at a time: a list of walks and hops, and what its body does between them. */
import { Vector3 } from 'three';
import { clamp, ease, lerp, win } from './kit.ts';

type Spot = readonly [x: number, y: number, z: number];
export type Move =
  | { readonly do: 'walk'; readonly from: number; readonly to: number; readonly at: Spot; readonly stride?: number }
  | { readonly do: 'hop'; readonly from: number; readonly to: number; readonly at: Spot; readonly high: number; readonly turn?: number }
  | { readonly do: 'face'; readonly from: number; readonly turn: number };

export interface Motion {
  readonly at: Vector3;
  readonly turn: number;
  readonly step: number;
  readonly stride: number;
  readonly air: number;
  readonly crouch: number;
}

/** A walk that gathers speed, keeps it, and stops. */
const pace = (u: number) => {
  const r = 0.18;
  const v = 1 / (1 - r);
  if (u < r) return (v * u * u) / (2 * r);
  if (u > 1 - r) return 1 - (v * (1 - u) ** 2) / (2 * r);
  return v * (u - r / 2);
};

export function motion(start: Spot, turn: number, moves: readonly Move[], t: number): Motion {
  let at = new Vector3(...start);
  let stride = 0;
  let step = 0;
  let air = 0;
  let crouch = 0;
  let facing = turn;
  const face = (to: number, from: number) => {
    const way = Math.atan2(Math.sin(to - facing), Math.cos(to - facing));
    facing += way * ease.inOut(win(from, from + 0.32, t));
  };
  for (const move of moves) {
    if (move.do === 'hop') crouch = Math.max(crouch, win(move.from - 0.28, move.from - 0.04, t) * (1 - win(move.from - 0.04, move.from + 0.1, t)), win(move.to - 0.02, move.to + 0.08, t) * (1 - win(move.to + 0.08, move.to + 0.42, t)));
    if (t < move.from) break;
    if (move.do === 'face') {
      face(move.turn, move.from);
      continue;
    }
    const to = new Vector3(...move.at);
    const u = win(move.from, move.to, t);
    const here = at.clone();
    if (move.do === 'walk') {
      const far = here.distanceTo(to);
      const long = move.stride ?? 0.95;
      const steps = Math.max(1, Math.round(far / long));
      const f = pace(u);
      at.lerpVectors(here, to, f);
      face(Math.atan2(to.x - here.x, to.z - here.z), move.from);
      if (u < 1) {
        step = f * steps;
        stride = (far / steps) * Math.min(1, u / 0.1, (1 - u) / 0.1);
      }
    } else {
      at.lerpVectors(here, to, u);
      at.y = lerp(here.y, to.y, u) + move.high * 4 * u * (1 - u);
      // up fast, down faster: the top of the arc stays where the higher end is
      if (u < 1) air = Math.min(1, u / 0.12, (1 - u) / 0.1);
      if (move.turn !== undefined) face(move.turn, move.from);
      else if (Math.hypot(to.x - here.x, to.z - here.z) > 0.6) face(Math.atan2(to.x - here.x, to.z - here.z), move.from);
    }
  }
  return { at, turn: facing, step, stride, air: clamp(air), crouch };
}
