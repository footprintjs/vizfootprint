import assert from 'node:assert/strict';
import test from 'node:test';
import { compare } from '../src/home/neighbors/benchmark.ts';
import { gestures } from '../src/home/neighbors/gestures.ts';
import { sample } from '../src/home/neighbors/sample.ts';
import { outline, stroke } from '../src/home/neighbors/region.ts';

const scene = { count: 100, distribution: 'uniform', width: 800, height: 400 };

test('the seeded overlap keeps two tied neighbors after excluding its own position', () => {
  const run = compare({ points: sample(scene), pick: { pin: 6, k: 1 }, expected: [7, 8] });
  assert.deepEqual(run.map(r => r.strategy), ['auto', 'scan', 'grid', 'kd-tree']);
  assert.deepEqual(run.map(r => r.used), ['scan', 'scan', 'grid', 'kd-tree']);
  assert.ok(run.every(r => r.initial >= 0 && r.median >= 0 && r.batch >= 1));
});

test('an omitted tie or a different order blocks the timing table', () => {
  for (const expected of [[7], [8, 7], [6, 8]]) {
    assert.equal(compare({ points: sample(scene), pick: { pin: 6, k: 1 }, expected }), null);
  }
});

test('the same sample and query agree in every mode across distributions', () => {
  for (const distribution of ['uniform', 'clusters', 'line', 'stacks']) {
    const sampleScene = { ...scene, distribution, count: 1_000 };
    const points = sample(sampleScene);
    const pick = stroke('box', { x: 380, y: 186 })({ x: 420, y: 214 });
    const expected = points.flatMap(({ x, y }, i) => x >= 380 && x <= 420 && y >= 186 && y <= 214 ? [i] : []);
    const rows = compare({ points, pick, expected });
    assert.equal(rows.length, 4);
    if (distribution === 'uniform') assert.equal(rows[0].used, 'grid');
    if (distribution === 'line') assert.equal(rows[0].used, 'kd-tree');
  }
});

test('a circle and a triangle use the exact points in the live chart and include boundary marks', () => {
  const center = { x: 0, y: 0 }, edge = { x: 3, y: 4 }, corner = { x: 0, y: 4 };
  const points = [center, edge, corner, { x: -5, y: 0 }, { x: 4, y: 4 }];
  const radius = stroke('radius', center)(edge);
  assert.equal(compare({ points, pick: radius, expected: [0, 1, 2, 3] }).length, 4);
  const draw = stroke('lasso', center);
  assert.deepEqual(outline(draw(edge)).lasso, [center, edge, center]);
  assert.equal(compare({ points, pick: draw(corner), expected: [0, 1, 2] }).length, 4);
});

test('a long lasso always includes its start and live endpoint and fits the public limit', () => {
  const origin = { x: 0, y: 0 };
  const draw = stroke('lasso', origin);
  for (let i = 1; i <= 2048; i++) {
    const end = { x: 4 * i, y: i % 3 };
    const region = draw(end);
    assert.equal(region.path[0], origin);
    assert.equal(region.path.at(-1), end);
    assert.ok(region.path.length <= 512);
    assert.equal(draw({ ...end }), region);
  }
});

test('only the captured pointer can draw, finish or cancel a region', t => {
  // Two device types can each have a primary pointer. A stray move would
  // leave a vertex in the lasso even after the pen returned to the canvas.
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  const captures = [], selections = [];
  const canvas = {
    closest: () => ({ addEventListener() {} }),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    setPointerCapture: id => captures.push(id),
  };
  gestures(canvas, {
    tool: () => 'lasso',
    preview() {},
    select: (point, region) => selections.push(region?.path ?? point),
  });
  const pen = { pointerId: 1, pointerType: 'pen', isPrimary: true, button: 0, clientX: 10, clientY: 10 };
  const mouse = { ...pen, pointerId: 2, pointerType: 'mouse', clientX: 90 };
  const touch = { ...pen, pointerId: 3, pointerType: 'touch', isPrimary: false };
  canvas.onpointerdown(pen);
  canvas.onpointerdown(mouse);
  assert.deepEqual(captures, [1]);
  canvas.onpointermove(mouse);
  canvas.onpointermove({ ...pen, clientX: 20 });
  canvas.onpointercancel(touch);
  canvas.onpointerup(mouse);
  assert.deepEqual(selections, []);
  canvas.onpointerup({ ...pen, clientY: 30 });
  assert.deepEqual(selections, [[{ x: 10, y: 10 }, { x: 20, y: 10 }, { x: 10, y: 30 }]]);

  for (const stop of ['onpointercancel', 'onlostpointercapture']) {
    canvas.onpointerdown(pen);
    canvas[stop](pen);
    canvas.onpointerup(pen);
  }
  assert.equal(selections.length, 1);
  canvas.onpointerdown(mouse);
  canvas.onpointerup(mouse);
  assert.deepEqual(selections[1], { x: 90, y: 10 });
});
