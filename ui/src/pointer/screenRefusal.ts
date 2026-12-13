import { MAX_BARS } from '../contract/locate.js';
import { fail, MAX_BYTES, text } from './screenProjection.js';

export interface ScreenReadRefusal {
  readonly ok: false;
  readonly reason: string;
  readonly retry?: 'read_one_chart' | 'reduce_limit_or_filter' | 'narrow_source';
  readonly registered?: number;
  readonly charts?: readonly { readonly chart: string; readonly title: string; readonly unit: string }[];
}

const data = (value: object, name: PropertyKey): unknown => Object.getOwnPropertyDescriptor(value, name)?.value;

/** Preserve the bounded paging hint, never arbitrary properties on a failed tool reply. */
export function refusal(reply: object): ScreenReadRefusal {
  const reason = data(reply, 'reason');
  const plain = fail(text(reason) ? reason : 'unavailable');
  if (reason !== 'context_too_large') return plain;
  const retry = data(reply, 'retry');
  if (retry === 'reduce_limit_or_filter' || retry === 'narrow_source') return { ...plain, retry };
  if (retry !== 'read_one_chart') return plain;
  const registered = data(reply, 'registered');
  if (typeof registered === 'number' && Number.isInteger(registered) && registered > 0 && registered <= MAX_BARS)
    return { ...plain, retry, registered };
  const items = data(reply, 'charts');
  if (!Array.isArray(items) || items.length > MAX_BARS) return plain;
  const charts = [];
  for (let i = 0; i < items.length; i++) {
    const item = data(items, i);
    if (!item || typeof item !== 'object') return plain;
    const chart = data(item, 'chart'), title = data(item, 'title'), unit = data(item, 'unit');
    if (!text(chart) || !/^c[1-9][0-9]?$/.test(chart) || Number(chart.slice(1)) > MAX_BARS ||
      !text(title) || !text(unit) || title.length > MAX_BYTES || unit.length > MAX_BYTES) return plain;
    charts.push({ chart, title, unit });
  }
  const result: ScreenReadRefusal = { ...plain, retry, charts };
  return new TextEncoder().encode(JSON.stringify(result)).length <= MAX_BYTES ? result : plain;
}
