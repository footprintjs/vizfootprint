import { isDeepStrictEqual } from 'node:util';
import { institutions } from '../geo/institutions.mjs';
import { records } from '../geo/records.mjs';

const byName = new Map(records.map(row => [row.name, row]));
async function checked(db, area, signal) {
  if (db?.engine !== 'wasm') throw Error('Directory engine unavailable');
  const rows = await db.details(area);
  signal.throwIfAborted();
  const names = area === undefined ? Object.values(institutions).flat() : institutions[area];
  if (rows.length !== names.length || rows.some((row, i) => !isDeepStrictEqual(row, byName.get(names[i])))) {
    throw Error('Directory and snapshot disagree');
  }
  return rows;
}

// The browser has a local snapshot. Independently confirm each membership and
// count through VizFootprint before exposing the directory to a live turn.
export async function confirmDirectory(db, context, signal) {
  const rows = await checked(db, undefined, signal);
  const groups = Map.groupBy(rows, row => row.area);
  if (groups.size !== context.bars.length ||
      rows.length !== context.total || context.bars.some(({ area, count }) => {
        const group = groups.get(area);
        return group?.length !== count || group.some(({ name }, i) => name !== institutions[area][i]);
      })) throw Error('Directory and chart disagree');
  const known = rows.filter(row => row.address).length;
  context.directoryEvidence = {
    source: 'Ministry directory, October 2026', engine: 'DuckDB-WASM',
    withEmirate: context.mapped, withoutEmirate: context.unspecified,
    addressShown: known, noAddressShown: rows.length - known,
    withBranchNotes: rows.filter(row => row.branches).length,
  };
  // Names, addresses and branch text are only sent when the model requests them.
  delete context.selectedInstitutions;
}

export async function lookup(db, { area, search, details } = {}, signal) {
  if (area !== undefined && !Object.hasOwn(institutions, area)) throw RangeError('Unknown area');
  if (search !== undefined && (typeof search !== 'string' || search.length > 120)) throw RangeError('Invalid search');
  const rows = await checked(db, area, signal);
  const term = search?.trim().toLowerCase();
  const matches = term ? rows.filter(({ name, arabic }) =>
    [name, arabic].some(value => value?.toLowerCase().includes(term))) : rows;
  const limit = details === true ? 12 : 96;
  return {
    count: matches.length, omitted: Math.max(0, matches.length - limit),
    listings: matches.slice(0, limit).map(row => details === true ? row : { name: row.name, area: row.area }),
  };
}

// Link by the dashboard's validated category, never by a word inside a name.
// A truncated or unrelated result cannot identify a set of marks.
export function withBarEvidence(result, bars) {
  const areas = [...new Set(result.listings.map(row => row.area))];
  if (result.omitted || !areas.length || areas.length > 2) return result;
  const keys = areas.map(area => bars.filter(row => row.area === area));
  if (keys.some(group => group.length !== 1)) return result;
  return { ...result, linkedBars: keys.map(([{ bar, count }]) => ({ bar, count })) };
}
