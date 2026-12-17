/** The parts of an SVG element this reads, so a test can hand a plain object. */
export interface MeasuredSvg {
  getBoundingClientRect(): { readonly left: number; readonly top: number; readonly width: number; readonly height: number };
  getAttribute(name: string): string | null;
  getScreenCTM?: () => { readonly a: number; readonly b: number; readonly c: number; readonly d: number; readonly e: number; readonly f: number } | null;
}

const ALIGN = /^(none|x(Min|Mid|Max)Y(Min|Mid|Max))(?:\s+(meet|slice))?$/;
const SHARE = { Min: 0, Mid: 0.5, Max: 1 } as const;

/** The map from the element's box, its viewBox and its `preserveAspectRatio` (SVG 2, "the equivalent transform of an SVG viewport"). */
export function boxTransform(svg: MeasuredSvg, rect: ReturnType<MeasuredSvg['getBoundingClientRect']>) {
  const numbers = (svg.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  const [vx, vy, vw, vh] = numbers.length === 4 && numbers.every(Number.isFinite) && numbers[2]! > 0 && numbers[3]! > 0 ? numbers as [number, number, number, number] : [0, 0, rect.width, rect.height];
  const ratio = ALIGN.exec((svg.getAttribute('preserveAspectRatio') ?? 'xMidYMid meet').trim()) ?? ALIGN.exec('xMidYMid meet')!;
  let sx = rect.width / vw;
  let sy = rect.height / vh;
  let tx = 0;
  let ty = 0;
  if (ratio[1] !== 'none') {
    const s = ratio[4] === 'slice' ? Math.max(sx, sy) : Math.min(sx, sy);
    sx = s;
    sy = s;
    tx = (rect.width - vw * s) * SHARE[ratio[2] as keyof typeof SHARE];
    ty = (rect.height - vh * s) * SHARE[ratio[3] as keyof typeof SHARE];
  }
  return { vx, vy, sx, sy, left: rect.left + tx, top: rect.top + ty };
}
