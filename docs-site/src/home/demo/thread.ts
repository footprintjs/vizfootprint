/** The conversation is the record: one card per step, with the note that cites it. */
import type { CommitView, ProseRefView, SessionViewState } from 'vizfootprint/ui';
import type { Row, SplitBy } from './bars.ts';
import { FLOWN, SHARE, type ChartId } from './names.ts';

type Refs = readonly ProseRefView[];

/** What one step changed: how a chart is split, or which bars are picked on it. */
type Change =
  | { readonly on: ChartId; readonly split: SplitBy }
  | { readonly on: ChartId; readonly field: 'airline' | 'airport'; readonly picked: readonly string[]; readonly exclude: boolean };

export interface Step {
  readonly id: string;
  readonly by: 'agent' | 'user';
  readonly did: string;
  readonly change: Change;
  readonly note?: { readonly text: string; readonly refs: Refs };
}

/** Steps that write words down are told by the card they belong to, not by a card of their own. */
export const isWriting = ({ viewId }: CommitView) => viewId.startsWith('prose:') || viewId.startsWith('bookmark:');

const CHANNEL = 'encoding:';

function changeOf({ viewId, field, value }: CommitView): Change {
  if (viewId.startsWith(CHANNEL)) return { on: viewId.slice(CHANNEL.length) as ChartId, split: value as SplitBy };
  const set = value as { values?: readonly string[]; exclude?: boolean } | string | null;
  const picked = set === null ? [] : typeof set === 'string' ? [set] : (set.values ?? []);
  const exclude = typeof set === 'object' && set?.exclude === true;
  return { on: viewId as ChartId, field: field as 'airline' | 'airport', picked, exclude };
}

function words(change: Change): string {
  if ('split' in change) return change.split === 'airport' ? 'Split by airport' : 'Back to the total';
  if (change.picked.length === 0) return `Let go of the ${change.field}`;
  return `${change.exclude ? 'Left out' : 'Picked'} ${change.picked.join(' and ')}`;
}

/** The steps on the path in view, oldest first. */
export function stepsOf(state: SessionViewState, path: readonly string[]): Step[] {
  const commits = new Map(state.commits.map((commit) => [commit.id, commit]));
  const notes = new Map<string, Step['note']>();
  for (const { words: slots } of state.notebook ?? []) {
    for (const { slot, text, refs } of slots) {
      const cited = refs?.find(({ commit }) => commit !== undefined)?.commit;
      if (slot === 'caption' && cited) notes.set(cited, { text, refs: refs! });
    }
  }
  return path.flatMap((id) => {
    const commit = commits.get(id);
    if (!commit || isWriting(commit)) return [];
    const change = changeOf(commit);
    const note = notes.get(id);
    return [{ id, by: commit.actor === 'agent' ? 'agent' : 'user', did: words(change), change, ...(note && { note }) } satisfies Step];
  });
}

/** What the two charts showed right after a step, worked out from the steps alone. */
export interface Picture {
  readonly split: SplitBy;
  readonly picked: Partial<Readonly<Record<ChartId, Extract<Change, { field: string }>>>>;
  /** The rows a chart draws: every chart is filtered by the others, never by itself. */
  readonly keep: (chart: ChartId) => (row: Row) => boolean;
}

export function pictureAt(steps: readonly Step[], id: string): Picture {
  let split: SplitBy = 'airline';
  const picked: { -readonly [K in ChartId]?: Extract<Change, { field: string }> } = {};
  for (const { change } of steps.slice(0, steps.findIndex((step) => step.id === id) + 1)) {
    if ('split' in change) split = change.split;
    else if (change.picked.length) picked[change.on] = change;
    else delete picked[change.on];
  }
  const keep = (chart: ChartId) => (row: Row) => {
    const other = picked[chart === SHARE ? FLOWN : SHARE];
    return !other || other.picked.includes(row[other.field]) !== other.exclude;
  };
  return { split, picked, keep };
}
