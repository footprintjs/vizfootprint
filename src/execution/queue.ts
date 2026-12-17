import { bound } from './policy.js';

export interface QueueOptions {
  readonly maxConcurrent?: number;
  readonly maxQueued?: number;
  readonly maxPendingBytes?: number;
  readonly timeoutMs?: number;
}

interface Ticket {
  start(): void;
  cancel(): void;
}

/** A transferable view consumes its entire backing buffer, even for a short subarray. */
export function transferBytes(transfer: readonly ArrayBuffer[] = []) {
  return transfer.reduce((total, buffer) => bound(total + buffer.byteLength), 0);
}

// A hook or worker constructor can synchronously cancel, resize a buffer or consume the deadline.
const checks = new WeakMap<AbortSignal, (transfer?: readonly ArrayBuffer[]) => void>();
export function checkDispatch(signal: AbortSignal, transfer?: readonly ArrayBuffer[]) {
  signal.throwIfAborted();
  checks.get(signal)?.(transfer);
}

/** Attempt every release once, even if a host-supplied adapter fails to shut down. */
export function closeAll<T>(items: Iterable<T>, close: (item: T) => void) {
  const errors: unknown[] = [];
  for (const item of new Set(items)) {
    try {
      close(item);
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length) throw errors[0];
}

/** Count an uncooperative adapter until it settles, even if the caller has already left. */
export function queue(options: QueueOptions) {
  const slots = bound(options.maxConcurrent ?? 1, 1);
  const backlog = bound(options.maxQueued ?? 8);
  const limit = bound(options.maxPendingBytes ?? 64 * 1024 * 1024);
  const timeout = bound(options.timeoutMs ?? 30_000, 1);
  if (timeout > 2_147_483_647) throw new RangeError('Execution timeout exceeds the timer limit');
  const waiting = new Set<Ticket>(),
    all = new Set<Ticket>();
  const keys = new Map<string, Ticket>();
  let closed = false,
    active = 0,
    pendingBytes = 0;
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
      run: (signal: AbortSignal) => Promise<T>,
    ) {
      if (closed) throw new Error('Executor closed');
      external?.throwIfAborted();
      if (bytes > limit) throw new RangeError('Job exceeds byte budget');
      if (key !== undefined) {
        const previous = keys.get(key);
        previous?.cancel();
        // Abort listeners run synchronously. They can dispose this queue, cancel this
        // replacement, or request yet another version of the same plot.
        if (closed) throw new Error('Executor closed');
        external?.throwIfAborted();
        if (keys.has(key) && keys.get(key) !== previous)
          throw Object.assign(new Error('Superseded'), { name: 'AbortError' });
      }
      if (pendingBytes + bytes > limit || (active >= slots && waiting.size >= backlog)) {
        throw new RangeError('Execution queue full');
      }
      return new Promise<T>((resolve, reject) => {
        const controller = new AbortController();
        const { signal } = controller;
        const abort = () => controller.abort(external!.reason);
        const expires = performance.now() + timeout;
        const expire = () => controller.abort(new Error('Execution deadline exceeded'));
        const timer = setTimeout(expire, timeout);
        // A synchronous job can finish before the event loop delivers its timer.
        function check(transfer?: readonly ArrayBuffer[]) {
          if (performance.now() >= expires) expire();
          signal.throwIfAborted();
          if (transfer && transferBytes(transfer) > bytes)
            throw new RangeError('Transfer exceeds admitted byte budget');
        }

        function release() {
          pendingBytes -= bytes;
          all.delete(ticket);
          checks.delete(signal);
          if (key !== undefined && keys.get(key) === ticket) keys.delete(key);
          external?.removeEventListener('abort', abort);
          clearTimeout(timer);
        }

        const ticket: Ticket = {
          cancel: () => controller.abort(),
          async start() {
            waiting.delete(ticket);
            active++;
            try {
              check();
              const result = await run(signal);
              check();
              resolve(result);
            } catch (error) {
              reject(error);
            } finally {
              active--;
              release();
              if (!closed) waiting.values().next().value?.start();
            }
          },
        };
        all.add(ticket);
        checks.set(signal, check);
        pendingBytes += bytes;
        if (key !== undefined) keys.set(key, ticket);
        signal.addEventListener(
          'abort',
          () => {
            reject(signal.reason);
            if (waiting.delete(ticket)) release();
          },
          { once: true },
        );
        external?.addEventListener('abort', abort, { once: true });
        if (active < slots) ticket.start();
        else waiting.add(ticket);
      });
    },
  };
}
