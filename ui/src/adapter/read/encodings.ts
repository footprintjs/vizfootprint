import type { SessionViewState } from '../model/state.js';
import type { ViewEncoding, RuleLineView } from '../model/charts.js';

/** The rules as sentences, when the wire carries them. */
export function mapRules(raw: unknown): readonly RuleLineView[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.flatMap((r) => {
    const x = r as { id?: unknown; builtIn?: unknown; sentence?: unknown } | null;
    return typeof x?.id === 'string' && typeof x.sentence === 'string' ? [{ id: x.id, builtIn: x.builtIn === true, sentence: x.sentence }] : [];
  });
}

/** viewId → channel → field, when the wire carries the map; malformed entries dropped. */
export function mapEncodingMap(raw: unknown): Record<string, ViewEncoding> | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const out: Record<string, ViewEncoding> = {};
  for (const [viewId, enc] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof enc !== 'object' || enc === null) continue;
    out[viewId] = Object.fromEntries(Object.entries(enc as Record<string, unknown>).filter(([, f]) => typeof f === 'string')) as ViewEncoding;
  }
  return out;
}

export function mapPolicy(raw: unknown): SessionViewState['encodingPolicy'] {
  const x = raw as { onInvalid?: unknown; ruleScope?: unknown } | null;
  if (typeof x?.onInvalid !== 'string' || (x.ruleScope !== 'view' && x.ruleScope !== 'dashboard')) return undefined;
  return { onInvalid: x.onInvalid, ruleScope: x.ruleScope };
}
