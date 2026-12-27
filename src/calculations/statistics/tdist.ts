/**
 * L3 — Student's t, for the exact p of a Pearson correlation.
 *
 * Three small functions, each checked against values worked out another way
 * (`tdist.test.ts`): ln Γ, the regularised incomplete beta, and the two-sided
 * tail of t as a correlation reaches it (P(|T| ≥ |t|) on df degrees of freedom
 * is I_x(df / 2, 1 / 2) at x = df / (df + t²), which for a correlation is
 * 1 − r²). Pure and deterministic: no dependency, no randomness, a bounded
 * number of steps for a given input.
 *
 * `correlationPValue` is the one public door. It answers `undefined` when no
 * p exists (fewer than three pairs, an r that is not a correlation), never a
 * number standing in for one.
 */

const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
] as const;

/** ln Γ(x) for x > 0, by Lanczos' approximation (g = 7, nine terms); the reflection formula below one half. */
export function logGamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  const z = x - 1;
  let sum: number = LANCZOS[0];
  for (let i = 1; i < LANCZOS.length; i++) sum += LANCZOS[i]! / (z + i);
  const t = z + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(sum);
}

/**
 * The most steps the continued fraction takes. It needs about √max(a, b) of
 * them; this cap covers a correlation over 10^9 pairs, and the loop stops as
 * soon as a step no longer moves the answer.
 */
const MAX_STEPS = 100_000;
const TINY = 1e-300;
const guard = (v: number): number => (Math.abs(v) < TINY ? TINY : v);

/**
 * The continued fraction of the incomplete beta, by the modified Lentz method. A denominator that reaches zero is
 * replaced by a tiny number (Lentz's guard), so the fraction never divides by zero. Exported for its test only.
 */
export function betaFraction(x: number, a: number, b: number): number {
  let c = 1;
  let d = 1 / guard(1 - ((a + b) * x) / (a + 1));
  let h = d;
  for (let m = 1; m <= MAX_STEPS; m++) {
    const even = (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m));
    d = 1 / guard(1 + even * d);
    c = guard(1 + even / c);
    h *= d * c;
    const odd = (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));
    d = 1 / guard(1 + odd * d);
    c = guard(1 + odd / c);
    const step = d * c;
    h *= step;
    if (Math.abs(step - 1) < 1e-15) break;
  }
  return h;
}

/**
 * The regularised incomplete beta function I_x(a, b), for 0 ≤ x ≤ 1 and a, b > 0. The fraction is used on the
 * side where it converges fast (x below (a + 1) / (a + b + 2)); on the other side by I_x(a, b) = 1 − I_{1−x}(b, a).
 */
export function incompleteBeta(x: number, a: number, b: number): number {
  if (!(x > 0)) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (front * betaFraction(x, a, b)) / a : 1 - (front * betaFraction(1 - x, b, a)) / b;
}

/** Rounding at the far side can leave 1 − (something a hair over 1); a p is never below 0 or above 1. */
const clampP = (p: number): number => Math.min(1, Math.max(0, p));

/**
 * The exact two-sided p of a Pearson correlation r over n pairs, from Student's t with n − 2 degrees of freedom:
 * t = r √((n − 2) / (1 − r²)), which is I_{1 − r²}((n − 2) / 2, 1 / 2).
 *
 * It answers `undefined` — no p — when none exists: fewer than three pairs (no degree of freedom is left; two
 * points always lie on a line), n not a whole count, an r that is not finite, or |r| above 1 (not a
 * correlation). A perfect line over three or more pairs (|r| = 1) gives exactly 0: a reader shows it as a bound
 * (`formatPValue` prints "p < 0.0001"), never as "p = 0".
 *
 * Valid from n = 3. A minimum number of rows below which a host will not report a p is the host's policy.
 */
export function correlationPValue(r: number, n: number): number | undefined {
  if (!Number.isInteger(n) || n < 3 || !Number.isFinite(r) || Math.abs(r) > 1) return undefined;
  return clampP(incompleteBeta(1 - r * r, (n - 2) / 2, 0.5));
}
