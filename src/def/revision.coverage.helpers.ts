/** Historical wire spellings for comparisons with retained 3.x bytes. */
import { oldCheck } from '../../test/historical-names/index.mjs';
import { stableJson } from '../source/stableJson.js';
import { defRevision } from './revision.js';
import type { DashboardDef } from './types.js';

export const revision3x = (def: DashboardDef): string => `r-${oldCheck(stableJson(def))}`;

/** The archived scenarios use only the empty cursor and native commit IDs. */
export function withNames3x<T>(value: T, def: DashboardDef): T {
  const current = defRevision(def);
  const earlier = revision3x(def);
  return JSON.parse(JSON.stringify(value, (key, v: unknown) => {
    if (v === current) return earlier;
    if (key === 'asOf' && typeof v === 'string' && /^o-(?:root|s[1-9][0-9]*)$/.test(v)) {
      return `o-${oldCheck(v.slice(2))}`;
    }
    return v;
  })) as T;
}
