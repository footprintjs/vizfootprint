import { ENCODING_VIEW_PREFIX, changesOf } from '../../branches/fold.js';
import type { FoldEntry, LinkValue } from '../../branches/types.js';
import type { CommitRecord } from '../../log/index.js';
import { analyzeSpecShape } from '../../renderer/specShapeGate.js';
import { chartNotHere } from '../unknown.js';
import type { Used } from './used.js';

/** WHAT A CHANGE OF THE DASHBOARD NAMES: an axis, a link or an assistant's chart uses each column it names, and its table, where steps made them. */

/** The axes that a commit changes. It never takes one away: an axis that goes back to what it was is a change of its own. */
export function readAxes(used: Used, commit: CommitRecord): void {
  const viewId = commit.viewId.slice(ENCODING_VIEW_PREFIX.length);
  if (!used.dashboard.holds(viewId)) return used.open(chartNotHere(viewId), 'silent'); // then nobody can say which table its column is on
  const axes = changesOf(commit) as readonly (readonly [key: string, axis: Extract<FoldEntry, { readonly kind: 'encoding' }>])[];
  for (const [, { field }] of axes) used.required(used.dashboard.tableAt(viewId), field);
}

/** A link names columns where it carries a pick from one column to another. Its door does not ask whether they exist, so nothing is said of one that nobody has. */
export function readLink(used: Used, { value }: CommitRecord): void {
  if (value === null) return;
  const { source, target, mapping = [] } = value as LinkValue;
  for (const [viewId, end] of [[source, 'from'], [target, 'to']] as const) {
    if (!used.dashboard.holds(viewId)) used.open(chartNotHere(viewId), mapping.length > 0 ? 'silent' : undefined);
    else for (const carried of mapping) used.column(used.dashboard.tableAt(viewId), carried[end]);
  }
}

/** The chart that an assistant proposed, from the picture its commit carries. The commit of its claim carries none. */
export function readChart(used: Used, { value }: CommitRecord): void {
  for (const name of analyzeSpecShape(pictureIn(value)).encodedFields) used.required(used.dashboard.defaultTable, name);
}

function pictureIn(value: unknown): unknown {
  if (typeof value !== 'string') return undefined;
  try {
    return (JSON.parse(value) as { readonly spec?: unknown } | null)?.spec;
  } catch {
    return undefined;
  }
}
