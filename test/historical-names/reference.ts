/**
 * MEETING IN THE MIDDLE OVER THE OLD CHECK — for tests only.
 *
 * The 32-bit check every name used before `src/name/` (FNV-1a over UTF-16
 * units, as the 3.x source entry computed it), written out here so a test does
 * not move when the callers do, and the way the design note found a collision
 * on it: ten characters chosen by meeting in the middle over the FNV-1a state
 * (the step is invertible, so no birthday search is needed), in place of one
 * free text of a real input.
 */
const SEED = 0x811c9dc5;
const PRIME = 0x01000193;
/** The inverse of PRIME modulo 2^32 (Newton's iteration): it walks the old check backwards. */
const INVERSE = (() => {
  let x = 1n;
  const p = BigInt(PRIME);
  const m = 1n << 32n;
  for (let i = 0; i < 6; i++) x = (x * (2n - p * x)) % m;
  return Number(((x % m) + m) % m);
})();
const step = (h: number, unit: number): number => Math.imul(h ^ unit, PRIME) >>> 0;
const back = (h: number, unit: number): number => ((Math.imul(h, INVERSE) >>> 0) ^ unit) >>> 0;
const fold = (h: number, text: string): number => {
  for (let i = 0; i < text.length; i++) h = step(h, text.charCodeAt(i));
  return h;
};
/** The 32-bit check every name used before this folder. */
export const oldCheck = (text: string): string => fold(SEED, text).toString(16).padStart(8, '0');

const ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const word = (n: number, length: number): string => {
  let text = '';
  for (let i = 0; i < length; i++) {
    text += ALPHABET[n % ALPHABET.length];
    n = Math.floor(n / ALPHABET.length);
  }
  return text;
};

/** Ten characters that, put between `prefix` and `suffix`, give `target` under the old check. */
function chooseTen(prefix: string, suffix: string, target: number): string {
  let need = target;
  for (let i = suffix.length - 1; i >= 0; i--) need = back(need, suffix.charCodeAt(i));
  const start = fold(SEED, prefix);
  const forward = new Map<number, string>();
  for (let n = 0; n < 1 << 18; n++) {
    const half = word(n, 5);
    forward.set(fold(start, half), half);
  }
  for (let n = 0; ; n++) {
    const half = word(n, 5);
    let h = need;
    for (let i = 4; i >= 0; i--) h = back(h, half.charCodeAt(i));
    const first = forward.get(h);
    if (first !== undefined) return first + half;
  }
}

/** Replace the free text at `at` (its old length) with ten chosen characters that keep the old check: the new text, and the ten. */
export function collide(text: string, at: number, oldLength: number): readonly [string, string] {
  const prefix = text.slice(0, at);
  const suffix = text.slice(at + oldLength);
  const ten = chooseTen(prefix, suffix, Number.parseInt(oldCheck(text), 16));
  return [prefix + ten + suffix, ten];
}
