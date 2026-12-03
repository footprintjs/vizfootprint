/** A row value as a number, or 0 — mirrors the apps' own coercion for unencodable cells. */
export function num(v: unknown): number {
  return typeof v === 'number' ? v : 0;
}

/** A bucket edge from a host row — numbers and ISO strings pass through, anything else is 0. */
export function edge(v: unknown): number | string {
  return typeof v === 'number' || typeof v === 'string' ? v : 0;
}
