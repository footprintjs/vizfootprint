/**
 * ONE TEXT'S PHRASES, LINKED — the hover owner's voice and look, applied to
 * words.
 *
 * A text is one voice (`useHoverVoice`), exactly as a chart is: its phrases
 * are its marks, each known by its key, each standing for the rows its saved
 * selection holds. So every rule of the hover owner holds here unchanged:
 *  - the pointer entering a phrase, or keyboard focus landing on it, sets the
 *    dashboard's hover to its rows; leaving or blurring says what still has the
 *    pointer or focus in this text, else `null`; a phrase that stops being drawn,
 *    or a text that unmounts, takes back a hover it left standing;
 *  - a TOUCH pointer says nothing, and nor does the focus its tap lands, so a
 *    tap on a phrase seeks (or applies) and never also hovers;
 *  - a phrase is marked when the hover holds any of its rows ON THE HOVER'S
 *    TABLE (its own, or the rows a relation carried there), `all` only when
 *    every one of them is (`markHover`, `hoverAttrs`).
 * What a phrase sets is its rows WITH their table (`TableHover`): the voice
 * speaks a mark's ids, and the text hands the dashboard the table and the
 * carried rows those ids came with. Hover is never recorded: nothing here
 * reaches the session.
 *
 * The words go in the phrase's `aria-description` — read when a reader reaches
 * the phrase, never announced on a pointer move, and focus never moves.
 *
 * A PRESS PINS (`LinkedPhrase.pin`, for a phrase whose press does nothing else —
 * a story's cited selection; a note's phrase presses to apply and takes no pin):
 * hover cannot happen on touch, and a keyboard user may want the lighting to
 * stay while they look. Pressing (a tap, a click, Enter or Space on the button)
 * PINS the phrase's rows on the dashboard's hover (`DashboardHover · pin`, the
 * one owner of the pin and the transient hover): a chart's or a phrase's hover
 * shows over the pin while it lasts, and when it ends the pinned rows return.
 * Only this text lets its pin go: pressing it again, Escape on it, the phrase
 * no longer drawn (a seek), or the text unmounting; one whose rows change keeps
 * the new rows lit. `aria-pressed` is read from the dashboard's pin, so it is
 * true exactly while this phrase's rows are pinned — another text pinning
 * makes it false. Still never recorded. A host whose texts stand for a moment
 * (a story's section while it is the active beat) says whether the text's
 * moment is the current one with `active`: when it goes from true to false,
 * the text lets its pin go and its voice forgets the pointer and the focus it
 * holds (`HoverVoice · forget`) — a phrase that keeps focus after its moment
 * ended (the click that pinned it left it there) is not lit again when later
 * rows arrive; only a fresh enter or focus lights it. Becoming active does
 * nothing, so a focus a Tab just put on the next moment's phrase, or a pointer
 * resting there, stays lit. The take-back is the text's own: a hover a chart
 * put on the dashboard since this text spoke is left alone.
 *
 * WHILE ITS ROWS ARE READ AGAIN (the cursor moved, so the session is asked
 * again) a phrase is still drawn: it answers `reading`, with no press, and it
 * lights nothing — the rows of the moment left are not the rows of this one,
 * so they are never shown as current. A host keeps the same element on screen
 * (focus stays where it was). Its handlers keep the pointer and focus it holds
 * (`HoverVoice · pending`), so when the rows arrive while the reader is still
 * on it, they are lit. A page that reads no rows at all (`rowsOf` absent)
 * draws a saved phrase as the words it always was: nothing is ever read. A pin on it is taken off the charts for the read
 * but stays this phrase's (`aria-pressed` stays true): when the new rows
 * arrive they are pinned in its place. Another text pinning meanwhile wins.
 */
import { useEffect, useRef } from 'react';
import { hoverAttrs, hoverPort, markHover, useHoverVoice } from '../charts/hover/index.js';
import type { FocusHover, PointerHover, TableHover } from '../charts/hover/index.js';
import { phraseMark, phraseRows, pointedWords } from './phraseRows.js';
import type { PhraseLinking } from './savedRows.js';
import type { SavedRowsResult } from 'vizfootprint/session';
import type { CitedTarget } from './citedLinkProps.js';
import type { MomentRows } from './momentRows.js';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';

/** What one linked phrase wears: the voice's handlers, the hover's look, and its words. */
export interface LinkedPhrase {
  readonly handlers: PointerHover & FocusHover;
  readonly 'data-hovered'?: 'all' | 'some';
  readonly 'aria-description'?: string;
  /** The press that pins its rows lit, for a button whose press does nothing else (absent when it lights nothing). */
  readonly pin?: PhrasePin;
  /** Its rows are being read again: it lights nothing and a press does nothing until they arrive (`pin.aria-pressed` still tells the truth). */
  readonly reading?: true;
}

