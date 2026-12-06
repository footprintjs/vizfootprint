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
 */
import { useRef } from 'react';
import { hoverAttrs, hoverOn, hoverPort, markHover, useHoverVoice } from '../charts/hover/index.js';
import type { FocusHover, PointerHover, TableHover } from '../charts/hover/index.js';
import { phraseRows, pointedWords } from './phraseRows.js';
import type { PhraseLinking } from './savedRows.js';

/** What one linked phrase wears: the voice's handlers, the hover's look, and its words. */
export interface LinkedPhrase {
  readonly handlers: PointerHover & FocusHover;
  readonly 'data-hovered'?: 'all' | 'some';
  readonly 'aria-description'?: string;
}

/**
 * The text's voice: call once per render, before its phrases are drawn. Each
 * phrase is then asked by its key and the saved-selection id it cites; a
 * commit or bookmark phrase, one whose rows are not read yet, or a text with
 * no linking, answers `undefined` — its markup is the one it always had.
 */
export function useLinkedPhrases(linking: PhraseLinking | undefined): (key: string, savedId: string | undefined) => LinkedPhrase | undefined {
  // the rows each phrase drawn THIS render stands for, by the ids its mark speaks: the voice says one held
  // mark's ids, and every mark it can hold was drawn this render, so the lookup always answers
  const spoken = useRef(new Map<string, TableHover>());
  spoken.current = new Map();
  const hover = linking?.hover ?? null;
  const say = linking === undefined ? undefined : (ids: readonly string[] | null) => linking.setHover(ids === null ? null : spoken.current.get(keyOf(ids))!);
  const voice = useHoverVoice(say === undefined ? undefined : hoverPort(null, say));
  // the look reads the hover on ITS table: a phrase's rows there, its own or carried
  const look = hoverPort(hover?.ids ?? null);
  return (key, savedId) => {
    if (linking === undefined) return undefined;
    const rows = phraseRows(savedId, savedId === undefined ? undefined : linking.rowsOf(savedId));
    if (rows.kind === 'seek' || rows.kind === 'reading') return undefined;
    if (rows.kind === 'refused') return { handlers: {}, 'aria-description': rows.said };
    spoken.current.set(keyOf(rows.rows.ids), rows.rows);
    const h = markHover(look, hoverOn(rows.rows, hover?.table) ?? []);
    const said = [rows.said, pointedWords(h)].filter((w) => w !== undefined).join('; ');
    return { handlers: voice.both(markHover(undefined, rows.rows.ids), key), ...hoverAttrs(h), ...(said === '' ? {} : { 'aria-description': said }) };
  };
}

const keyOf = (ids: readonly string[]): string => ids.join('\u001f');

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
