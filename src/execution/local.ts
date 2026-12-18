import type { ExecutionAdapter } from './types.js';

export const inline: ExecutionAdapter = {
  async run(job) {
    return job.compute(job.input);
  },
};

// Scheduler continuations can outrun timers. The queue clock below remains authoritative.
function yieldTask(): Promise<void> {
  const { scheduler } = globalThis as { scheduler?: { yield?: () => Promise<void> } };
  if (scheduler?.yield) return scheduler.yield();
  return new Promise((resolve) => {
    if (typeof MessageChannel === 'undefined') {
      setTimeout(resolve, 0);
      return;
    }
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      port2.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

/** A scheduler supplies the pause. A generator supplies bounded units of work. */
export function sliced(
  pause: () => Promise<void> = yieldTask,
): ExecutionAdapter {
  return {
    async run(job, signal, check) {
      if (!job.steps) throw new TypeError('Sliced execution requires steps');
      const iterator = job.steps(job.input);
      try {
        for (;;) {
          check?.();
          signal.throwIfAborted();
          const step = iterator.next();
          if (step.done) return step.value;
          await pause();
        }
      } finally {
        iterator.return(undefined as never);
      }
    },
  };
}
