import { encodingKey, linkKey, proseKey } from '../branches/keys.js';
import { edgeId } from '../links/types.js';
import { layerAddressesOf } from '../session/layers.js';
import type { Dashboard } from './dashboard.js';
import type { StartEntry } from './types.js';

/**
 * WHAT THE DEFINITION SHOWS BEFORE THE FIRST STEP: the declared axes of every chart and of every layer, the declared links
 * and the declared words. A step that takes an edit back brings one of these back.
 *
 * Copied, because the record belongs to whoever asked for it, and the definition does not.
 */
export function startOf({ def, views }: Dashboard): ReadonlyMap<string, StartEntry> {
  const start = new Map<string, StartEntry>();
  const axes = (viewId: string, initial: Readonly<Record<string, string>> = {}): void => {
    for (const [channel, field] of Object.entries(initial)) start.set(encodingKey(viewId, channel), { kind: 'encoding', viewId, channel, field });
  };
  for (const view of views.values()) {
    axes(view.viewId, view.encoding?.initial);
    for (const [address, layer] of layerAddressesOf(view)) axes(address, layer.initial);
  }
  for (const link of def.links ?? []) {
    const id = edgeId(link.source, link.kind, link.target);
    start.set(linkKey(id), { kind: 'link', edgeId: id, link: structuredClone(link) });
  }
  for (const { viewId, slots } of def.prose ?? []) {
    for (const [slot, record] of Object.entries(slots)) start.set(proseKey(viewId, slot), { kind: 'prose', viewId, slot, record: structuredClone(record) as unknown as Readonly<Record<string, unknown>> });
  }
  return start;
}
