/**
 * SEAL — the definition frozen and named, the one step both builders take
 * (`./buildDashboard.ts`). Moved here from the builder unchanged.
 */
import { deepFreeze } from '../detach/index.js';
import { defRevision } from './revision.js';
import type { DashboardDef } from './types.js';

/**
 * THE MAP IS STILL — freeze the definition in place.
 *
 * The def is what could happen: declared once, read for the life of the
 * dashboard, written by nobody. `dashboard.def` is documented as frozen and it
 * was not — `def.meta.title = 'HIJACKED'` stuck. It is FROZEN rather than
 * copied on each read because it is read constantly (every fold, every lint,
 * every overview) and a copy per read would be the most expensive possible way
 * to say something that is true forever.
 *
 * TWO THINGS ARE DELIBERATELY LEFT ALONE, and both are the same reason:
 *
 *  - `deepFreeze` walks plain objects and arrays only, so an author's analysis
 *    functions and any live analysis module in `def.analyses` are untouched.
 *  - a table's `rows` and its inline `source.at` are BULK DATA THE AUTHOR
 *    STILL OWNS. The demo in this repo declares `data: { data: { rows } }` and
 *    goes on using that same array as its chart's local rows, writing a
 *    materialized `cluster_id` onto each — legitimate, and freezing it broke
 *    it. Nothing is lost by leaving it: every provider takes its own copy of
 *    the rows at build (memoryProvider clones each row), so writing to the
 *    author's array afterwards changes nothing the dashboard reads.
 *
 * Everything else under a table's declaration — its engine, key, layout,
 * column declarations — is frozen, and so is the `data` map itself, so no
 * table can be added, removed or re-pointed after the build.
 */
function freezeDefinition(def: DashboardDef): void {
  for (const decl of Object.values(def.data)) {
    for (const [key, value] of Object.entries(decl)) {
      if (key !== 'rows' && key !== 'source') deepFreeze(value);
    }
    Object.freeze(decl); // shallow ON PURPOSE: the payload doors above stay writable
  }
  Object.freeze(def.data); // …and `deepFreeze` below stops here, as its short-circuit promises
  deepFreeze(def);
}

/**
 * The def frozen, then named: the one step both builders take, so the revision
 * is computed over exactly the def the dashboard holds. Freezing first closes
 * the window an await opens (a source adapter's `open`, or any caller code that
 * runs while the async builder waits, could otherwise edit the def after it was
 * named). A def is frozen once it passes validation, so one whose revision is
 * then refused stays frozen: write the corrected def as a new object.
 */
export function sealDefinition(def: DashboardDef): string {
  freezeDefinition(def);
  return defRevision(def);
}
