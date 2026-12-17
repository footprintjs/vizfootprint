export function bound(n: number, min = 0): number {
  if (!Number.isSafeInteger(n) || n < min) throw new RangeError('Expected a safe execution limit');
  return n;
}

export function timerLimit(value: number) {
  if (bound(value, 1) > 2_147_483_647) throw new RangeError('Execution timeout exceeds the timer limit');
  return value;
}

/** A transferable view consumes its entire backing buffer, even for a short subarray. */
export function transferBytes(transfer: readonly ArrayBuffer[] = []) {
  return transfer.reduce((total, buffer) => bound(total + buffer.byteLength), 0);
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
