/**
 * THE ONE READER of a prose record's refs off the wire.
 *
 * A ref is a span of a slot's text that points at ONE saved interaction — a
 * commit, a bookmark, or a saved picture, each by its id. The session judged it
 * at the describe door (`src/prose/README.md`); this reads what it landed and
 * judges NOTHING again: a row that is not a span plus exactly one target is
 * dropped, never invented, and nothing else is inspected.
 *
 * The CHECK the session serves on a ref (whether the record holds the number
 * the phrase states, `src/session/claims/README.md`) is carried as served and
 * never recomputed: a check whose `status` this build does not know is
 * dropped whole, so the screen says nothing about the record rather than
 * guess; a `reason` it does not know is dropped alone, so the ref still reads
 * "not checked".
 *
 * The two readers share one rule for the ref itself: `mapServedRefs` (a
 * slot at the cursor, carries the claim and the check) and `mapProseRefs` (a
 * stored commit's value for the story bridge, which never holds a check and
 * does not carry the claim).
 *
 * It lives in its own file because two consumers need it and a second copy is
 * the adapter's Law 3 in miniature: `sessionView` reads the refs the wire
 * serves for a slot AT THE CURSOR, and the story bridge reads the refs a
 * `describe` commit carried AT ITS OWN MOMENT. One rule, one implementation —
 * and a small module the story entry point can bundle without the adapter.
 */
import { CHECK_STATUSES, NOT_CHECKED_REASONS, isProseClaim } from 'vizfootprint/prose';
import type { ClaimCheckView, ProseRefView } from './types.js';

/** A ref's check as served: its known parts kept, nothing derived; undefined when there is none, or its status is not one this build knows. */
export function mapClaimCheck(raw: unknown): ClaimCheckView | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const x = raw as { status?: unknown; recorded?: unknown; at?: unknown; reason?: unknown };
  const status = CHECK_STATUSES.find((s) => s === x.status);
  if (status === undefined) return undefined;
  const reason = NOT_CHECKED_REASONS.find((r) => r === x.reason);
  return {
    status,
    ...(typeof x.recorded === 'number' && Number.isSafeInteger(x.recorded) && x.recorded >= 0 ? { recorded: x.recorded } : {}),
    ...(typeof x.at === 'string' ? { at: x.at } : {}),
    ...(reason !== undefined ? { reason } : {}),
    ...(status === 'not-checked' && x.reason !== undefined && reason === undefined && { reasonUnstated: true as const }),
  };
}

/** One ref as stored — a span plus exactly one target — or undefined for anything else. */
function storedRef(r: unknown): ProseRefView | undefined {
  const x = r as { span?: unknown; commit?: unknown; bookmark?: unknown; saved?: unknown; label?: unknown } | null;
  if (typeof x !== 'object' || x === null || !Array.isArray(x.span) || x.span.length !== 2 || !x.span.every((n) => typeof n === 'number')) return undefined;
  const commit = typeof x.commit === 'string' ? x.commit : undefined;
  const bookmark = typeof x.bookmark === 'string' ? x.bookmark : undefined;
  const saved = typeof x.saved === 'string' ? x.saved : undefined; // a saved selection by its id: a click applies its logic, never seeks
  if (Number(commit !== undefined) + Number(bookmark !== undefined) + Number(saved !== undefined) !== 1) return undefined;
  return { span: [x.span[0] as number, x.span[1] as number] as const, ...(commit !== undefined ? { commit } : {}), ...(bookmark !== undefined ? { bookmark } : {}), ...(saved !== undefined ? { saved } : {}), ...(typeof x.label === 'string' ? { label: x.label } : {}) };
}

/**
 * A record's refs AS STORED (a `describe` commit's value, read by the story
 * bridge) — a span plus exactly one target; anything else is dropped, never
 * invented. A check is never stored, so none is read here: one a hand-written
 * log carries is not the session's and is left behind.
 */
export function mapProseRefs(raw: unknown): ProseRefView[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    const ref = storedRef(r);
    return ref === undefined ? [] : [ref];
  });
}

/**
 * A slot's refs AS A READ SERVES THEM at the cursor: the stored refs, each
 * with its claim when it carries one of a claim's shape (so a person's edit
 * keeps it: `../notes/linkMarks.ts`), and the check the session derived for
 * it, when it served one. A stored value that is not a claim's shape is left
 * behind: the session serves it `not-checked`, and the door would refuse it.
 */
export function mapServedRefs(raw: unknown): ProseRefView[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    const ref = storedRef(r);
    if (ref === undefined) return [];
    const { claim: stored, check: served } = r as { claim?: unknown; check?: unknown };
    const check = mapClaimCheck(served);
    const claim = isProseClaim(stored) ? { measure: stored.measure, value: stored.value, ...(stored.table !== undefined ? { table: stored.table } : {}) } : undefined;
    return [{ ...ref, ...(claim !== undefined ? { claim } : {}), ...(check !== undefined ? { check } : {}) }];
  });
}

/** The names ONE read holds for the bookmarks and saved selections a ref may cite, by id. */
export interface CitedNames {
  readonly bookmarks: ReadonlyMap<string, string>;
  readonly saved: ReadonlyMap<string, string>;
}

/** The names a read's own lists hold: a bookmark by its label, a saved selection by its name (a bookmark with no id, on an older wire, names nothing). */
export function citedNamesOf(bookmarks: readonly { readonly id?: string; readonly label: string }[], saved: readonly { readonly id: string; readonly name: string }[]): CitedNames {
  return {
    bookmarks: new Map(bookmarks.flatMap((b) => (b.id === undefined ? [] : [[b.id, b.label] as const]))),
    saved: new Map(saved.map((p) => [p.id, p.name] as const)),
  };
}

/**
 * Each slot's refs with `named` — the name the SAME read holds now for the
 * bookmark or saved selection a ref cites — so a sentence about the link
 * names it as the reader knows it, never by its internal id. A join of two
 * lists of one read, judging nothing: a target the read does not hold, and a
 * commit ref, are left as they were.
 */
export function nameCitedTargets<T extends { readonly refs?: readonly ProseRefView[] }>(prose: readonly T[], names: CitedNames): readonly T[] {
  if (names.bookmarks.size === 0 && names.saved.size === 0) return prose;
  const nameOf = (r: ProseRefView): string | undefined => (r.bookmark !== undefined ? names.bookmarks.get(r.bookmark) : r.saved !== undefined ? names.saved.get(r.saved) : undefined);
  return prose.map((p) =>
    p.refs === undefined
      ? p
      : {
          ...p,
          refs: p.refs.map((r) => {
            const named = nameOf(r);
            return named === undefined ? r : { ...r, named };
          }),
        },
  );
}
