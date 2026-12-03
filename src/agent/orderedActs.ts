import type { InteractionSession } from '../session/session.js';
import type { VizToolCallContext, VizToolResult, VizToolsOptions } from './port.js';

type ActsRequest = 'overview' | 'unreadable' | 'invalid-acts' | 'acts';

interface ActsAdmission {
  /** The overview route's own answer to arguments it cannot read: it reads its grant first, so it may be a promise. */
  readonly unreadableOverview: () => VizToolResult | Promise<VizToolResult>;
  readonly rejectActs: () => VizToolResult | undefined;
}

function classify(args: Record<string, unknown>): ActsRequest {
  let wantsActs = false;
  try {
    const proto = Object.getPrototypeOf(args);
    if (proto !== Object.prototype && proto !== null) return 'unreadable';
    const of = Object.getOwnPropertyDescriptor(args, 'of');
    if (!of) return 'overview';
    if (!('value' in of)) return 'unreadable';
    if (!Array.isArray(of.value)) return 'overview';
    const parts = of.value;
    // Inspect only actual data properties. Requests can be supplied directly by a JS host.
    for (const key of Object.getOwnPropertyNames(parts)) {
      if (key === 'length') continue;
      const item = Object.getOwnPropertyDescriptor(parts, key);
      if (!item || !('value' in item)) return wantsActs ? 'invalid-acts' : 'unreadable';
      if (item.value === 'acts') wantsActs = true;
    }
    if (!wantsActs) return 'overview';
    if (Reflect.ownKeys(args).length !== 1 || parts.length !== 1 || Reflect.ownKeys(parts).length !== 2 ||
        Object.getOwnPropertyDescriptor(parts, '0')?.value !== 'acts') return 'invalid-acts';
    return 'acts';
  } catch {
    return wantsActs ? 'invalid-acts' : 'unreadable';
  }
}

/** Only the host can name a delivery. Ordinary state projections keep their existing handler. */
export function orderedActsPart(session: InteractionSession, reader: VizToolsOptions['acts'],
  args: Record<string, unknown>, context?: VizToolCallContext, admission?: ActsAdmission): VizToolResult | Promise<VizToolResult> | undefined {
  if (!reader) return undefined;
  const request = classify(args);
  if (request === 'overview') return undefined;
  const unavailable = {status: 'unavailable'};
  if (request === 'unreadable') return admission?.unreadableOverview() ?? unavailable;
  const rejection = admission?.rejectActs();
  if (rejection) return rejection;
  if (request === 'invalid-acts') return unavailable;
  const id = context?.historyDeliveryId;
  if (typeof id !== 'string' || id.length !== 36) return unavailable;
  return JSON.parse(reader.page(id, session)) as VizToolResult;
}
