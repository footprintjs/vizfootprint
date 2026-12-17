import type { Point } from 'vizfootprint/interaction';
import { stroke, type Region, type Tool } from './region.ts';
import { distance } from './sample.ts';

interface Actions {
  home(): Point;
  tool(): Tool;
  preview(cursor?: Point, region?: Region, keys?: boolean): void;
  select(cursor: Point, region?: Region): void;
  clear(): void;
}

export function gestures(canvas: HTMLCanvasElement, actions: Actions) {
  let cursor: Point | undefined, start: Point | undefined, active: number | undefined;
  let keys = false, pending = 0;
  let trace: ReturnType<typeof stroke> | undefined, region: Region | undefined;
  function draw() {
    pending = 0;
    actions.preview(cursor, region, keys);
  }
  function reset() {
    if (pending) cancelAnimationFrame(pending);
    cursor = start = active = undefined;
    trace = region = undefined;
    keys = false;
    draw();
  }
  function update(p: Point) {
    const { width, height } = canvas.getBoundingClientRect();
    cursor = { x: Math.max(0, Math.min(width, p.x)), y: Math.max(0, Math.min(height, p.y)) };
    if (start && !trace && (keys || distance(start, cursor) >= 5)) trace = stroke(actions.tool(), start);
    if (trace) region = trace(cursor);
    if (!pending) pending = requestAnimationFrame(draw);
  }
  function position(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  function finish() {
    if (cursor) actions.select(cursor, region);
    reset();
  }

  canvas.onpointerdown = e => {
    // Mouse and pen can both be primary. The first press owns this gesture.
    if (active !== undefined || !e.isPrimary || e.button !== 0) return;
    reset();
    active = e.pointerId;
    canvas.setPointerCapture(active);
    start = position(e);
    update(start);
  };
  canvas.onpointermove = e => {
    if (!e.isPrimary || (e.pointerType === 'touch' && active === undefined)) return;
    if (active !== undefined && e.pointerId !== active) return;
    if (keys) reset();
    update(position(e));
  };
  canvas.onpointerup = e => {
    if (e.pointerId !== active) return;
    update(position(e));
    finish();
  };
  function cancel(e: PointerEvent) {
    if (e.pointerId === active) reset();
  }
  canvas.onpointercancel = cancel;
  canvas.onlostpointercapture = cancel;
  canvas.onpointerleave = () => { if (!keys && !start) reset(); };
  canvas.onblur = () => { if (keys) reset(); };

  canvas.onkeydown = e => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '].includes(e.key) || active !== undefined) return;
    e.preventDefault();
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) return;
    if (!keys || !cursor) cursor = actions.home();
    keys = true;
    if (e.key === ' ' && !start) {
      start = cursor;
      update(start);
    } else if (e.key === 'Enter' || e.key === ' ') finish();
    else {
      const step = e.shiftKey ? 24 : 3;
      update({
        x: cursor.x + step * (Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')),
        y: cursor.y + step * (Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')),
      });
    }
  };
  canvas.closest('section')!.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !(e.target instanceof HTMLSelectElement)) {
      reset();
      actions.clear();
    }
  });
  return reset;
}
