import type { ExecutionAdapter } from './types.js';

export const inline: ExecutionAdapter = {
  async run(job) {
    return job.compute(job.input);
  },
};

/** A scheduler supplies the pause. A generator supplies bounded units of work. */
export function sliced(
  pause: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 0)),
): ExecutionAdapter {
  return {
    async run(job, signal) {
      if (!job.steps) throw new TypeError('Sliced execution requires steps');
      const iterator = job.steps(job.input);
      try {
        for (;;) {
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
