import type { Drawing } from '../paths.js';

/** One new dedicated port per chart. The chart owns its listeners and terminates it. */
export type DenseDrawWorker = Pick<Worker, 'onmessage' | 'onmessageerror' | 'onerror' | 'postMessage' | 'terminate'>;

/** Omit drawing for a repaint of the last geometry in this worker. */
export interface PaintRequest {
  readonly id: number;
  readonly color: string;
  readonly drawing?: Drawing;
}
export interface PaintReply {
  readonly id: number;
  readonly bitmap?: ImageBitmap;
}
