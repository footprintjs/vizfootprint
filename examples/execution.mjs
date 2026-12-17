// @example Pick tied marks with the plain JavaScript execution queue
import assert from 'node:assert/strict';
import { createExecution } from 'vizfootprint/execution';

const routes = [];
const executor = createExecution({ onRoute: (place) => routes.push(place) });
try {
  const { preparePointIndex } = await import('vizfootprint/execution/points');
  const points = [
    { x: 1, y: 4 },
    { x: 5, y: 4 },
    { x: 8, y: 9 },
  ];
  const index = await preparePointIndex(points, { executor, key: 'plot' });
  assert.deepEqual(index.nearest({ x: 3, y: 4 }), [0, 1]);
  assert.deepEqual(routes, ['inline']);
} finally {
  executor.close();
}