/** What a host may say about one text's moment. */
export interface LinkedPhrasesOptions {
  /**
   * Whether the text's moment is the current one — a story's section while it is the active beat.
   * When it goes from `true` to `false` the text lets its pin go and its voice forgets the pointer and
   * focus it holds. Becoming active, or staying so, does nothing. Absent: always active.
   */
  readonly active?: boolean;
}

/** A press that does nothing: the rows it would pin are being read. */
const NOTHING = (): void => {};

/** A toggle button's half of the pin (WAI-ARIA button pattern, `aria-pressed`): press toggles, Escape lets go. */
export interface PhrasePin {
  readonly 'aria-pressed': boolean;
  readonly onClick: () => void;
  readonly onKeyDown: (e: { readonly key: string }) => void;
}

/** What this text pinned: its phrase's key, the rows, and the dashboard's door it pinned them through. */
interface Mine {
  readonly key: string;
  rows: TableHover;
  readonly setPin: PhraseLinking['setPin'];
  /** Its rows are being read again: the pin is off the charts until they arrive. */
  waiting?: true;
}

/**
 * The text's voice: call once per render, before its phrases are drawn. Each
 * phrase is then asked by its key and what it cites: a saved-selection id, or
 * the ref itself (`{ saved }`, `{ commit }`, `{ bookmark }`). A commit or
 * bookmark phrase lights the rows its moment selects, and its press stays the
 * host's seek (only `pin` is a press of this voice). A text with no linking, a
 * saved phrase on a page that reads no rows (`rowsOf` absent), a step phrase
 * on a page that reads no moments (`momentRowsOf` absent), or a ref that cites
 * nothing, answers `undefined` — its markup is the one it always had; one
 * whose rows are being read answers `reading`.
 */
