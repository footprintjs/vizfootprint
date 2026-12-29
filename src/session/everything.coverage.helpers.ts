/**
 * EVERYTHING A SESSION HOLDS, AS PLAIN DATA: the public reads, and every field of the session and of its dashboard,
 * walked. For a test that says "nothing changed": a field that is added later is walked too, with no edit here.
 * A test helper: no package door hands it out.
 */
import type { InteractionSession } from './index.js';

/** What a read may fill at any time, and what the page handed in: neither says that anything happened. */
const NOT_STATE: ReadonlySet<string> = new Set(['travelMemo', 'effectiveMemo', 'fitsMemo', 'def']);

function plain(value: unknown, seen: Set<object>): unknown {
  if (typeof value === 'function') return '[a function]';
  if (typeof value !== 'object' || value === null) return value;
  if (seen.has(value)) return '[seen]';
  seen.add(value);
  if (value instanceof Map) return [...value].map(([key, held]) => [plain(key, seen), plain(held, seen)]);
  if (value instanceof Set) return [...value].map((held) => plain(held, seen));
  if (Array.isArray(value)) return value.map((held) => plain(held, seen));
  return Object.fromEntries(Object.entries(value).filter(([name]) => !NOT_STATE.has(name)).map(([name, held]) => [name, plain(held, seen)]));
}

export function everythingOf(session: InteractionSession): unknown {
  const publicReads = {
    commits: session.commits('anywhere'), gaps: session.gaps(), cursor: session.cursor(), head: session.head, revision: session.revision,
    paths: session.paths({ includeArchived: true }), bookmarks: session.bookmarks(), ledger: session.ledger(),
  };
  return structuredClone({ publicReads: plain(publicReads, new Set()), fields: plain(session, new Set()) });
}
