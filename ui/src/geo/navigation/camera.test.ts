import { expect, it } from 'vitest';
import { emptyState } from '../../adapter/types.js';
import { fitCamera } from '../frame/camera.js';
import { mapCameraNote, readMapCamera } from './record.js';
import { startGesture } from './gesture.js';

it('refuses malformed, stale and out-of-range history without moving any other view', () => {
  const note = mapCameraNote('x', 'v', fitCamera);
  expect(note.words).toContain('Fit');
  expect(readMapCamera(emptyState(), 'x', 'v')).toEqual(fitCamera);
  const state = (camera: string) => ({ ...emptyState(), layouts: { 'map:x': { camera } } });
  expect(readMapCamera(state(note.value), 'x', 'v')).toEqual(fitCamera);
  for (const bad of [
    'null',
    '{',
    '[]',
    '["v",0.5,0.5,33]',
    '["v",null,0.5,4]',
    '["v",0.5,2,1]',
    '["u",0.5,0.5,1]',
  ]) {
    expect(readMapCamera(state(bad), 'x', 'v')).toBeUndefined();
  }
});
it('folds a two-finger pinch and continued one-finger drag into one camera', () => {
  const drag = startGesture(200, 100, fitCamera);
  drag.start(1, [50, 50]);
  drag.start(2, [150, 50]);
  drag.start(3, [75, 50]);
  expect(drag.move(3, [70, 50])).toBeUndefined();
  expect(drag.finish(3)).toBeUndefined();
  expect(drag.move(2, [151, 50])).toBeUndefined();
  drag.move(1, [0, 50]);
  drag.move(2, [200, 50]);
  expect(drag.finish(1)).toBeUndefined();
  drag.move(2, [190, 50]);
  expect(drag.finish(2)).toEqual({ moving: true, camera: { zoom: 2, x: 0.525, y: 0.5 } });
});
