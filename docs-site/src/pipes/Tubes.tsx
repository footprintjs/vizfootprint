/** The pipes between the modules, and what travels through them. They find their ends on the board, wherever the modules are. */
import { useLayoutEffect, useRef, useState } from 'react';

export type PipeId = 'data' | 'context' | 'direct' | 'ask' | 'act';
/** An end: the module it is on, the side, and how far along that side. */
type End = readonly [module: string, side: 'l' | 'r' | 't' | 'b', along: number];
interface Pipe { readonly id: PipeId; readonly from: End; readonly to: End; readonly colours: readonly [string, string] }
const TEAL = '#16b8a3', YELLOW = '#ffc700', VIOLET = '#8f74ff', BLUE = '#3f82ff', PINK = '#ff6f94';
const WIDE: readonly Pipe[] = [
  { id: 'data', from: ['source', 'r', 0.3], to: ['screen', 'l', 0.5], colours: [TEAL, YELLOW] },
  { id: 'direct', from: ['source', 't', 0.82], to: ['context', 't', 0.16], colours: [TEAL, TEAL] },
  { id: 'context', from: ['screen', 'r', 0.5], to: ['context', 'l', 0.5], colours: [YELLOW, VIOLET] },
  { id: 'ask', from: ['context', 'b', 0.6], to: ['agent', 't', 0.86], colours: [VIOLET, BLUE] },
  { id: 'act', from: ['agent', 't', 0.07], to: ['screen', 'b', 0.16], colours: [BLUE, PINK] },
];
const NARROW: readonly Pipe[] = [
  { id: 'data', from: ['source', 'r', 0.4], to: ['screen', 'l', 0.4], colours: [TEAL, YELLOW] },
  { id: 'direct', from: ['source', 'b', 0.4], to: ['context', 't', 0.2], colours: [TEAL, TEAL] },
  { id: 'context', from: ['screen', 'b', 0.62], to: ['context', 't', 0.8], colours: [YELLOW, VIOLET] },
  { id: 'ask', from: ['context', 'b', 0.8], to: ['agent', 't', 0.8], colours: [VIOLET, BLUE] },
  { id: 'act', from: ['agent', 'l', 0.4], to: ['screen', 'b', 0.2], colours: [BLUE, PINK] },
];
export interface Parcel { readonly key: number; readonly pipe: PipeId; readonly says: string; readonly back: boolean; readonly slow: boolean }
interface Drawn extends Pipe { readonly d: string; readonly a: Spot; readonly b: Spot }
type Spot = readonly [number, number];
const WAY = { l: [-1, 0], r: [1, 0], t: [0, -1], b: [0, 1] } as const;

function draw(board: HTMLElement): Drawn[] {
  const box = board.getBoundingClientRect();
  const spot = ([name, side, along]: End): Spot => {
    const r = board.querySelector(`[data-module="${name}"]`)!.getBoundingClientRect();
    const [x, y] = side === 'l' || side === 'r' ? [side === 'l' ? r.left : r.right, r.top + r.height * along] : [r.left + r.width * along, side === 't' ? r.top : r.bottom];
    return [x - box.left, y - box.top];
  };
  const narrow = box.width < 900;
  return (narrow ? NARROW : WIDE).map((pipe) => {
    const { to } = pipe;
    const [a, b] = [spot(pipe.from), spot(to)];
    // the straight pipe goes over the screen, not into the words above it
    const slack = pipe.from[1] === 't' && to[1] === 't' ? 78 : Math.min(150, Math.max(narrow ? 22 : 34, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.45));
    const [p, q] = [WAY[pipe.from[1]], WAY[to[1]]];
    return { ...pipe, a, b, d: `M${a} C${a[0] + p[0] * slack} ${a[1] + p[1] * slack} ${b[0] + q[0] * slack} ${b[1] + q[1] * slack} ${b}` };
  });
}

export function Tubes({ moved, parcels, gone }: { moved: unknown; parcels: readonly Parcel[]; gone: (key: number) => void }) {
  const [pipes, set] = useState<readonly Drawn[]>([]);
  const svg = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const el = svg.current!.parentElement!;
    const again = () => set(draw(el));
    const watch = new ResizeObserver(again);
    for (const one of [el, ...el.querySelectorAll('[data-module]')]) watch.observe(one);
    again();
    return () => watch.disconnect();
  }, [moved]);
  return (
    <>
      <svg ref={svg} className="pl-tubes" aria-hidden="true">
        <defs>
          {pipes.map(({ id, a, b, colours }) => (
            <linearGradient key={id} id={`tube-${id}`} gradientUnits="userSpaceOnUse" x1={a[0]} y1={a[1]} x2={b[0] + 0.01} y2={b[1] + 0.01}>
              <stop offset="0" stopColor={colours[0]} /><stop offset="1" stopColor={colours[1]} />
            </linearGradient>
          ))}
        </defs>
        {pipes.map(({ id, d, a, b, colours }) => (
          <g key={id} className={parcels.some(({ pipe }) => pipe === id) ? 'pl-tube busy' : 'pl-tube'}>
            <path d={d} pathLength={1} className="skin" />
            <path d={d} pathLength={1} className="core" stroke={`url(#tube-${id})`} />
            <path d={d} pathLength={1} className="shine" />
            {[a, b].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={9} fill={colours[i]} />)}
          </g>
        ))}
      </svg>
      <div className="pl-parcels" aria-hidden="true">
        {parcels.map(({ key, pipe, says, back, slow }) => {
          const way = pipes.find(({ id }) => id === pipe);
          return way && <span key={key} className={`${back ? 'back' : ''} ${slow ? 'slow' : ''}`} style={{ offsetPath: `path("${way.d.replaceAll(',', ' ')}")` }} onAnimationEnd={() => gone(key)}>{says}</span>;
        })}
      </div>
    </>
  );
}
