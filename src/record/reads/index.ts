import { ANNOTATION_VIEW_PREFIX, CHART_VIEW_PREFIX, ENCODING_VIEW_PREFIX, LINK_VIEW_PREFIX, PROSE_VIEW_PREFIX, familyOf, isClearAll } from '../../branches/fold.js';
import type { CommitRecord } from '../../log/index.js';
import type { Calculation } from '../calculation.js';
import { readCalculation } from './calculation.js';
import { readAxes, readChart, readLink } from './design.js';
import { readPick } from './pick.js';
import type { Used } from './used.js';
import { followStep, readWords } from './words.js';

const READERS: readonly (readonly [prefix: string, read: (used: Used, commit: CommitRecord) => void])[] = [
  [ENCODING_VIEW_PREFIX, readAxes],
  [LINK_VIEW_PREFIX, readLink],
  [PROSE_VIEW_PREFIX, readWords],
  [CHART_VIEW_PREFIX, readChart],
];

/**
 * What a step used, by what it is. An arrangement of the screen and a clear of every pick use nothing. A note uses the step it is about,
 * where it is about one: `isStep` says whether a name is a commit of the log, because a note may be about a chart or a column too.
 */
export function readStep(used: Used, commit: CommitRecord, calculation: Calculation | undefined, isStep: (name: string) => boolean): void {
  if (calculation !== undefined) return readCalculation(used, calculation);
  if (commit.viewId.startsWith(ANNOTATION_VIEW_PREFIX)) return isStep(commit.field) ? followStep(used, commit.field) : undefined;
  const reader = READERS.find(([prefix]) => commit.viewId.startsWith(prefix))?.[1];
  if (reader !== undefined) return reader(used, commit);
  if (familyOf(commit) === 'interaction' && !isClearAll(commit)) readPick(used, commit);
}
