/**
 * What the host offers, asked by `typeof` and never assumed. No adapter names
 * `window`: each reads the one global it needs from `globalThis`, so the same
 * code runs in a page, a worker and Node, and a test can stub the global.
 */
type AnyFunction = (...args: never[]) => unknown;

/** A global function, bound to `globalThis`, or `undefined` when this host has none. */
export function hostFunction<F extends AnyFunction>(name: string): F | undefined {
  const value = (globalThis as Record<string, unknown>)[name];
  return typeof value === 'function' ? ((value as AnyFunction).bind(globalThis) as F) : undefined;
}

/** A global object, or `undefined` when this host has none. */
export function hostObject(name: string): Record<string, unknown> | undefined {
  const value = (globalThis as Record<string, unknown>)[name];
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : undefined;
}

/** The clock deadlines are read against: `performance.now` where the host has it, else `Date.now`. */
export function defaultClock(): () => number {
  const performance = hostObject('performance');
  const now = performance?.['now'];
  if (typeof now === 'function') return () => (now as () => number).call(performance);
  return () => Date.now();
}

/** The options every adapter takes. */
export interface ClockOption {
  /** The clock deadlines are read against, in milliseconds. Default `performance.now`, else `Date.now`. */
  readonly now?: () => number;
}

/** The sentence an adapter throws when the host lacks what it needs. Asked at creation, so it is said once, by the caller. */
export function missing(adapter: string, needs: string, instead: string): TypeError {
  return new TypeError(`${adapter} needs ${needs}, which this host does not have; use ${instead} here.`);
}

/** A cancel that does its work once: cancelling twice, or after the slice ran, does nothing. */
export function once(cancel: () => void): { readonly cancel: () => void; readonly ran: () => boolean } {
  let live = true;
  return {
    cancel: () => {
      if (!live) return;
      live = false;
      cancel();
    },
    ran: () => {
      const was = live;
      live = false;
      return was;
    },
  };
}
