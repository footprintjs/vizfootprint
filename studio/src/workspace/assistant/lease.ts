import type { WorkspaceLease } from './types.js';

/** One failed check permanently retires the proposal, even if the same values return. */
export function guard(signal: AbortSignal, check: () => boolean): WorkspaceLease {
  let valid = true;
  function current() {
    if (!valid || signal.aborted) return false;
    valid = false;
    try {
      // Host readers can switch the active sheet synchronously.
      valid = check() && !signal.aborted;
    } catch {
      return false;
    }
    return valid;
  }
  return {
    signal, current,
    commit(effect) {
      if (!current()) return false;
      effect();
      return true;
    },
  };
}
