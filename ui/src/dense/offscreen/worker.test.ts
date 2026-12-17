// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import type { PaintRequest } from './types.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function fixture() {
  vi.stubGlobal('onmessage', null);
  const send = vi.fn();
  vi.stubGlobal('postMessage', send);
  const bitmap = { close: vi.fn() };
  const moveTo = vi.fn(), arc = vi.fn(), lineTo = vi.fn();
  vi.stubGlobal('Path2D', class {
    constructor() { Object.assign(this, { moveTo, arc, lineTo }); }
  });
  const ctx = { stroke: vi.fn(), fill: vi.fn(), clearRect: vi.fn(), strokeStyle: '', fillStyle: '',
    isContextLost: vi.fn(() => false), canvas: { transferToImageBitmap: vi.fn(() => bitmap) } };
  const context = vi.fn((): unknown => ctx);
  vi.stubGlobal('OffscreenCanvas', class { getContext = context; });
  await import('./worker.js');
  const draw = (data: PaintRequest) => (globalThis.onmessage as (e: MessageEvent) => void)(new MessageEvent('message', { data }));
  return { draw, send, bitmap, ctx, context, moveTo, lineTo, arc };
}
const drawing = {
  width: 120, height: 100, kind: 'line' as const,
  xy: new Float64Array([6, 7, 10, 12, 22, 14, 60, 90, 66, 18]), starts: new Uint32Array([0, 2, 3]),
};

it('draws separate runs and a singleton, then transfers another color without rebuilding geometry', async () => {
  const { draw, send, bitmap, ctx, context, moveTo, lineTo, arc } = await fixture();
  draw({ id: 1, color: 'red', drawing });
  expect(ctx.strokeStyle).toBe('red');
  draw({ id: 2, color: 'blue' });
  expect(ctx.strokeStyle).toBe('blue');
  expect(ctx.fillStyle).toBe('blue');
  expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 120, 100);
  expect(context).toHaveBeenCalledOnce();
  expect(moveTo.mock.calls).toEqual([[6, 7], [24, 14], [60, 90]]);
  expect(lineTo.mock.calls).toEqual([[10, 12], [66, 18]]);
  expect(arc.mock.calls).toEqual([[22, 14, 2, 0, 2 * Math.PI]]);
  expect(ctx.stroke.mock.calls[0]![0]).toBe(ctx.stroke.mock.calls[1]![0]);
  expect(send.mock.calls).toEqual([[{ id: 1, bitmap }, [bitmap]], [{ id: 2, bitmap }, [bitmap]]]);
  expect(bitmap.close).not.toHaveBeenCalled();
  draw({ id: 3, color: 'green', drawing: { ...drawing, kind: 'scatter' } });
  expect(context).toHaveBeenCalledTimes(2);
  expect(arc).toHaveBeenCalledTimes(6);
  expect(lineTo).toHaveBeenCalledTimes(2);
});

it('reports a missing drawing or unavailable context without handing over a bitmap', async () => {
  const { draw, send, bitmap, context, ctx } = await fixture();
  const color = 'red';
  draw({ id: 1, color });
  context.mockReturnValueOnce(null);
  draw({ id: 2, color, drawing });
  ctx.isContextLost.mockReturnValueOnce(true);
  draw({ id: 3, color, drawing });
  vi.stubGlobal('Path2D', undefined);
  draw({ id: 4, color, drawing });
  expect(send.mock.calls).toEqual([[{ id: 1 }], [{ id: 2 }], [{ id: 3 }], [{ id: 4 }]]);
  expect(bitmap.close).not.toHaveBeenCalled();
});

it('closes an undeliverable result and reports failure even if allocation throws', async () => {
  const { draw, send, bitmap, context } = await fixture();
  send.mockImplementationOnce(() => { throw Error('transfer'); });
  draw({ id: 5, color: 'red', drawing });
  expect(bitmap.close).toHaveBeenCalledOnce();
  expect(send).toHaveBeenLastCalledWith({ id: 5 });
  context.mockImplementationOnce(() => { throw Error('no context'); });
  draw({ id: 6, color: 'red', drawing });
  expect(send).toHaveBeenLastCalledWith({ id: 6 });
  draw({ id: 7, color: 'blue' });
  expect(send).toHaveBeenLastCalledWith({ id: 7 });
});
