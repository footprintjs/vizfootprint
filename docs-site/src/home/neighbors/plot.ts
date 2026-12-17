import type { Point } from 'vizfootprint/interaction';
import { outline, type Region } from './region.ts';
import { distance, id, type Scene } from './sample.ts';
import type { Pick } from './query.ts';

type Context = CanvasRenderingContext2D;
export const reach = 18;

export function layer(canvas: HTMLCanvasElement, { width, height }: Scene) {
  const ratio = Math.min(3, window.devicePixelRatio);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  return ctx;
}

function dot(c: Context, point: Point, r: number, fill: string, stroke?: string) {
  c.beginPath();
  c.arc(point.x, point.y, r, 0, 2 * Math.PI);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = 1.8;
    c.stroke();
  }
}

function tag(c: Context, point: Point, text: string, { width, height }: Scene, fill: string, radius = 0) {
  c.font = 'bold 12px ui-monospace, monospace';
  const w = c.measureText(text).width + 18;
  const x = Math.max(2, Math.min(width - w - 2, point.x - w / 2));
  // Keep the label outside the neighborhood. When neither side fits,
  // the results panel still identifies the pin.
  const gap = Math.max(16, radius + 10);
  const y = point.y >= gap + 26 ? point.y - gap - 24 : point.y + gap;
  if (y + 26 > height) return;
  c.beginPath();
  c.roundRect(x, y, w, 24, 6);
  c.fillStyle = fill;
  c.fill();
  c.fillStyle = 'white';
  c.fillText(text, x + 9, y + 16);
}

function region(c: Context, shape: Region, color: string) {
  const area = outline(shape);
  c.beginPath();
  if ('box' in area) {
    const { left, top, right, bottom } = area.box;
    c.rect(left, top, right - left, bottom - top);
  } else if ('lasso' in area) {
    for (const point of area.lasso) c.lineTo(point.x, point.y);
    c.closePath();
  } else c.arc(area.center.x, area.center.y, area.radius, 0, 2 * Math.PI);
  c.fillStyle = color + '22';
  c.fill('evenodd');
  c.lineWidth = 1.5;
  c.strokeStyle = color;
  c.stroke();
}

export function plot(c: Context, scene: Scene, points: Point[], pick: Pick | undefined, hits: readonly number[]) {
  const { count, width, height } = scene;
  const dark = document.documentElement.dataset.theme === 'dark';
  const ink = dark ? '#b3a5ff' : '#5b3eca';
  const size = count <= 100 ? 4 : count <= 1_000 ? 2.8 : count <= 10_000 ? 1.8 : 1;
  const alpha = count <= 100 ? 'dd' : count <= 1_000 ? 'aa' : count <= 10_000 ? '77' : '47';
  c.clearRect(0, 0, width, height);
  const color = (dark ? '#b8b8e0' : '#63729a') + alpha;
  c.fillStyle = color;
  for (const p of points) {
    if (size === 1) c.fillRect(p.x - 1, p.y - 1, 2, 2);
    else dot(c, p, size, color);
  }
  if (!pick) return;
  if (!('pin' in pick)) {
    region(c, pick, ink);
    c.fillStyle = ink;
    for (const i of hits) {
      const p = points[i]!;
      if (size === 1) c.fillRect(p.x - 1, p.y - 1, 2, 2);
      else dot(c, p, size, ink);
    }
    return;
  }

  const pin = points[pick.pin]!;
  const radius = distance(pin, points[hits.at(-1)!]!);
  c.setLineDash([4, 4]);
  dot(c, pin, radius, ink + '14', ink + 'a0');
  c.setLineDash([]);
  c.beginPath();
  c.strokeStyle = ink;
  for (const i of hits) {
    c.moveTo(pin.x, pin.y);
    c.lineTo(points[i]!.x, points[i]!.y);
  }
  c.stroke();
  for (const i of hits) dot(c, points[i]!, 6, ink, dark ? '#17161d' : 'white');
  if (distance(pin, points[hits[0]!]!) === 0) dot(c, pin, 13, 'white', ink);
  dot(c, pin, 8, '#df5318', 'white');
  tag(c, pin, id(pick.pin), scene, '#222338', radius);
}

// Cursor motion only redraws this transparent layer, even at 100,000 points.
export function overlay(c: Context, scene: Scene, cursor?: Point, area?: Region, target?: Point, label?: string) {
  const ink = document.documentElement.dataset.theme === 'dark' ? '#e2ddff' : '#151d36';
  c.clearRect(0, 0, scene.width, scene.height);
  if (area) region(c, area, ink);
  else if (cursor) {
    c.setLineDash([3, 3]);
    dot(c, cursor, reach, '#ffffff20', ink);
    c.setLineDash([]);
    if (target) dot(c, target, 11, 'transparent', ink);
    if (target && label) tag(c, target, label, scene, '#5638af');
  }
}
