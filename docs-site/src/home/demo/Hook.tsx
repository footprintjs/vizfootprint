/** The line from a step to the bar it is about. It glides when the step in view changes. */
import { useLayoutEffect, useRef, type RefObject } from 'react';

interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface HookProps {
  /** The box the line is drawn in. */
  readonly within: RefObject<HTMLElement | null>;
  /** Changes when the line has to be measured again. */
  readonly stamp: unknown;
  readonly from: () => Box | undefined;
  readonly to: () => Box | undefined;
  readonly by: 'agent' | 'user';
}

type Ends = readonly [x0: number, y0: number, x1: number, y1: number];

const STILL = '(prefers-reduced-motion: reduce)';
const GLIDE = 420;
/** The line stops this far from its bar or its words, so it never covers them. */
const SHORT = 7;

function curve([x0, y0, x1, y1]: Ends): string {
  const bend = Math.max(28, Math.abs(x1 - x0) * 0.5) * Math.sign(x1 - x0 || 1);
  return `M${x0} ${y0}C${x0 + bend} ${y0} ${x1 - bend} ${y1} ${x1} ${y1}`;
}

export function Hook({ within, stamp, from, to, by }: HookProps) {
  const line = useRef<SVGPathElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const at = useRef<Ends>(undefined);
  const ends = useRef({ from, to });
  ends.current = { from, to };

  useLayoutEffect(() => {
    let frame = 0;
    const draw = (next: Ends) => {
      at.current = next;
      line.current?.setAttribute('d', curve(next));
      dot.current?.setAttribute('cx', String(next[2]));
      dot.current?.setAttribute('cy', String(next[3]));
    };
    const measure = (): Ends | undefined => {
      const page = within.current?.getBoundingClientRect();
      const card = ends.current.from();
      const bar = ends.current.to();
      if (!page || !card || !bar) return undefined;
      const right = bar.left + bar.width / 2 > card.left + card.width / 2;
      return [
        (right ? card.left + card.width : card.left) - page.left,
        card.top + card.height / 2 - page.top,
        (right ? bar.left - SHORT : bar.left + bar.width + SHORT) - page.left,
        bar.top + Math.min(10, bar.height / 2) - page.top,
      ];
    };
    const show = (on: boolean) => line.current?.parentElement?.setAttribute('data-on', String(on));
    const settle = () => {
      const next = measure();
      show(next !== undefined);
      if (next) draw(next);
    };
    const start = at.current;
    const goal = measure();
    show(goal !== undefined);
    if (goal) {
      if (!start || matchMedia(STILL).matches) draw(goal);
      else {
        const began = performance.now();
        const step = (now: number) => {
          const t = Math.min(1, (now - began) / GLIDE);
          const k = 1 - (1 - t) ** 3;
          // The card list may still be scrolling, so the goal is measured on the way.
          const end = measure() ?? goal;
          draw(end.map((v, i) => start[i]! + (v - start[i]!) * k) as unknown as Ends);
          if (t < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
      }
    }
    const root = within.current;
    const resized = new ResizeObserver(settle);
    if (root) resized.observe(root);
    root?.addEventListener('scroll', settle, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      root?.removeEventListener('scroll', settle, { capture: true });
    };
  }, [stamp, within]);

  return (
    <svg className="desk-hook" aria-hidden="true" data-by={by} data-on="false">
      <path ref={line} />
      <circle ref={dot} r="4.5" />
    </svg>
  );
}
