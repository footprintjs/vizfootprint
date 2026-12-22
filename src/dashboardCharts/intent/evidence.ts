import type { FitColumn } from '../../encoding/whatFits.js';
import { GROUP_LIMIT } from '../limits.js';
import type { ChartSubject, Plan } from './plans.js';

const CATEGORY_LIMIT = 24;
const names = (columns: readonly FitColumn[]) => columns.map(c => `"${c.name}"`).join(', ');

/** Counts can disprove a claimed grain. Two marginal counts cannot establish pair uniqueness. */
export function evidenceIssue({ intent, grain }: ChartSubject, plan: Plan, bound: readonly FitColumn[]): string | undefined {
  const rows = bound.find(c => c.rows !== undefined)?.rows;
  // Each distinct or observed value needs a row. A lower bound from another
  // field can disprove alignment or key capacity, never establish uniqueness.
  let minimumRows = 0;
  const keyed = intent === 'trend' || intent === 'compare' || intent === 'grouped' || intent === 'matrix';
  for (const { name, cardinality, nonMissing, rows: size } of bound) {
    if ([size, nonMissing, cardinality].some(n => n !== undefined && (!Number.isSafeInteger(n) || n < 1))
      || (size !== undefined && size !== rows) || (nonMissing ?? 0) > (rows ?? Infinity)
      || (cardinality ?? 0) > (nonMissing ?? rows ?? Infinity)) {
      return `Check the row, non-missing and distinct counts for "${name}".`;
    }
    minimumRows = Math.max(minimumRows, size ?? 0, nonMissing ?? 0, cardinality ?? 0);
  }
  for (const { name, cardinality, nonMissing } of bound) {
    if (nonMissing !== undefined && nonMissing < minimumRows) {
      return `"${name}" has missing values. Supply aligned, complete observations.`;
    }
    if (intent === 'trend' && name === plan.channels.x && (cardinality === 1 || (nonMissing ?? rows) === 1)) {
      return 'A trend needs at least two dates.';
    }
    if ((intent === 'trend' || intent === 'relationship' || intent === 'distribution') && (nonMissing ?? rows) === 1) {
      return `Supply at least two observations for "${name}".`;
    }
  }
  if (!keyed) return;
  const pair = intent === 'grouped' || intent === 'matrix';
  const keys = pair ? [plan.channels.x!, plan.channels.group ?? plan.channels.y!] : [plan.channels.x!];
  const fields = keys.map(key => bound.find(c => c.name === key)!);
  const key = fields[0]!;
  // With one result per key declared, each complete row needs its own category.
  if (intent === 'compare' && (key.cardinality ?? (grain ? minimumRows : 0)) > CATEGORY_LIMIT) {
    return `Choose at most ${CATEGORY_LIMIT} categories for "${key.name}". Apply any ranking or cut before requesting the chart.`;
  }
  const label = keys.join(' and ');
  const need = `For ${label}, supply one measurement per ${pair ? 'pair' : 'key'}. Verify the grain and unit after any upstream aggregation.`;
  const limit = fields.reduce((n, c) => n * (c.cardinality ?? Infinity), 1);
  if (limit < minimumRows) return need;
  if (grain) {
    if (!Array.isArray(grain.keys) || grain.keys.length !== keys.length || !keys.every((k, i) => grain.keys[i] === k)
      || typeof grain.unit !== 'string' || !grain.unit.trim()) return need;
    const measure = bound.find(c => !keys.includes(c.name))!;
    if (measure.unit !== undefined && measure.unit !== grain.unit) return `Use the reported unit for "${measure.name}".`;
    return;
  }
  if (pair || key.cardinality === undefined || key.cardinality !== (key.nonMissing ?? rows)) return need;
}

/**
 * What the counts leave open once `evidenceIssue` finds nothing against the chart: a count that could refuse it, or
 * bring in a chart the host can draw and this answer left out. What the host declares is its own check and is taken as
 * given: a grain is one measurement per key, and a geometry's `values` are all the values its field holds.
 */
export function openQuestions({ intent, available }: ChartSubject & { readonly available?: readonly string[] }, plan: Plan, bound: readonly FitColumn[]): string[] {
  const rows = bound.find(c => c.rows !== undefined)?.rows;
  const open: string[] = [];
  if (intent === 'grouped' && plan.chartKind === 'heatmap' && (available?.includes('bar') ?? true)) {
    const group = bound.find(c => c.name === plan.channels.y)!;
    if (group.cardinality === undefined) open.push(`Could not check that "${group.name}" has at most ${GROUP_LIMIT} groups, which side-by-side bars need. Supply its distinct count.`);
  }
  const x = bound.find(c => c.name === plan.channels.x);
  if (x && (x.cardinality ?? x.nonMissing ?? rows) === undefined) {
    if (intent === 'compare') open.push(`Could not check that "${x.name}" has at most ${CATEGORY_LIMIT} categories. Supply its distinct count.`);
    if (intent === 'trend') open.push(`Could not check that "${x.name}" has at least two dates. Supply its distinct count.`);
  }
  const uncounted = bound.filter(c => c.cardinality === undefined);
  if ((intent === 'relationship' || intent === 'distribution') && uncounted.length && !bound.some(c => c.cardinality! > 1)) {
    open.push(`Could not check for at least two different values. Supply the distinct count for ${names(uncounted)}.`);
  }
  const gaps = bound.filter(c => rows === undefined || (c.nonMissing ?? c.cardinality) !== rows);
  if (gaps.length) open.push(`Could not check for missing values. Supply the row and non-missing counts for ${names(gaps)}.`);
  return open;
}
