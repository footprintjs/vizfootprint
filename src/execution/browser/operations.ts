import type { DenseInput } from '../dense/index.js';

/** One allowlist for port capabilities and the worker's lazy module loaders. */
export const operations = {
  async dense() {
    const { runDense } = await import('../dense/index.js');
    return (input: unknown) => runDense(input as DenseInput);
  },
  async points() {
    const { buildPoints } = await import('../points/build.js');
    return (input: unknown) => buildPoints(input as Float64Array);
  },
};

export function supports(kind: string): kind is keyof typeof operations {
  return Object.hasOwn(operations, kind);
}
