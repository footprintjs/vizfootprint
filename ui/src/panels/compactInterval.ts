import { rangeWords } from 'vizfootprint/session';

/** Only remove the repeated date and zone on a pair of canonical UTC timestamps.
 * Keep other spellings, open ends and exclusive bounds in the log's own words. */
export function compactInterval(value: unknown): string | undefined {
  if (!Array.isArray(value) || value.length !== 2) return;
  const [a, b] = value;
  if (!utc(a) || !utc(b) || a.slice(0, 10) !== b.slice(0, 10)) return;
  const times = rangeWords([a, b], (end) => String(end).slice(11, -1).replace(/\.000$/, ''));
  return `${a.slice(0, 10)} ${times} UTC`;
}

function utc(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}
