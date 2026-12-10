/**
 * THE ROWS EACH CITED STEP SELECTS, asked of the session and kept for one
 * render tree — the host's half of a linked step phrase.
 *
 * A commit is a moment, and the selections in force there pick rows exactly as
 * a saved selection's conditions do: the session reads them with the same read
 * (`InteractionSession · rowsAt`). A bookmark names a moment, so it is read at
 * its commit, found in the source's own bookmarks (`SavedRowsSource ·
 * bookmarks`). An in-process session is such a source with no adapter. A
 * source that throws answers a refusal in its words.
 *
 * WHEN TO ASK: a step is asked the first time a drawn phrase asks for it, once
 * per commit for each `when` the host says (the key the saved rows are asked
 * at: `savedRowsWhen`) — never per pointer move, and a host lists nothing: the
 * words that cite a step are what ask for it. The per-view words read the
 * windows at the cursor, which move with it and the live selections, so an answer is
 * kept only for the source and `when` it was read at. Answers from an earlier
 * `when` are never read.
 *
 * A BOOKMARK IS LOOKED UP EACH TIME. Which commit a bookmark names is read from
 * the source's list on every ask, never kept: a bookmark made, restored or
 * forgotten moves no `when`, so a kept lookup would go on saying what the list
 * no longer says. Only the commit's rows are kept, by commit.
 */
import { useEffect, useRef, useState } from 'react';
import type { MomentRowsResult } from 'vizfootprint/session';
import type { CitedTarget } from './citedLinkProps.js';
import type { SavedRowsSource } from './savedRows.js';

/**
 * What the rows of a cited moment are: the session's answer for its commit, or,
 * for a bookmark, why its moment is not known — the source holds no such
 * bookmark (`not-held`), or it lists no bookmarks at all (`not-read`).
 */
export type MomentRows = MomentRowsResult | { readonly ok: false; readonly bookmarkId: string; readonly reason: 'not-held' | 'not-read'; readonly rejected: string };

/** One round of asks: for one source at one `when`, the commits asked so far. */
interface Round {
  readonly source: SavedRowsSource;
  readonly when: unknown;
  readonly asked: Set<string>;
}

/** The answers held: the session's, by commit, for one source at one `when`. */
interface Answers {
  readonly source: SavedRowsSource | undefined;
  readonly when: unknown;
  readonly rows: ReadonlyMap<string, MomentRowsResult>;
}

const NONE: Answers = { source: undefined, when: {}, rows: new Map() };

/**
 * A reader of the rows of each cited commit and bookmark, asked again whenever
 * `when` changes — or `undefined` when the source reads no moments (it has no
 * `rowsAt`): a step phrase then lights nothing, as before. The reader answers
 * `undefined` for a moment not answered yet, and asks for it.
 */
export function useMomentRows(source: SavedRowsSource | undefined, when: unknown): ((ref: CitedTarget) => MomentRows | undefined) | undefined {
  const [answers, setAnswers] = useState<Answers>(NONE);
  const round = useRef<Round | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  if (source?.rowsAt === undefined) return undefined;
  const rowsAt = source.rowsAt.bind(source);
  /** This source and `when`'s round, begun the first time a phrase asks. */
  const current = (): Round => {
    const r = round.current;
    if (r !== null && r.source === source && r.when === when) return r;
    return (round.current = { source, when, asked: new Set() });
  };
  // an answer is only ever read for the source and `when` it was asked at
  const held = answers.source === source && answers.when === when ? answers.rows : undefined;
  const read = (commit: string): MomentRowsResult | undefined => {
    const mine = current();
    if (!mine.asked.has(commit)) {
      mine.asked.add(commit);
      void Promise.resolve()
        .then(() => rowsAt(commit))
        .catch((e: unknown): MomentRowsResult => ({ ok: false, commitId: commit, reason: 'engine', rejected: e instanceof Error ? e.message : String(e) }))
        .then((answer) => {
          // only this round's answers are kept: a new `when` or source began another
          if (!mounted.current || round.current !== mine) return;
          setAnswers((before) => ({ source, when, rows: new Map(before.source === source && before.when === when ? before.rows : []).set(commit, answer) }));
        });
    }
    return held?.get(commit);
  };
  return (ref) => {
    if (ref.commit !== undefined) return read(ref.commit);
    const id = ref.bookmark!;
    if (source.bookmarks === undefined) return { ok: false, bookmarkId: id, reason: 'not-read', rejected: `this page reads no bookmarks, so the step bookmark "${id}" names is not known` };
    const commit = source.bookmarks().find((b) => b.id === id)?.commitId;
    return commit === undefined ? { ok: false, bookmarkId: id, reason: 'not-held', rejected: `no bookmark "${id}" is held` } : read(commit);
  };
}
