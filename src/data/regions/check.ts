import { declaration, invalid, record, sameSource, textId } from '../profile/validate.js';
import type { RegionCounts, RegionQuery } from './types.js';

// Cap the number of groups crossing into the chart, independently of the source row count.
export const MAX_REGION_GROUPS = 4096;

export function snapshot(input: RegionQuery): RegionQuery {
  const q = declaration(input);
  record(q, ['source', 'selectionRef', 'key', 'field'], 'region request');
  const source = record(q.source, ['id', 'version'], 'region source');
  textId(source.id, 'source id');
  textId(source.version, 'source version');
  for (const name of ['selectionRef', 'key', 'field'] as const) textId(q[name], name);
  return q;
}

export function checkScope(input: RegionQuery, bound: RegionQuery): void {
  const q = snapshot(input);
  sameSource(q.source, bound.source);
  if (q.selectionRef !== bound.selectionRef || q.key !== bound.key || q.field !== bound.field) {
    invalid('The requested region field, record key or selection has changed');
  }
}

export function checked(reply: RegionCounts, bound: RegionQuery): RegionCounts {
  const result = declaration(reply);
  record(result, ['query', 'total', 'unlocated', 'complete', 'data'], 'region counts');
  checkScope(result.query, bound);
  const { data, total, unlocated } = result;
  if (result.complete !== true || !Array.isArray(data) || data.length > MAX_REGION_GROUPS)
    invalid('Incomplete or oversized region result');
  if (!Number.isSafeInteger(total) || !Number.isSafeInteger(unlocated) || unlocated < 0)
    invalid('Invalid record counts');
  const seen = new Set<string>();
  let sum = unlocated;
  for (const item of data) {
    record(item, ['region', 'value'], 'region count');
    textId(item.region, 'region');
    if (seen.has(item.region) || !Number.isSafeInteger(item.value) || item.value <= 0)
      invalid('Duplicate region or invalid count');
    seen.add(item.region);
    sum += item.value;
  }
  if (sum !== total) invalid('Region counts do not add up to the authorized total');
  return Object.freeze({
    ...result,
    data: Object.freeze([...data].sort((a, b) => (a.region < b.region ? -1 : 1))),
  });
}
