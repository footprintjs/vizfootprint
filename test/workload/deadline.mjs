// All parts of a split test share one absolute, monotonic deadline.
export function workloadDeadline(milliseconds) {
  const end = performance.now() + milliseconds;
  const controller = new AbortController();
  const { signal } = controller;
  const expire = () => controller.abort(new Error(`Workload exceeded its ${milliseconds} ms deadline`));
  const timer = setTimeout(expire, milliseconds);

  function remaining() {
    const left = end - performance.now();
    if (left <= 0) expire();
    signal.throwIfAborted();
    return Math.ceil(left);
  }

  async function run(start) {
    remaining(); // Check before calling the work, even when the timer has not had an event-loop turn.
    let onAbort;
    try {
      const value = await new Promise((resolve, reject) => {
        onAbort = () => reject(signal.reason);
        signal.addEventListener('abort', onAbort, { once: true });
        Promise.resolve(start()).then(resolve, reject);
      });
      remaining(); // A late result cannot resume a loop of dependent work.
      return value;
    } catch (error) {
      controller.abort(error);
      throw error;
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  }

  return { remaining, run, signal, dispose: () => clearTimeout(timer) };
}
