/**
 * L3 — pure, deterministic numeric kernels (promoted from `spikes/l3-channels/stats.ts`).
 *
 * Total, seed-free pure functions: same numbers in, same numbers out, no
 * Math.random / Date / global state — so an analysis flowchart produces
 * byte-identical committed state on every run.
 *
 * NOT a stats library. The default p-value judge of a correlation is the exact
 * t test (`../calculations/statistics/tdist.ts · correlationPValue`).
 */

/** Population mean of a non-empty numeric array. */
export function mean(xs: readonly number[]): number {
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

/**
 * Quantile-bin `values` into `k` deterministic clusters (equal-frequency
 * binning; the spike's "clustering"). Returns a cluster id in `[0,k)` per input
 * value; a pure function of the multiset of values (ties broken by index).
 */
export function quantileBins(values: readonly number[], k: number): number[] {
  if (k < 1) throw new Error('quantileBins: k must be >= 1');
  const n = values.length;
  const order = values
    .map((v, i) => ({ v, i }))
    .sort((a, b) => a.v - b.v || a.i - b.i);
  const rankOf = new Array<number>(n);
  order.forEach((o, rank) => {
    rankOf[o.i] = rank;
  });
  return rankOf.map((r) => Math.min(k - 1, Math.floor((r * k) / n)));
}

/** The least and the greatest of the first `n` numbers. */
function ends(values: readonly number[], n: number): [number, number] {
  let least = Infinity;
  let greatest = -Infinity;
  for (let i = 0; i < n; i++) {
    const value = values[i]!;
    if (value < least) least = value;
    if (value > greatest) greatest = value;
  }
  return [least, greatest];
}

/**
 * Whether the numbers are one number, over and over. Decided by the numbers themselves and never by "the squares sum to 0": the mean of
 * twelve times 19.99 is not exactly 19.99, so the squares come to a hair above 0, and a slope or a correlation made of that hair is noise.
 */
const allTheSame = ([least, greatest]: readonly [number, number]): boolean => least === greatest;

/** Pearson correlation r and sample size n over paired numeric arrays. A column that never varies goes along with nothing: r is NaN. */
export function pearson(xs: readonly number[], ys: readonly number[]): { r: number; n: number } {
  const n = Math.min(xs.length, ys.length);
  if (n < 2 || allTheSame(ends(xs, n)) || allTheSame(ends(ys, n))) return { r: NaN, n };
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - mx;
    const dy = ys[i]! - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  const denom = Math.sqrt(sxx * syy);
  if (denom === 0) return { r: NaN, n }; // numbers so near to 0 that their squares are 0
  // A correlation is in [−1, 1] (Cauchy–Schwarz). Rounding can put a perfect
  // line a hair outside it (1.0000000000000002 for about one exact line in
  // four); that excess is not information, and an r above 1 is not a correlation.
  return { r: Math.min(1, Math.max(-1, sxy / denom)), n };
}

/** Ordinary least-squares line over paired numeric arrays. No line runs through points that all have one x: the slope is NaN. */
export function ols(
  xs: readonly number[],
  ys: readonly number[],
): { slope: number; intercept: number; domain: [number, number] } {
  const n = Math.min(xs.length, ys.length);
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    const x = xs[i]!;
    sxy += (x - mx) * (ys[i]! - my);
    sxx += (x - mx) * (x - mx);
  }
  const domain = ends(xs, n);
  const slope = allTheSame(domain) || sxx === 0 ? NaN : sxy / sxx; // 0 also for x so near to each other that the squares are 0
  const intercept = my - slope * mx;
  return { slope, intercept, domain };
}
