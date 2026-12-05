/**
 * Behind the head the session reports each table whose past count it cannot
 * judge. Compare reason codes against core's vocabulary. A new code still
 * identifies an unjudged table, but cannot explain why to this screen.
 */
import { DATA_VERSION_REASONS } from 'vizfootprint/prose';
import { own } from './linkedView.js';
import type { NotJudgedReport, NotJudgedView, SessionViewState } from './types.js';

export function dataReasonOf(raw: unknown): NotJudgedReport['reason'] {
  return DATA_VERSION_REASONS.find(reason => reason === raw) ?? 'unstated';
}

export function guardReasonOf(raw: unknown): NotJudgedReport['reason'] | 'count-refused' {
  return raw === 'count-refused' ? raw : dataReasonOf(raw);
}

/** Keep the 4.0 known-reason projection and preserve wire order for readers of the full list. */
export function notJudgedOf(raw: unknown): Pick<SessionViewState, 'notJudged' | 'notJudgedReports'> {
  if (!Array.isArray(raw)) return {};
  const reports: NotJudgedReport[] = [];
  for (const entry of raw) {
    const table = own(entry, 'table');
    const code = own(entry, 'reason');
    if (typeof table !== 'string' || code === undefined) continue;
    reports.push({ table, reason: dataReasonOf(code) });
  }
  const known = reports.filter((entry): entry is NotJudgedView => entry.reason !== 'unstated');
  return {
    ...(known.length > 0 && { notJudged: known }),
    ...(reports.length !== known.length && { notJudgedReports: reports }),
  };
}
