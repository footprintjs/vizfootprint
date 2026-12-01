import type { InteractionSession } from '../session/session.js';
import type { VizToolCallContext, VizToolResult, VizToolsOptions } from './port.js';

/** Only the host can name a delivery. Ordinary state projections keep their existing handler. */
export function orderedActsPart(session: InteractionSession, reader: VizToolsOptions['acts'],
  args: Record<string, unknown>, context?: VizToolCallContext): VizToolResult | undefined {
  if (!reader) return undefined;
  const unavailable = {status: 'unavailable'};
  try {
    const proto = Object.getPrototypeOf(args);
    if (proto !== Object.prototype && proto !== null) return unavailable;
    const of = Object.getOwnPropertyDescriptor(args, 'of');
    if (!of) return undefined;
    if (!('value' in of)) return unavailable;
    if (!Array.isArray(of.value)) return undefined;
    const parts = of.value;
    // Inspect only actual data properties. Requests can be supplied directly by a JS host.
    let wantsActs = false;
    for (const key of Object.getOwnPropertyNames(parts)) {
      if (key === 'length') continue;
      const item = Object.getOwnPropertyDescriptor(parts, key);
      if (!item || !('value' in item)) return unavailable;
      if (item.value === 'acts') wantsActs = true;
    }
    if (!wantsActs) return undefined;
    if (Reflect.ownKeys(args).length !== 1 || parts.length !== 1 || Reflect.ownKeys(parts).length !== 2 ||
        Object.getOwnPropertyDescriptor(parts, '0')?.value !== 'acts') return unavailable;
  } catch {
    return unavailable;
  }
  const id = context?.historyDeliveryId;
  if (typeof id !== 'string' || id.length !== 36) return unavailable;
  return JSON.parse(reader.page(id, session)) as VizToolResult;
}