export function useLinkedPhrases(linking: PhraseLinking | undefined, options: LinkedPhrasesOptions = {}): (key: string, cites: string | CitedTarget | undefined) => LinkedPhrase | undefined {
  // the rows each phrase drawn THIS render stands for, by the ids its mark speaks: the voice says one held
  // mark's ids, and every mark it can hold was drawn this render, so the lookup always answers
  const spoken = useRef(new Map<string, TableHover>());
  spoken.current = new Map();
  // the phrases drawn this render, by key → their rows: a pinned phrase is re-read against it after the render
  const drawn = useRef(new Map<string, TableHover>());
  drawn.current = new Map();
  // the phrases drawn this render whose rows are being read again: still on the page, so a pin on one stands
  const waiting = useRef(new Set<string>());
  waiting.current = new Set();
  // this text's own identity on the dashboard's pin, and what it pinned (the pin itself lives on the dashboard)
  const owner = useRef({});
  const mine = useRef<Mine | null>(null);
  const latest = useRef(linking);
  latest.current = linking;
  // the hover this text's voice last set on the dashboard (`null`: none, or taken back)
  const said = useRef<TableHover | null>(null);
  const ours = (pinned: PhraseLinking['pinned'] | undefined): boolean => pinned?.owner === owner.current;
  useIsomorphicLayoutEffect(() => {
    const was = mine.current;
    if (was === null) return;
    // another text pinned since, or the pin was let go: nothing of ours stands (while ours waits, the pin is off by our own hand)
    const pinned = latest.current?.pinned;
    if (latest.current !== undefined && !ours(pinned) && !(was.waiting === true && pinned === null)) {
      mine.current = null;
      return;
    }
    const now = drawn.current.get(was.key);
    if (now === undefined) {
      if (!waiting.current.has(was.key)) {
        mine.current = null;
        was.setPin(null);
      } else if (was.waiting === undefined) {
        // drawn, its rows being read: off the charts until they arrive, still this phrase's
        was.waiting = true;
        was.setPin(null);
      }
    } else if (was.waiting === true || JSON.stringify(now) !== JSON.stringify(was.rows)) {
      delete was.waiting;
      was.rows = now;
      was.setPin({ owner: owner.current, key: was.key, rows: now });
    }
  });
  // the text's moment ENDED (`active` went from true to false): let the pin go, and forget the pointer and
  // focus the voice holds — rows that arrive later light only on a fresh enter or focus. Becoming active
  // does nothing: a focus a Tab just put here, or a pointer resting here, is the reader's now. A hover
  // this text set is taken back only while it still stands (the dashboard's hover is what it said); one a
  // chart put there since is not this text's to clear. (This runs before the voice re-reads what it drew,
  // which is declared below.)
  const wasActive = useRef(options.active ?? true);
  useIsomorphicLayoutEffect(() => {
    const active = options.active ?? true;
    const ended = wasActive.current && !active;
    wasActive.current = active;
    if (!ended) return;
    voice.forget(JSON.stringify(latest.current?.hover ?? null) === JSON.stringify(said.current));
    const was = mine.current;
    mine.current = null;
    if (was !== null && (latest.current === undefined || ours(latest.current.pinned))) was.setPin(null);
  });
  useEffect(
    () => () => {
      const was = mine.current;
      mine.current = null;
      if (was !== null && (latest.current === undefined || ours(latest.current.pinned))) was.setPin(null);
    },
    [],
  );
  const hover = linking?.hover ?? null;
  const say =
    linking === undefined
      ? undefined
      : (ids: readonly string[] | null) => {
          said.current = ids === null ? null : spoken.current.get(keyOf(ids))!;
          linking.setHover(said.current);
        };
  const voice = useHoverVoice(say === undefined ? undefined : hoverPort(null, say));
  return (key, cites) => {
    if (linking === undefined) return undefined;
    const answer = answerFor(linking, typeof cites === 'string' ? { saved: cites } : cites);
    // a page that reads no rows (`rowsOf` absent) or no moments (`momentRowsOf` absent): the phrase is what it always was
    if (answer === NOT_READ) return undefined;
    const rows = phraseRows(cites, answer);
    if (rows.kind === 'seek') return undefined;
    if (rows.kind === 'reading') {
      waiting.current.add(key);
      // its handlers keep the pointer and focus it holds, saying nothing: when the rows arrive the voice says them
      return { handlers: voice.pending(key), reading: true, pin: { 'aria-pressed': mine.current?.key === key, onClick: NOTHING, onKeyDown: NOTHING } };
    }
    if (rows.kind === 'refused') return { handlers: {}, 'aria-description': rows.said };
    spoken.current.set(keyOf(rows.rows.ids), rows.rows);
    drawn.current.set(key, rows.rows);
    // the look reads the hover on ITS table: a phrase's rows there, its own or carried
    const h = phraseMark(rows.rows, hover);
    const said = [rows.said, pointedWords(h)].filter((w) => w !== undefined).join('; ');
    // pinned on the dashboard by this phrase, or this phrase's pin waiting for these rows (pinned again just after this render)
    const pressed = (ours(linking.pinned) && linking.pinned!.key === key) || (mine.current?.waiting === true && mine.current.key === key);
    const letGo = (): void => {
      mine.current = null;
      linking.setPin(null);
    };
    const press = (): void => {
      if (pressed) return letGo();
      mine.current = { key, rows: rows.rows, setPin: linking.setPin };
      linking.setPin({ owner: owner.current, key, rows: rows.rows });
    };
    const onKeyDown = (e: { readonly key: string }): void => {
      if (e.key === 'Escape' && pressed) letGo();
    };
    return {
      handlers: voice.both(markHover(undefined, rows.rows.ids), key),
      ...hoverAttrs(h),
      ...(said === '' ? {} : { 'aria-description': said }),
      pin: { 'aria-pressed': pressed, onClick: press, onKeyDown },
    };
  };
}

const keyOf = (ids: readonly string[]): string => ids.join('\u001f');

/** The page reads nothing for this phrase: no rows for a saved selection, no moments for a step. */
const NOT_READ = Symbol('not read');

/** The session's answer for what a phrase cites, `undefined` while it is read, or {@link NOT_READ}. */
function answerFor(linking: PhraseLinking, ref: CitedTarget | undefined): SavedRowsResult | MomentRows | undefined | typeof NOT_READ {
  if (ref?.saved !== undefined) return linking.rowsOf === undefined ? NOT_READ : linking.rowsOf(ref.saved);
  if (ref?.commit === undefined && ref?.bookmark === undefined) return undefined;
  return linking.momentRowsOf === undefined ? NOT_READ : linking.momentRowsOf(ref);
}

type Handlers = Readonly<Record<string, ((e: never) => void) | undefined>>;

/** Two handler sets on one element: each event calls both, the first set's first. */
export function bothHandlers<A extends object, B extends object>(a: A | undefined, b: B | undefined): A & B {
  const first = (a ?? {}) as Handlers;
  const second = (b ?? {}) as Handlers;
  const out: Record<string, ((e: never) => void) | undefined> = { ...first, ...second };
  for (const name of Object.keys(first)) {
    const one = first[name];
    const two = second[name];
    if (one !== undefined && two !== undefined)
      out[name] = (e: never) => {
        one(e);
        two(e);
      };
  }
  return out as A & B;
}
