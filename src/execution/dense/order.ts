import type { DenseReading } from './geometry.js';

/** Each native sort handles at most one block. Merge adjacent blocks left-first
 * on ties so runs and their source identities match the native stable order. */
export const BLOCK = 16_384;

export function* sortLine(rows: DenseReading[]): Generator<void, DenseReading[], void> {
  for (let at = 0; at < rows.length; at += BLOCK) {
    const block = rows.slice(at, at + BLOCK).sort((a, b) => a.x - b.x);
    for (let i = 0; i < block.length; i++) rows[at + i] = block[i]!;
    if (at + BLOCK < rows.length) yield;
  }
  if (rows.length <= BLOCK) return rows;

  // Alternate the two arrays. Do not concatenate partial results on every merge.
  let target = new Array<DenseReading>(rows.length);
  for (let width = BLOCK; width < rows.length; width *= 2) {
    for (let base = 0; base < rows.length; base += width * 2) {
      const middle = Math.min(base + width, rows.length);
      const end = Math.min(middle + width, rows.length);
      let a = base, b = middle;
      for (let i = base; i < end; i++) {
        const takeLeft = b === end || (a < middle && rows[a]!.x <= rows[b]!.x);
        target[i] = takeLeft ? rows[a++]! : rows[b++]!;
        if ((i + 1) % (2 * BLOCK) === 0 && i + 1 < rows.length) yield;
      }
    }
    [rows, target] = [target, rows];
  }
  return rows;
}
