import { operations, supports } from './operations.js';

interface Request {
  readonly id: number;
  readonly kind: string;
  readonly prepare?: true;
  readonly input?: unknown;
}

/** The entry runs only inside a dedicated worker. Never evaluate code from the message. */
globalThis.onmessage = async ({ data }: MessageEvent<Request>) => {
  const { id, kind } = data;
  try {
    if (!supports(kind)) throw new TypeError('Unknown worker operation');
    const compute = await operations[kind]();
    if (data.prepare) {
      globalThis.postMessage({ id, ready: true });
      return;
    }
    const result = compute(data.input);
    const buffers = Object.values(result)
      .filter(ArrayBuffer.isView)
      .map((view) => view.buffer as ArrayBuffer);
    globalThis.postMessage({ id, result }, { transfer: [...new Set(buffers)] });
  } catch (error) {
    globalThis.postMessage({ id, error: String(error) });
  }
};
