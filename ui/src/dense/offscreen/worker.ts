import { pathPainter } from '../paths.js';
import type { PaintReply, PaintRequest } from './types.js';

// Separate module worker. The page keeps ownership of its visible canvas.
const scope = globalThis as unknown as {
  onmessage: (event: MessageEvent<PaintRequest>) => void;
  postMessage(message: PaintReply, transfer?: Transferable[]): void;
};
let ctx: OffscreenCanvasRenderingContext2D | null;
let painter: ReturnType<typeof pathPainter>;

scope.onmessage = ({ data: { id, drawing, color } }) => {
  let bitmap: ImageBitmap | undefined;
  try {
    if (drawing) {
      // Never reuse an earlier plot if allocation or path construction fails.
      painter = undefined;
      ctx = new OffscreenCanvas(drawing.width, drawing.height).getContext('2d');
      painter = pathPainter(ctx, drawing);
    }
    if (ctx && painter && painter.paint(color) && !ctx.isContextLost?.()) {
      bitmap = ctx.canvas.transferToImageBitmap();
      scope.postMessage({ id, bitmap }, [bitmap]);
      return;
    }
  } catch {
    // Failed transfer still leaves the worker owning this result.
    bitmap?.close();
  }
  scope.postMessage({ id });
};
