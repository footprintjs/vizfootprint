/**
 * SEAL — the definition frozen and named, the one step both builders take
 * (`./buildDashboard.ts`).
 */
import { isPlainContainer } from '../detach/index.js';
import { walkPlain, type Child } from '../detach/walkPlain.js';
import { definitionUnreadable, type ObserveNamedBytes } from '../name/index.js';
import { defRevision } from './revision.js';
import type { DashboardDef } from './types.js';
import { DashboardDefError } from './validate.js';

/** A step on the way to a value, linked to its parent: the path is spelled only when a refusal names it. */
interface Place {
  readonly parent: Place | undefined;
  readonly segment: string | number;
}

const ROOT: Place | undefined = undefined;
const at = (parent: Place | undefined, segment: string | number): Place => ({ parent, segment });
const pathOf = (place: Place | undefined): (string | number)[] => {
  const segments: (string | number)[] = [];
  for (let step = place; step !== undefined; step = step.parent) segments.push(step.segment);
  return segments.reverse();
};

/** Where the freeze is: the value it is reading or freezing, kept so a throw is refused naming it. */
interface Cursor {
  where: Place | undefined;
}

/** A key as a path step: an array's index as a number, a symbol as its description. */
const segmentOf = (container: object, key: string | symbol): string | number =>
  typeof key === 'symbol' ? String(key) : Array.isArray(container) && /^(0|[1-9][0-9]*)$/.test(key) ? Number(key) : key;

/**
 * `deepFreeze`'s law (`../detach/deepFreeze.ts`: plain objects and arrays only,
 * stopping at a frozen one), walked with an explicit stack, so a def as deep as
 * the canonical walk accepts (10,000 levels) is frozen without the call stack,
 * and with the cursor kept, so a trap or getter that throws is refused naming
 * where it is.
 */
function freezePlain(root: unknown, place: Place | undefined, cursor: Cursor, visited?: WeakSet<object>): void {
  walkPlain(root, place, {
    seal: true, visited, isContainer: isPlainContainer,
    onPath(where) { cursor.where = where; },
    children(value, where) {
      const children: Child<Place | undefined>[] = [];
      for (const key of Reflect.ownKeys(value)) {
        const child = at(where, segmentOf(value, key));
        cursor.where = child;
        children.push([value[key], child]);
      }
      // Read siblings in key order. The definition sealer visits the last collected value first.
      return children.reverse();
    },
  });
}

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
function freezeDefinition(def: DashboardDef, cursor: Cursor): void {
  // A host locator belongs to the named declaration. Even a shallow-frozen
  // locator can still have writable children. Inline row payloads remain caller-owned.
  const hostDeclarations = new WeakSet<object>();
  for (const [table, decl] of Object.entries(def.data)) {
    const declared = at(at(ROOT, 'data'), table);
    for (const [key, value] of Object.entries(decl)) {
      if (key === 'source' && value?.via === 'host') freezePlain(value, at(declared, key), cursor, hostDeclarations);
      else if (key !== 'rows' && key !== 'source') freezePlain(value, at(declared, key), cursor);
    }
    cursor.where = declared;
    Object.freeze(decl); // shallow ON PURPOSE: the payload doors above stay writable
  }
  cursor.where = at(ROOT, 'data');
  Object.freeze(def.data); // …and the walk below stops here, as deepFreeze's short-circuit promises
  for (const [name, resource] of Object.entries(def.resources ?? {})) {
    if (resource.via === 'host') freezePlain(resource, at(at(ROOT, 'resources'), name), cursor, hostDeclarations);
  }
  freezePlain(def, ROOT, cursor);
}

/**
 * The def named, then frozen: the one step both builders take, synchronously,
 * before anything is opened or awaited, so the revision is computed over
 * exactly the def the dashboard holds (between the two, no caller code runs but
 * the getters the walk has already read).
 *
 * The walk goes first, because it is the one reader that refuses every value
 * with no canonical text in words naming the path (a throwing getter, a proxy
 * whose trap throws, nesting past 10,000 levels…): a def it refuses is refused
 * before anything is frozen, so its sentence's advice can be followed on the
 * same object. A value the walk accepted whose freeze still throws (a proxy
 * whose `preventExtensions` trap throws, a getter that throws when read again)
 * is refused in the same words; that def may be partly frozen, so the
 * sentence says to pass a copy.
 */
export function sealDefinition(def: DashboardDef, observeBytes?: ObserveNamedBytes): string {
  const revision = defRevision(def, observeBytes);
  const cursor: Cursor = { where: ROOT };
  try {
    freezeDefinition(def, cursor);
  } catch (thrown) {
    throw new DashboardDefError([definitionUnreadable(pathOf(cursor.where), 'freezing it', thrown)]);
  }
  return revision;
}
