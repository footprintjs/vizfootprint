/** Every accepted timestamp keeps its original precision and zone. The
 * shared date reader treats a timestamp with no zone as UTC. */
export function instantDetail(key: string): string {
  return key.length === 10 || /(?:Z|[+-]\d\d:\d\d)$/.test(key) ? key : key + ' UTC';
}

/** Choose one UTC format for the ticks on the current view. At day scale
 * the dates suffice. At finer scales keep the date across midnight and
 * show seconds or milliseconds whenever a tick falls between minutes. */
export function dateTickLabel(epochs: readonly number[], loneTime = false): (at: number) => string {
  const sameDay = Math.floor(epochs[0]! / 86_400_000) === Math.floor(epochs[epochs.length - 1]! / 86_400_000);
  const detailed = loneTime || epochs.some((at, i) => i > 0 && at - epochs[i - 1]! < 86_400_000);
  const end = epochs.some(at => at % 1000) ? 23 : epochs.some(at => at % 60_000) ? 19 : 16;
  return at => {
    const iso = new Date(at).toISOString();
    if (!detailed) return iso.slice(0, 10);
    return (sameDay ? '' : iso.slice(5, 10) + ' ') + iso.slice(11, end) + 'Z';
  };
}
