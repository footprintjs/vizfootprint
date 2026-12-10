/**
 * The words a panel prints for a commit — read from the ONE owner below the
 * React packages (`vizfootprint/session` · `commitWords`, `src/session/orderedHistory/sentence/`),
 * so the commit log, the selection chips and the history reader's sentence can
 * never say one commit two ways.
 */
import { commitValueWords, commitWords as libraryCommitWords, formatPValue, isSelfDescribingKind, type WordsOptions } from 'vizfootprint/session';
import type { CommitView } from '../adapter/types.js';

/**
 * Do this kind's plain words already NAME the columns they speak about? True
 * for the two-column kinds (a cell, a neighbourhood). Asked by BOTH panels that
 * render a value — the commit log and the selection chips.
 */
export function isSelfDescribing(kind: CommitView['kind']): boolean {
  return isSelfDescribingKind(kind);
}

/**
 * A ledger row's p in words — the library's one formatter, so a p below 0.0001
 * reads as the bound "p < 0.0001" and never as "0.0000".
 */
export function pValueWords(p: number): string {
  return formatPValue(p);
}

/**
 * A compact, safe rendering of a commit's DATA value (never a raw dump): an
 * interval reads "100 – 150" (half-open: "at least 150"), a cell "price 100 –
 * 150 and category = Formal", a match "in {A, B}", a cleared one "(cleared)".
 */
export function formatCommitValue(c: Pick<CommitView, 'kind' | 'value' | 'fields'>): string {
  return commitValueWords(c);
}

/**
 * The words of one commit as its chip in the commit log reads them — the same
 * words the history reader's sentence says. With the host's `labels` (the
 * library's one shape, `WordsOptions`), a commit made on a labelled view names
 * it after its words: `price = at least 150 on "Sales by month"`. A clear of
 * several selections in one commit says how many and which ("cleared 3
 * selections: price, region, date"), from the same owner.
 */
export function commitWords(c: Pick<CommitView, 'viewId' | 'kind' | 'field' | 'value' | 'fields' | 'clears'>, labels?: WordsOptions['labels']): string {
  return labels === undefined ? libraryCommitWords(c) : libraryCommitWords(c, undefined, { labels });
}
