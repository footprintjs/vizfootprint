import type { ChartFinding } from '../log/chartFinding.js';
import type { ViewQueryResult } from './types.js';
import { closestNames } from './nearestNames.js';

function missing(what: string, asked: string, known: Iterable<string>): string {
  const names = closestNames(asked, Array.from(known, name => ({ name }))).map(x => x.name);
  return `The view does not hold ${what} "${asked}".` + (names.length ? ` Did you mean ${names.join(', ')}?` : '');
}

/** Read only the rows reaching this view. A cutoff may lie between two observed numbers. */
export async function checkFinding(finding: ChartFinding, read: (offset: number) => Promise<ViewQueryResult>): Promise<string | undefined> {
  const wanted = new Set('rowIds' in finding ? finding.rowIds : []);
  const known = new Set<string>();
  const first = finding.kind === 'line' ? finding.at : finding.kind === 'band' ? finding.from : undefined;
  const last = finding.kind === 'band' ? finding.to : first;
  const categories = new Set([first, last].filter((value): value is string => typeof value === 'string'));
  let low = Infinity, high = -Infinity, offset = 0;
  for (;;) {
    const page = await read(offset);
    if (!page.ok) return page.rejected;
    if (page.notJudged?.length || page.start !== offset || page.rows.length !== page.rowIds.length) return 'The current view could not be read completely.';
    if ('field' in finding && !page.columns.includes(finding.field)) return missing('field', finding.field, page.columns);
    for (let i = 0; i < page.rows.length; i++) {
      if ('rowIds' in finding) {
        const id = page.rowIds[i]!;
        wanted.delete(id);
        if (!wanted.size) return;
        known.add(id);
      } else {
        const row = page.rows[i]!;
        const value = Object.hasOwn(row, finding.field) ? row[finding.field] : undefined;
        if (finding.kind === 'marks') {
          if (value === finding.value) return;
          if (typeof value === typeof finding.value) known.add(String(value));
        } else if (typeof first === 'string') {
          if (typeof value === 'string') {
            categories.delete(value);
            if (!categories.size) return;
            known.add(value);
          }
        } else if (typeof value === 'number' && Number.isFinite(value)) {
          low = Math.min(low, value);
          high = Math.max(high, value);
          if (typeof first === 'number' && typeof last === 'number' && low <= first && high >= last) return;
        }
      }
    }
    offset += page.rows.length;
    if (offset >= page.count) break;
    if (!page.rows.length) return 'The current view could not be read completely.';
  }
  if ('rowIds' in finding) return missing('row', [...wanted][0]!, known);
  if (finding.kind === 'marks') return missing('value', String(finding.value), known);
  if (categories.size) return missing('value', [...categories][0]!, known);
  return low <= high ? `The reference is outside ${finding.field}'s observed range ${low} to ${high}.` : `The view holds no numbers for ${finding.field}.`;
}
