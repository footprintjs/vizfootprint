import { DEFAULT_ENGINE_THRESHOLDS } from '../chooseEngine.js';
import { invalid, textId } from '../profile/validate.js';
import { checked, checkScope, MAX_REGION_GROUPS, snapshot } from './check.js';
import type { RegionAdapter, RegionQuery } from './types.js';

/** A lazy reader of authorized, immutable records. Duplicates from overlapping tiles count once. */
export function memoryRegionAdapter(
  scope: RegionQuery,
  read: () => Iterable<Readonly<Record<string, unknown>>>,
  maxRows = DEFAULT_ENGINE_THRESHOLDS.maxMemoryRows,
): RegionAdapter {
  const query = snapshot(scope);
  if (!Number.isSafeInteger(maxRows) || maxRows < 0) invalid('Expected a finite row budget');
  return {
    count(request, signal) {
      checkScope(request, query);
      signal?.throwIfAborted();
      const records = new Map<string, string | null>();
      const totals = new Map<string, number>();
      let unlocated = 0,
        scanned = 0;
      for (const row of read()) {
        signal?.throwIfAborted();
        if (++scanned > maxRows) invalid('Region scan exceeded its row budget');
        const id: unknown = Object.getOwnPropertyDescriptor(row, query.key)?.value;
        const region: unknown = Object.getOwnPropertyDescriptor(row, query.field)?.value;
        textId(id, 'record key');
        if (region !== null) textId(region, 'region or null');
        if (records.has(id)) {
          if (records.get(id) !== region) invalid('A record belongs to conflicting regions');
          continue;
        }
        records.set(id, region);
        if (region === null) unlocated++;
        else totals.set(region, (totals.get(region) ?? 0) + 1);
        if (totals.size > MAX_REGION_GROUPS) invalid('Too many regions');
      }
      return checked(
        {
          query,
          complete: true,
          total: records.size,
          unlocated,
          data: Array.from(totals, ([region, value]) => ({ region, value })),
        },
        query,
      );
    },
  };
}
