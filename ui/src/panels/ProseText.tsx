/**
 * `<ProseText>` — a slot's words with its REFS: a span of the text that points
 * at a saved interaction (a commit, a bookmark, or a saved selection). Each
 * cited phrase is its own link (`<PhraseLink>`, `./PhraseLink.tsx`): a click,
 * Enter or Space asks the host to act on it (`onSeek` / `onBookmark` /
 * `onSaved`); pointing at it only tells the host (`onPoint`) and never moves
 * the cursor; what the record says about it (the check the session served)
 * is written beside it in words. The component never talks to a session.
 *
 * A bookmark and a saved selection are named by their ID — `onBookmark` and `onSaved`
 * are handed that id, never a name — and the tooltip's words come from the
 * ref's own `label`: the name as it read when the link was made. So the id is
 * what the host is handed, and it is the host that resolves it (`applySaved`,
 * `seek`).
 *
 * SEEK-ONLY, AND MARKED AS SUCH: a commit or bookmark phrase carries
 * `data-vzf-seek`, the library's marker for "this control navigates, it never
 * acts". A surface that pauses acting (Present mode — see `VizCockpit`) leaves
 * marked controls alone, because going to a moment in the story is the whole
 * point of that mode. A saved-selection phrase APPLIES a selection, which is
 * an act, so it is deliberately unmarked.
 *
 * `markdown` turns on the two light marks a model actually writes. Marks and
 * ref spans are cut against ONE offset map, so a link INSIDE a pair of
 * asterisks still reads as bold and the asterisks still leave the screen; a
 * span always counts the characters exactly as the author wrote them, markers
 * and all. Off by default.
 */
import type { JSX } from 'react';
import type { ProseRefView } from '../adapter/types.js';
import { useLinkedPhrases } from '../linkedPhrases/useLinkedPhrases.js';
import type { PhraseLinking } from '../linkedPhrases/savedRows.js';
import { PhraseLink } from './PhraseLink.js';
import { phraseCheck } from './phraseCheck.js';
import { usePointedRef } from './pointedRef.js';
import { usePressAnswer } from './pressAnswer.js';

export interface ProseTextProps {
  readonly text: string;
  readonly refs?: readonly ProseRefView[];
  /** Words for a commit's anchor (e.g. the commit's label and intent), by id. */
  readonly describeCommit?: (commitId: string) => string | undefined;
  /**
   * A ref to a commit: go there. What the door answers is read back: `{ ok: false, sentence }` (the answer of
   * `view.seek`, `view.applySaved`) — or a door that throws — is shown beside the words until the next press.
   */
  readonly onSeek?: (commitId: string) => unknown;
  /** A ref to a saved selection, by its ID: APPLY the saved logic (an ordinary act) — never a seek. The host resolves the id. Its answer is read as `onSeek`'s. */
  readonly onSaved?: (savedId: string) => unknown;
  /** A ref to a bookmark, by its ID (`b1`, …) — never its name. The host resolves the id and goes to the moment. Its answer is read as `onSeek`'s. */
  readonly onBookmark?: (bookmarkId: string) => unknown;
  /**
   * The ONE ref this text points at, told on each change: the phrase under the pointer, else the focused one, else `null`
   * (`./pointedRef.ts`). Each `ProseText` reports its own phrases only. Never an act — the cursor does not move.
   */
  readonly onPoint?: (ref: ProseRefView | null) => void;
  /**
   * Link the phrases to the charts, both ways (`../linkedPhrases`): a phrase citing a saved selection lights its rows on
   * the dashboard's hover while pointed at or focused, and a phrase citing a commit or bookmark lights the rows the
   * selection in force at that moment picks (its press still seeks); each is marked when the hover holds any of its
   * rows. Absent = no phrase is linked, and the markup is the one it always had.
   */
  readonly linking?: PhraseLinking;
  /** The commit the cursor stands at, for a host that keeps words on screen while it moves: a commit phrase citing it is marked "here". */
  readonly cursor?: string | null;
  /** Read `**bold**` and `` `code` `` as formatting instead of literal characters. Off by default — nothing else is ever formatted. */
  readonly markdown?: boolean;
  readonly className?: string;
}

/** One run of the words as the reader sees them: as written, in bold, or as code. */
export interface Mark {
  readonly text: string;
  readonly kind: 'plain' | 'bold' | 'code';
}

/** A run of the ORIGINAL text — including `marker`, the `**` and `` ` `` characters themselves, which the reader never sees. */
export interface Run {
  readonly kind: Mark['kind'] | 'marker';
  /** Offsets into the original text: the same offsets a ref's span counts in. */
  readonly from: number;
  readonly to: number;
}

/**
 * The only two marks this renderer knows: `` `code` `` and `**bold**`.
 * LEFTMOST wins — whichever opens first claims its run; neither nests inside
 * the other, and an unmatched marker is just a character. `**` must hug its
 * words, so `2 ** 3 and 4 ** 5` stays arithmetic. The ONE-character bold is
 * tried FIRST, or `**5** cases and **9** more` would close on the last marker
 * and swallow the sentence between them. `***triple***` is not a form we know:
 * it reads as bold with the odd asterisks left on screen.
 */
