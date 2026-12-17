import type { SourceInfoView, ResourceInfoView } from '../model/tables.js';

/** The stamp as a spread: `{ data }` when the wire carries a well-formed one, else nothing. */
export function stampOf(raw: unknown): { readonly data?: Readonly<Record<string, string>> } {
  const stamp = mapStamp(raw);
  return stamp === undefined ? {} : { data: stamp };
}

/** …and the RESOURCE stamp the same way, off the same reader: one map shape, two keys on the record. */
export function resourceStampOf(raw: unknown): { readonly resources?: Readonly<Record<string, string>> } {
  const stamp = mapStamp(raw);
  return stamp === undefined ? {} : { resources: stamp };
}

/** A stamp as the wire carries it: a name → version map of strings, or nothing. Read by both stamps — the shape is one. */
function mapStamp(raw: unknown): Readonly<Record<string, string>> | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string');
  return entries.length === 0 ? undefined : Object.fromEntries(entries);
}

/** Provenance rows as the wire carries them; a malformed row is dropped rather than shown as a fact. */
export function mapSources(raw: unknown): Readonly<Record<string, SourceInfoView>> | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const out: Record<string, SourceInfoView> = {};
  for (const [table, v] of Object.entries(raw as Record<string, unknown>)) {
    const o = v as Partial<SourceInfoView>;
    if (typeof o.format !== 'string' || typeof o.via !== 'string' || typeof o.version !== 'string' || typeof o.retrievedAt !== 'string' || typeof o.rows !== 'number') continue;
    out[table] = { format: o.format, via: o.via, ...(typeof o.at === 'string' ? { at: o.at } : {}), version: o.version, retrievedAt: o.retrievedAt, rows: o.rows };
  }
  return out;
}

/** …and the declared RESOURCES, by the `mapSources` rule: a malformed row is dropped alone, `bytes` where `rows` was, and no payload key to carry even if a wire tried. */
export function mapResources(raw: unknown): Readonly<Record<string, ResourceInfoView>> | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const out: Record<string, ResourceInfoView> = {};
  for (const [name, v] of Object.entries(raw as Record<string, unknown>)) {
    const o = v as Partial<ResourceInfoView>;
    if (typeof o.format !== 'string' || typeof o.via !== 'string' || typeof o.version !== 'string' || typeof o.retrievedAt !== 'string' || typeof o.bytes !== 'number') continue;
    // …and the one state word, carried when the wire says it and never invented: a row with no
    // `state` is a resource that is simply held (`ResourceInfoView.state`)
    out[name] = { format: o.format, via: o.via, ...(typeof o.at === 'string' ? { at: o.at } : {}), version: o.version, retrievedAt: o.retrievedAt, bytes: o.bytes, ...(o.state === 'arriving' ? { state: o.state } : {}) };
  }
  return out;
}
