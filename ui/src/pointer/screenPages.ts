/** Paging is optional. A directory shares only the public titles of registered views. */
import { MAX_BARS } from '../contract/locate.js';
import { fail, MAX_BYTES, text, type Binding, type Page } from './screenProjection.js';

export const pageSchema = {
  chart: { type: 'string', pattern: '^c[1-9][0-9]?$' },
  offset: { type: 'integer', minimum: 0 },
  limit: { type: 'integer', minimum: 1, maximum: MAX_BARS },
  after: { type: 'string', pattern: '^[a-f0-9]{32}$' },
};

export const pageHelp = ' For a dense screen try a registered chart (c1, c2 in registration order) and limit. Registration does not confirm visibility. Continue with the same chart, nextOffset as offset and the last snapshot as after. Restart on refresh_context. A page alone cannot rank the chart. Reread the target page with after before pointing.';

export function parsePage(args: object, keys: readonly PropertyKey[]): Page | undefined {
  if (!keys.every(k => Object.hasOwn(pageSchema, k))) return;
  // Never run accessors supplied by a caller.
  const value = (key: string, fallback?: unknown): unknown => keys.includes(key)
    ? Object.getOwnPropertyDescriptor(args, key)!.value : fallback;
  const chart = value('chart');
  const offset = value('offset', 0);
  const limit = value('limit', MAX_BARS);
  const after = value('after');
  if (!text(chart) || !/^c[1-9][0-9]?$/.test(chart)
    || typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0
    || typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > MAX_BARS) return;
  if (!keys.includes('after')) return { chart, offset, limit };
  if (text(after) && /^[a-f0-9]{32}$/.test(after)) return { chart, offset, limit, after };
}

/** Never truncate a title into another chart's name. Omit an oversized directory as a whole. */
export function narrow(bindings: Map<string, Binding>, page?: Page) {
  const failure = fail('context_too_large');
  if (page) return { ...failure, retry: page.limit > 1 ? 'reduce_limit_or_filter' : 'narrow_source' };
  const retry = 'read_one_chart';
  const charts = [];
  let index = 0;
  for (const { title, unit, readers } of bindings.values()) {
    index++;
    if (readers.size === 1 && title.length <= MAX_BYTES && unit.length <= MAX_BYTES)
      charts.push({ chart: 'c' + index, title, unit });
  }
  const result = { ...failure, retry, charts };
  return new TextEncoder().encode(JSON.stringify(result)).length <= MAX_BYTES
    ? result : { ...failure, retry, registered: bindings.size };
}
