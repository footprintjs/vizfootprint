/**
 * WHAT THE EDITOR KEEPS BESIDE EACH LINK of a draft: the stored ref it opened
 * from, and whether "check this number" is on. Pure; `NoteCell` holds the
 * state and the prose door owns every rule it asks (`vizfootprint/prose`:
 * the typed-link reader and writer, the digit rule, `claimAfterEdit`).
 *
 * The marks follow the draft's links through an edit by the known diff
 * shortcut: the links before and after that keep their place at the start
 * and at the end (the same words and the same target as typed) keep their
 * marks; the ones between
 * keep theirs by place when their number did not change, and start fresh
 * when it did. So typing inside a link's words keeps its check, and adding or
 * removing a link elsewhere moves nobody's check onto another link. One
 * change that reorders several links (a paste over them) matches the middle
 * by place, so a check can move with it; the box shows where it sits.
 *
 * `tables` is what the cell knows of the dashboard's tables at the cursor
 * (absent = not known). A check must name a table on a dashboard with
 * several, which a note cannot do yet: there a link offers no box unless the
 * check it opened with already names one.
 */
import { claimAfterEdit, unparseLinks, wordsNumber } from 'vizfootprint/prose';
import type { LinkBefore, MentionWorld, NoNumberReason, ParsedLinks, ProseClaim, ProseRef, TypedLink, TypedText } from 'vizfootprint/prose';
import type { ProseRefView } from '../adapter/types.js';
import { storedCheckFault } from './storedCheck.js';

/** One link's mark: the stored ref it opened from (absent for a link typed now) and whether its number is checked. */
export interface LinkMark {
  readonly from?: { readonly words: string; readonly ref: ProseRefView };
  readonly checked: boolean;
}

const FRESH: LinkMark = { checked: false };

/** A stored link the draft opened without: no typed name reaches its target here, so its words are plain words and a save leaves it off. */
export interface DroppedLink {
  readonly words: string;
  readonly ref: ProseRefView;
}

/**
 * A note opened for editing: its typed words, a mark per link, and the links it opened without (each named by the
 * cell before any save) — or the writer's sentence when it cannot open.
 */
export type OpenedDraft = { readonly ok: true; readonly typed: string; readonly marks: readonly LinkMark[]; readonly dropped: readonly DroppedLink[] } | { readonly ok: false; readonly sentence: string };

/** Open stored words for editing: each ref's mark remembers it, checked when it carries a check the door would keep. */
export function openDraft(text: string, refs: readonly ProseRefView[], world: MentionWorld, tables?: readonly string[]): OpenedDraft {
  const out = unparseLinks(text, refs, world);
  if (!out.ok) return out;
  const dropped = (out.dropped as readonly ProseRefView[]).map((ref): DroppedLink => ({ words: text.slice(ref.span[0], ref.span[1]), ref }));
  // the writer hands the refs back in the order it wrote them, which is the order the reader finds the links in: it leaves no other link
  const marks = (out.refs as readonly ProseRefView[]).map((ref): LinkMark => {
    const words = text.slice(ref.span[0], ref.span[1]);
    return { from: { words, ref }, checked: ref.claim !== undefined && storedCheckFault(ref, words, tables) === undefined };
  });
  return { ok: true, typed: out.typed, marks, dropped };
}

/** A link's identity for the diff: its target as typed and its words. */
const keysOf = ({ text, pieces }: TypedText): string[] => pieces.map((p) => `${p.mention}\u0000${text.slice(p.span[0], p.span[1])}`);

/** The marks of `before`'s links, carried to `after`'s links (see the head of this file). */
export function followMarks(before: TypedText, marks: readonly LinkMark[], after: TypedText): LinkMark[] {
  const was = keysOf(before);
  const now = keysOf(after);
  let head = 0;
  while (head < was.length && head < now.length && was[head] === now[head]) head++;
  let tail = 0;
  while (tail < was.length - head && tail < now.length - head && was[was.length - 1 - tail] === now[now.length - 1 - tail]) tail++;
  const between = now.length - head - tail;
  const middle = was.length - head - tail === between ? marks.slice(head, head + between) : Array.from({ length: between }, () => FRESH);
  return [...marks.slice(0, head), ...middle, ...marks.slice(marks.length - tail)];
}

/**
 * What "check this number" is for one link: a toggle with the number it would
 * claim (and the table, when the check names one), or nothing, with why when
 * the words hold digits (`tables`: the dashboard has several tables and the
 * check would name none).
 */
export type NumberOffer =
  | { readonly kind: 'toggle'; readonly value: number; readonly table?: string; readonly checked: boolean }
  | { readonly kind: 'none'; readonly reason?: Exclude<NoNumberReason, 'no-digits'> | 'tables' };

/** The stored link a claim follows from: a commit ref whose check the door would keep, or whose only fault is words that no longer state its value. */
function claimBefore(mark: LinkMark | undefined, tables: readonly string[] | undefined): LinkBefore | undefined {
  const from = mark?.from;
  const claim = from?.ref.claim;
  if (from === undefined || claim === undefined || from.ref.commit === undefined) return undefined;
  const fault = storedCheckFault(from.ref, from.words, tables);
  return fault === undefined || fault.kind === 'mismatch' ? { words: from.words, commit: from.ref.commit, claim } : undefined;
}

/**
 * The offer for one link. Only a link to a COMMIT may claim (the door refuses
 * a claim on a bookmark or a saved selection). A bare mention offers no new
 * check, because its only digits are the commit's id; it offers the toggle
 * only to take off a claim it already carried.
 */
export function offerFor(link: TypedLink, mark: LinkMark | undefined, tables?: readonly string[]): NumberOffer {
  const commit = link.ref?.commit;
  if (commit === undefined) return { kind: 'none' };
  const before = claimBefore(mark, tables);
  const claim = claimAfterEdit({ words: link.words, commit }, before);
  if (link.form === 'mention' && (claim === undefined || claim !== before?.claim)) return { kind: 'none' };
  if (claim?.table === undefined && tables !== undefined && tables.length > 1 && claim !== undefined) return { kind: 'none', reason: 'tables' };
  if (claim !== undefined) return { kind: 'toggle', value: claim.value, ...(claim.table !== undefined ? { table: claim.table } : {}), checked: mark?.checked === true };
  const number = wordsNumber(link.words);
  return 'reason' in number && number.reason !== 'no-digits' ? { kind: 'none', reason: number.reason } : { kind: 'none' };
}

const sameTarget = (a: ProseRef, b: ProseRef): boolean => a.commit === b.commit && a.bookmark === b.bookmark && a.saved === b.saved;

/**
 * The refs a save sends, one per link of the draft (every link resolved: the
 * cell refuses an unresolved one first). A link whose words and target are
 * those it opened with keeps its stored label; a checked offer carries the
 * claim `claimAfterEdit` gives.
 */
export function refsToSave(parsed: ParsedLinks, marks: readonly LinkMark[], tables?: readonly string[]): ProseRef[] {
  return parsed.links.map((link, index) => {
    const ref = link.ref!;
    const mark = marks[index];
    const from = mark?.from;
    const label = from !== undefined && from.words === link.words && sameTarget(from.ref, ref) ? from.ref.label : ref.label;
    const offer = offerFor(link, mark, tables);
    const claim: ProseClaim | undefined = offer.kind === 'toggle' && offer.checked ? claimAfterEdit({ words: link.words, commit: ref.commit! }, claimBefore(mark, tables)) : undefined;
    const { label: _resolved, ...target } = ref;
    return { ...target, ...(label !== undefined ? { label } : {}), ...(claim !== undefined ? { claim } : {}) };
  });
}
