import { travelPositionKey } from '../../travelPosition.js';
import type { LiveSession } from '../state.js';
import type { TravelRecord } from './facts.js';
import { extentsHere } from '../read/extent.js';

/**
 * Every input one position's derived answers depend on, as one key
 * (`../../travelPosition.ts`). The extents are not a function of the cursor
 * alone: the same commit reads with no extents as the head and with its
 * stamp behind it. They add nothing the key lacks, though: a cursor turns
 * from the head into a commit behind it, or back, only through a door that
 * rebuilds the fold (a seek, a discard, a path switch, a new path), and every
 * rebuild moves `writes` (`rebuildFold`); an act moves the cursor itself.
 * That is why a mutant that drops them from the key survives.
 */
export function positionKey(session: LiveSession, extents = extentsHere(session)): string {
  return travelPositionKey({
    cursor: session._cursor,
    extents,
    links: session.activeLinkCommits.values(),
    live: session.activeFilterCommits.entries(),
    cleared: [...session.clearedFilters].map(([from, rec]) => [from, rec.landedBy] as const),
    versions: versionsNow(session),
    writes: session.travelWrites,
  });
}

/** Write one {@link TravelRecord}, and count the write — a position's kept travel is keyed by the count ({@link travelledSets}). */
export function noteTravel(session: LiveSession, commitId: string, record: TravelRecord): void {
  session.travelledByCommit.set(commitId, record);
  session.travelWrites += 1;
}

/** Every declared table's data version now — `null` for one with no source (inline rows never move). The stamp a {@link TravelRecord} is folded at. */
export function versionsNow(session: LiveSession): Readonly<Record<string, string | null>> {
  return Object.fromEntries(session.runtime.tables.map((t) => [t, session.sourceVersion(t)] as const));
}
