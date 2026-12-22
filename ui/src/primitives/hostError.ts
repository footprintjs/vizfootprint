/** Hand an error to the host the platform's way: `reportError` (as an uncaught error would be), else `console.error`. */
export function toHost(error: unknown): void {
  const host = (globalThis as { reportError?: unknown }).reportError;
  if (typeof host === 'function') (host as (e: unknown) => void)(error);
  else console.error(error);
}
