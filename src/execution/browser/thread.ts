import type { DenseInput } from '../dense/index.js';

interface Request {
  readonly id: number;
  readonly kind: string;
  readonly input: DenseInput | Float64Array;
}

async function compute({ kind, input }: Request) {
  if (kind === 'dense') return (await import('../dense/index.js')).runDense(input as DenseInput);
  if (kind === 'points') return (await import('../points/build.js')).buildPoints(input as Float64Array);
  throw new TypeError('Unknown worker operation');
}

/** The entry runs only inside a dedicated worker. Never evaluate code from the message. */
globalThis.onmessage = async ({ data }: MessageEvent<Request>) => {
  const { id } = data;
  try {
    const result = await compute(data);
    const buffers = Object.values(result)
      .filter(ArrayBuffer.isView)
      .map((view) => view.buffer as ArrayBuffer);
    globalThis.postMessage({ id, result }, { transfer: [...new Set(buffers)] });
  } catch (error) {
    globalThis.postMessage({ id, error: String(error) });
  }
};