const MARKS = /`([^`\n]+)`|\*\*([^\s*]|[^\s*][^\n]*?[^\s*])\*\*/g;

/** Every run of the text in order, with the offsets it occupies — the ONE map that marks and ref spans are both cut against. */
export function runs(text: string): readonly Run[] {
  const out: Run[] = [];
  let at = 0;
  for (const m of text.matchAll(MARKS)) {
    if (m.index > at) out.push({ kind: 'plain', from: at, to: m.index });
    const width = m[1] !== undefined ? 1 : 2; // one backtick, or two asterisks
    const end = m.index + m[0].length;
    out.push({ kind: 'marker', from: m.index, to: m.index + width });
    out.push({ kind: m[1] !== undefined ? 'code' : 'bold', from: m.index + width, to: end - width });
    out.push({ kind: 'marker', from: end - width, to: end });
    at = end;
  }
  if (at < text.length) out.push({ kind: 'plain', from: at, to: text.length });
  return out;
}

/** One stretch of the text as the reader sees it: the runs it covers, with the marker characters dropped. */
function cut(text: string, map: readonly Run[], from: number, to: number): readonly Mark[] {
  const out: Mark[] = [];
  for (const run of map) {
    if (run.kind === 'marker') continue;
    const a = Math.max(run.from, from);
    const b = Math.min(run.to, to);
    if (a < b) out.push({ text: text.slice(a, b), kind: run.kind });
  }
  return out;
}

/** The whole text cut into its marks — what a reader sees when nothing else claims the words. */
export function marks(text: string): readonly Mark[] {
  return marksBetween(text, 0, text.length);
}

/**
 * The marks of one stretch `[from, to)` of the text, cut against the WHOLE text's map — so a ref's span inside a pair
 * of asterisks still reads as bold, and the asterisks still leave the screen. For a host that draws its own pieces
 * of a text (`pieces`) and keeps the same marks this renderer draws.
 */
export function marksBetween(text: string, from: number, to: number): readonly Mark[] {
  return cut(text, runs(text), from, to);
}

/** The text cut into plain and referenced pieces, in order, with the offsets each covers; overlapping or out-of-range refs are skipped, never guessed. */
export function pieces(text: string, refs: readonly ProseRefView[] = []): readonly { readonly text: string; readonly ref?: ProseRefView; readonly index: number; readonly from: number; readonly to: number }[] {
  const sorted = [...refs].map((ref, index) => ({ ref, index })).filter(({ ref }) => ref.span[0] >= 0 && ref.span[0] < ref.span[1] && ref.span[1] <= text.length).sort((a, b) => a.ref.span[0] - b.ref.span[0]);
  const out: { text: string; ref?: ProseRefView; index: number; from: number; to: number }[] = [];
  let at = 0;
  for (const { ref, index } of sorted) {
    if (ref.span[0] < at) continue; // overlaps the previous ref — skipped
    if (ref.span[0] > at) out.push({ text: text.slice(at, ref.span[0]), index: -1, from: at, to: ref.span[0] });
    out.push({ text: text.slice(ref.span[0], ref.span[1]), ref, index, from: ref.span[0], to: ref.span[1] });
    at = ref.span[1];
  }
  if (at < text.length) out.push({ text: text.slice(at), index: -1, from: at, to: text.length });
  return out;
}

export function ProseText({ text, refs = [], describeCommit, onSeek, onBookmark, onSaved, onPoint, linking, cursor, markdown = false, className }: ProseTextProps): JSX.Element {
  const map = markdown ? runs(text) : null;
  const cutPieces = pieces(text, refs);
  // the phrases that are controls, by their ref's index: only they can be pointed at
  const linked = new Map<number, ProseRefView>();
  for (const piece of cutPieces) if (piece.ref !== undefined && phraseCheck(piece.ref).linked) linked.set(piece.index, piece.ref);
  const handlersFor = usePointedRef(linked, onPoint);
  const linkedPhrase = useLinkedPhrases(linking); // the text's one hover voice, asked before its phrases are drawn
  // a press the host's door refused says why, beside the words, until the next press
  const answer = usePressAnswer();
  const seek = answer.hear(onSeek);
  const bookmark = answer.hear(onBookmark);
  const saved = answer.hear(onSaved);
  /** The words of one piece: cut by the marks when the caller asked for them, the characters themselves when it did not. */
  const marked = (from: number, to: number): JSX.Element | string =>
    map === null ? (
      text.slice(from, to)
    ) : (
      <>
        {cut(text, map, from, to).map((mark, i) => (mark.kind === 'plain' ? <span key={i}>{mark.text}</span> : mark.kind === 'bold' ? <strong key={i}>{mark.text}</strong> : <code key={i}>{mark.text}</code>))}
      </>
    );
  return (
    <span className={`vzf-prosetext${className ? ' ' + className : ''}`} data-vzf="prose-text">
      {cutPieces.map((piece, i) =>
        piece.ref === undefined ? (
          <span key={i}>{marked(piece.from, piece.to)}</span>
        ) : (
          <PhraseLink key={i} cited={piece.ref} words={map === null ? piece.text : cut(text, map, piece.from, piece.to).map((mark) => mark.text).join('')} cursor={cursor} describeCommit={describeCommit} onSeek={seek} onBookmark={bookmark} onSaved={saved} pointing={linked.has(piece.index) ? handlersFor(piece.index) : undefined} linked={linked.has(piece.index) ? linkedPhrase(String(piece.index), piece.ref) : undefined}>
            {marked(piece.from, piece.to)}
          </PhraseLink>
        ),
      )}
      {refs.length === 0 ? null : (
        // there, empty, from the first draw whenever a phrase can be pressed: a live region inserted WITH its words is not announced
        <span className="vzf-press-refusal" data-vzf="press-refusal" role="status">
          {answer.said === null ? null : ` ${answer.said}`}
        </span>
      )}
    </span>
  );
}
