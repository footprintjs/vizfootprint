import type { RestorableSaved } from '../../def/types.js';
import { COMMIT_ID_PREFIX, raiseMinted } from '../../def/recordIds.js';

/** Leave a safe successor number after every allocation admitted by this profile. */
export function validFloor(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < Number.MAX_SAFE_INTEGER;
}

export function canAllocate(floor: number): boolean {
  return validFloor(floor) && validFloor(floor + 1);
}

export function canReserveCommits(floor: number, pictures: readonly RestorableSaved[]): boolean {
  if (!validFloor(floor)) return false;
  const counter = { minted: floor };
  for (const picture of pictures) {
    if (!picture || typeof picture !== 'object') return false;
    const { from } = picture;
    if (from === undefined) continue;
    if (!Array.isArray(from) || !from.every(id => typeof id === 'string')) return false;
    raiseMinted(COMMIT_ID_PREFIX, from, counter);
    if (!validFloor(counter.minted)) return false;
  }
  return true;
}

/**
 * Bound a restore without guessing which rows native validation will skip.
 * Each admitted row either reserves its carried ID or mints one new ID.
 */
export function canRestoreRecordIds(prefix: string, floor: number, incoming: readonly { id?: string }[]): boolean {
  if (!validFloor(floor)) return false;
  const upper = { minted: floor };
  for (const record of incoming) {
    if (!record || typeof record !== 'object' || (record.id !== undefined && typeof record.id !== 'string')) return false;
    upper.minted += 1;
    if (record.id !== undefined) raiseMinted(prefix, [record.id], upper);
    if (!validFloor(upper.minted)) return false;
  }
  return true;
}
