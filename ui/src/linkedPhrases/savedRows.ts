/**
 * THE ROWS EACH CITED SELECTION HOLDS, asked of the session and kept for one
 * render tree — the host's half of a linked phrase. (The rows each cited STEP
 * selects are asked beside them, through the same source: `./momentRows.ts`.)
 *
 * The port is one method, the session's own read (`InteractionSession ·
 * savedRows`), so an in-process session IS a source with no adapter. A source
 * that throws answers a refusal in its words: a phrase then lights nothing and
 * says why, never a guess.
 *
 * WHEN TO ASK AGAIN is the host's to say (`when`): the rows move with the
 * cursor, the live selections, the saved store and the data. Answers from an
 * earlier `when` are dropped the moment it changes, so a phrase never lights or
 * counts rows from a position the reader has left.
 */
import { useEffect, useState } from 'react';
import type { MomentRowsResult, SavedRowsResult } from 'vizfootprint/session';
import type { SessionViewState } from '../adapter/types.js';
import type { HoverState } from '../charts/hover/index.js';
import type { DashboardHover, HoverPin } from './dashboardHover.js';
import { useDashboardHover, useDashboardPin } from './dashboardHover.js';
import type { CitedTarget } from './citedLinkProps.js';
import { useMomentRows, type MomentRows } from './momentRows.js';

/** Where a cited selection's or step's rows are read: an in-process session satisfies it as it is. */
export interface SavedRowsSource {
  savedRows(savedId: string): Promise<SavedRowsResult> | SavedRowsResult;
  /** The rows the selection in force at a commit picks (`InteractionSession · rowsAt`). Absent: a step phrase lights nothing, as before. */
  rowsAt?(commitId: string): Promise<MomentRowsResult> | MomentRowsResult;
  /** The bookmarks the source holds, so a bookmark phrase is read at the commit it names (`InteractionSession · bookmarks`). */
  bookmarks?(): readonly { readonly id: string; readonly commitId: string }[];
}

/** What a text needs to link its phrases to the charts: the dashboard's hover, its door, and each cited selection's rows. */
export interface PhraseLinking {
  readonly hover: HoverState;
  readonly setHover: (next: HoverState) => void;
  /** The dashboard's pin (`DashboardHover · pinned`), and its door: a press pins, a second press or Escape lets go. */
  readonly pinned: HoverPin | null;
  readonly setPin: (next: HoverPin | null) => void;
  /**
   * The session's answer for one saved selection, or `undefined` while it is being read — or no reader
   * at all (`undefined`) when the page reads no rows: its saved phrases then light nothing and are
   * words, never a phrase waiting for rows that will not come.
   */
  readonly rowsOf: ((savedId: string) => SavedRowsResult | undefined) | undefined;
  /**
   * The session's answer for one cited commit or bookmark (the rows the selection in force at that moment picks), or
   * `undefined` while it is being read. Absent when the page reads no moments (a source with no `rowsAt`): a step
   * phrase is then the click-to-seek link it always was and lights nothing.
   */
  readonly momentRowsOf?: (ref: CitedTarget) => MomentRows | undefined;
}

/**
 * WHEN a saved selection's rows are to be read again, from a session view's
 * state: the cursor, the live selections, the saved store and the tables (their
 * data) are what the rows move with — one key, compared as a string, so an idle
 * poll that rebuilds an equal state asks nothing.
 */
export function savedRowsWhen(state: SessionViewState): string {
  return JSON.stringify([state.cursor, state.selections, state.saved, state.tables]);
}

/** Ask the source for each id, again whenever `when` changes; `undefined` for an id not answered yet. */
export function useSavedRows(source: SavedRowsSource | undefined, savedIds: readonly string[], when: unknown): (savedId: string) => SavedRowsResult | undefined {
  const asked = [...new Set(savedIds)].sort().join('\u001f');
  const [answers, setAnswers] = useState<{ readonly for: unknown; readonly rows: ReadonlyMap<string, SavedRowsResult> }>({ for: undefined, rows: new Map() });
  useEffect(() => {
    setAnswers({ for: when, rows: new Map() });
    if (source === undefined || asked === '') return;
    let live = true;
    for (const id of asked.split('\u001f')) {
      void Promise.resolve()
        .then(() => source.savedRows(id))
        .catch((e: unknown): SavedRowsResult => ({ ok: false, savedId: id, reason: 'engine', rejected: e instanceof Error ? e.message : String(e) }))
        .then((answer) => {
          // `live` means this effect's reset to `when` already landed: the answers held are this `when`'s
          if (live) setAnswers((before) => ({ for: when, rows: new Map(before.rows).set(id, answer) }));
        });
    }
    return () => {
      live = false;
    };
  }, [source, asked, when]);
  // an answer is only ever read for the `when` it was asked at
  return (savedId) => (answers.for === when ? answers.rows.get(savedId) : undefined);
}

/**
 * The linking a host hands its texts: the ONE dashboard hover, the rows of
 * every saved selection the texts cite, read from `source` at `when`, and the
 * rows of every step they cite, read when a phrase first asks (`useMomentRows`).
 * With no `source` it reads nothing, and says so: `rowsOf` is `undefined`. A
 * source with no `rowsAt` reads no steps: `momentRowsOf` is absent.
 */
export function usePhraseLinking(hover: DashboardHover, source: SavedRowsSource | undefined, savedIds: readonly string[], when: unknown): PhraseLinking {
  const keys = useDashboardHover(hover);
  const pinned = useDashboardPin(hover);
  const rowsOf = useSavedRows(source, savedIds, when);
  const momentRowsOf = useMomentRows(source, when);
  return { hover: keys, setHover: hover.set, pinned, setPin: hover.pin, rowsOf: source === undefined ? undefined : rowsOf, ...(momentRowsOf === undefined ? {} : { momentRowsOf }) };
}
