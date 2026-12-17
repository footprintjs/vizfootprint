// Test-only checkpoint inside an actual shipped worker operation. Keep the bytes,
// geometry, dispatch and calculation unchanged. Never use this worker for timings.
import '/dist/execution/browser/thread.js';

const compute = globalThis.onmessage;
globalThis.onmessage = event => {
  const { xy } = event.data.input;
  const length = xy.length;
  let reads = 0;
  Object.defineProperty(xy, 'length', {
    get() {
      // The projection loop checks length while traversing its input.
      if (++reads === length / 4) {
        const gate = new Int32Array(new SharedArrayBuffer(4));
        postMessage({ reads, gate });
        if (Atomics.wait(gate, 0, 0, 10000) === 'timed-out') throw Error('Checkpoint expired');
      }
      return length;
    },
  });
  return compute(event);
};
