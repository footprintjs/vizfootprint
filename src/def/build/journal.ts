import type { RefreshOutcome, ResourceRefreshOutcome, RefreshRecord } from '../refresh.js';
import { deepFreeze } from '../../detach/index.js';
import type { DashboardDef } from '../types.js';

/**
 * The refusal a table meets when its engine cannot re-land rows at all — it has
 * no `replaceRows` (the stubs). The remedy names both acts, close and build,
 * because a second build over an unclosed one leaves the first database open.
 */
export const notReloadableMessage = (table: string, engine: string): string =>
  `data["${table}"] runs on the "${engine}" engine, which cannot re-land rows — close() this dashboard and build again to read the source afresh`;

/** One journal record: its own copies of what it was handed, frozen — history is never editable through a result someone still holds. */
export function journalRecord(asked: readonly string[], tables: Readonly<Record<string, RefreshOutcome>>, resources: Readonly<Record<string, ResourceRefreshOutcome>> = {}): RefreshRecord {
  // A journal entry is finished the moment it is written, so it is FROZEN, not
  // copied — every level a caller can reach through the result it still holds:
  // the outcome, its delta, the lost list. (This used to be three hand-rolled
  // shallow freezes, which is the same law spelled out one level at a time.)
  const copied: Record<string, RefreshOutcome> = {};
  for (const [table, o] of Object.entries(tables)) copied[table] = { ...o };
  const copiedResources: Record<string, ResourceRefreshOutcome> = {};
  for (const [name, o] of Object.entries(resources)) copiedResources[name] = { ...o };
  // the key is ABSENT when no resource was asked: an entry from a def without resources reads byte-identically to one written before they existed
  return deepFreeze({ at: new Date().toISOString(), asked: [...asked], tables: copied, ...(Object.keys(copiedResources).length > 0 ? { resources: copiedResources } : {}) });
}

/**
 * The sentence a refresh refuses an undeclared name in — ONE owner, because
 * both doors write it. It names the resources only when the def declares any,
 * so a def without them reads byte-identically to one built before resources
 * existed.
 */
export function noSuchName(name: string, def: DashboardDef): string {
  const tables = `the tables are ${Object.keys(def.data).join(', ')}`;
  const resources = Object.keys(def.resources ?? {});
  return resources.length === 0 ? `no table "${name}" is declared — ${tables}` : `no table or resource "${name}" is declared — ${tables}; the resources are ${resources.join(', ')}`;
}
