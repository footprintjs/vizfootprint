import { buildDashboardAsync } from 'vizfootprint/def';
import { institutions } from '../geo/institutions.mjs';
import { records } from '../geo/records.mjs';

const identity = ['name', 'area'];
const fields = [...identity, 'region', 'arabic', 'address', 'branches'];
const sizes = new Map(Object.entries(institutions).map(([area, names]) => [area, names.length]));

// The published emirate filters determine order and membership, even for a
// campus name that mentions a different emirate. Never infer a missing field.
function directoryRows() {
  const byName = new Map(records.map(row => [row.name, row]));
  if (byName.size !== records.length) throw new Error('Duplicate institution record');
  const rows = Object.entries(institutions).flatMap(([area, names]) => names.map(name => {
    const row = byName.get(name);
    if (!row || row.area !== area) throw new Error('Institution records disagree with the directory');
    byName.delete(name);
    return row;
  }));
  if (byName.size) throw new Error('Unmatched institution record');
  return rows;
}

export async function openDirectory(engine = 'wasm') {
  if (engine !== 'wasm' && engine !== 'memory') throw new RangeError('Unsupported directory engine');
  const rows = directoryRows();
  const dashboard = await buildDashboardAsync({
    data: { institutions: { rows, engine } },
    actors: { directory: { actor: 'agent', label: 'Institution directory' } },
  });
  // Viz can fall back to memory if DuckDB cannot start. Do not silently
  // describe a memory read as a SQL result or a failed load as zero listings.
  if (dashboard.engines.institutions !== engine || dashboard.notes.length) {
    await dashboard.close();
    throw new Error('The requested institution directory engine is unavailable');
  }
  let closed = false;
  async function read(area, columns) {
    if (closed) throw new Error('Institution directory closed');
    const expected = area === undefined ? rows.length : sizes.get(area);
    if (expected === undefined) throw new RangeError('Unknown institution area');
    // A query-local selection keeps concurrent turns and conversations independent.
    const session = dashboard.createSession();
    if (area !== undefined) {
      const result = await session.dispatch({
        verb: 'select', viewId: 'directory', field: 'area', value: area,
        cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'Look up institutions by area' },
      });
      if (!result.ok) throw new Error('Institution area selection refused');
    }
    const result = await session.viewQuery({ table: 'institutions', columns, limit: rows.length });
    if (closed) throw new Error('Institution directory closed');
    if (!result.ok || result.notJudged || result.rows.length !== result.count || result.count !== expected ||
        (area !== undefined && result.rows.some(row => row.area !== area))) {
      throw new Error('Could not verify the full institution directory result');
    }
    return result.rows.map(row => Object.fromEntries(columns.map(key => [key, row[key]])));
  }
  return {
    engine: dashboard.engines.institutions,
    list: area => read(area, identity),
    details: area => read(area, fields),
    close() {
      closed = true;
      return dashboard.close();
    },
  };
}
