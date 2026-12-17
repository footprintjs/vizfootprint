import { bound, timerLimit, transferBytes } from './limits.js';

export interface QueueOptions {
  /** Concurrent worker, sliced and injected adapter jobs. Default 1. */
  readonly maxConcurrent?: number;
  /** Waiting jobs, excluding running work. Default 32. Set to zero to refuse any wait. */
  readonly maxQueued?: number;
  /** Sum of reserved input bytes. Default 64 MiB. Excludes snapshots, results and runtime overhead. */
  readonly maxPendingBytes?: number;
  /** Per-job deadline in milliseconds, including queue time. Default 30,000. */
  readonly timeoutMs?: number;
}

type Check = (transfer?: readonly ArrayBuffer[]) => void;

interface Ticket {
  readonly bytes: number;
  ready(): boolean;
  start(): void;
  cancel(): void;
}

// One running job and at most one waiting replacement per key. Reserve the larger
// input once. Even an uncooperative cancelled adapter keeps its slot until settled.
interface Channel {
  running?: Ticket;
  next?: Ticket;
}

export function queue(options: QueueOptions) {
  const slots = bound(options.maxConcurrent ?? 1, 1);
  const backlog = bound(options.maxQueued ?? 32);
  const limit = bound(options.maxPendingBytes ?? 64 * 1024 * 1024);
  const timeout = timerLimit(options.timeoutMs ?? 30_000);
  const waiting = new Set<Ticket>();
  const all = new Set<Ticket>();
  const keys = new Map<string, Channel>();
  let closed = false, active = 0, pendingBytes = 0;

  // The next job for a key inherits its waiting place and shares the larger
  // reservation. Check both limits before cancelling an accepted job.
  function chargeFor(channel: Channel, bytes: number, ready: boolean) {
    const reserved = Math.max(channel.running?.bytes ?? 0, channel.next?.bytes ?? 0);
    const charge = Math.max(0, bytes - reserved);
    const others = waiting.size - (channel.next ? 1 : 0);
    if (charge > limit - pendingBytes || (!ready && others >= backlog)) {
      throw new RangeError('Execution queue full');
    }
    return charge;
  }

  return {
    get pending() {
      return all.size;
    },
    close() {
      closed = true;
      for (const ticket of all) ticket.cancel();
    },
    schedule<T>(
      bytes: number,
      key: string | undefined,
      external: AbortSignal | undefined,
      immediate: boolean,
      run: (signal: AbortSignal, check: Check) => Promise<T>,
    ) {
      if (closed) throw new Error('Executor closed');
      external?.throwIfAborted();
      if (bytes > limit) throw new RangeError('Job exceeds byte budget');
      const channel: Channel = key === undefined ? {} : keys.get(key) ?? {};
      const ready = () => !channel.running && (immediate || active < slots);
      let charge = chargeFor(channel, bytes, ready());
      const previous = channel.next ?? channel.running;
      if (previous) {
        previous.cancel();
        // Abort listeners can close the queue, supersede us or consume capacity.
        if (closed) throw new Error('Executor closed');
        external?.throwIfAborted();
        if (channel.next) throw Object.assign(new Error('Superseded'), { name: 'AbortError' });
        charge = chargeFor(channel, bytes, ready());
      }
      return new Promise<T>((resolve, reject) => {
        const controller = new AbortController();
        const { signal } = controller;
        const abort = () => controller.abort(external!.reason);
        const expires = performance.now() + timeout;
        const expire = () => controller.abort(new Error('Execution deadline exceeded'));
        const timer = setTimeout(expire, timeout);

        function check(transfer?: readonly ArrayBuffer[]) {
          if (performance.now() >= expires) expire();
          signal.throwIfAborted();
          if (transfer && transferBytes(transfer) > bytes)
            throw new RangeError('Transfer exceeds admitted byte budget');
        }

        function release() {
          if (channel.running === ticket) channel.running = undefined;
          else channel.next = undefined;
          const remaining = channel.running ?? channel.next;
          pendingBytes -= Math.max(0, bytes - (remaining?.bytes ?? 0));
          if (key !== undefined && !remaining) keys.delete(key);
          all.delete(ticket);
          external?.removeEventListener('abort', abort);
          clearTimeout(timer);
        }

        const ticket: Ticket = {
          bytes, ready,
          cancel: () => controller.abort(),
          async start() {
            waiting.delete(ticket);
            channel.next = undefined;
            channel.running = ticket;
            if (!immediate) active++;
            try {
              check();
              const result = await run(signal, check);
              check();
              resolve(result);
            } catch (error) {
              reject(error);
            } finally {
              if (!immediate) active--;
              release();
              if (!closed) for (const next of waiting) if (next.ready()) next.start();
            }
          },
        };
        all.add(ticket);
        pendingBytes += charge;
        if (key !== undefined) keys.set(key, channel);
        signal.addEventListener(
          'abort',
          () => {
            reject(signal.reason);
            if (waiting.delete(ticket)) release();
          },
          { once: true },
        );
        external?.addEventListener('abort', abort, { once: true });
        if (ready()) ticket.start();
        else {
          channel.next = ticket;
          waiting.add(ticket);
        }
      });
    },
  };
}
