import type { OrderedHistory } from '../session/orderedHistory/journal.js';
import { nativeHistoryOwners } from '../session/orderedHistory/nativeEntries.js';
import { copyRecentCut, exactCut, own, type RecentCut } from '../session/orderedHistory/recent/authority.js';
import { recentRowLimit } from '../session/orderedHistory/recent/limits.js';
import { projectRecent } from '../session/orderedHistory/recent/project.js';
import { unavailableRecent } from '../session/orderedHistory/recent/wire.js';
import type { VizTool } from './port.js';
import { createToolNameMap, type VizToolNameStyle } from './toolNames.js';

declare const recentRoute: unique symbol;
declare const recentReply: unique symbol;
export type RecentActsRoute = { readonly [recentRoute]: true };
export type PreparedRecentActs = { readonly [recentReply]: true };

interface Route {
  readonly handle: RecentActsRoute;
  readonly reader: string;
  readonly endpoint: MessagePort;
  grant?: RecentCut;
  epoch: object;
}

interface Prepared {
  readonly ticket: PreparedRecentActs;
  readonly owner: Route;
  readonly grant: RecentCut | undefined;
  readonly body: string;
}

const Port = globalThis.MessagePort;
const enqueue = Port?.prototype.postMessage;

function requestedLimit(args: unknown): number | undefined {
  if (args === undefined) return recentRowLimit;
  if (typeof args !== 'string' || args.length > 64) return;
  const parsed: unknown = JSON.parse(args);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
  const keys = Reflect.ownKeys(parsed);
  if (keys.length === 0) return recentRowLimit;
  if (keys.length !== 1 || keys[0] !== 'limit') return;
  const selected = own(parsed, 'limit');
  return typeof selected === 'number' && Number.isInteger(selected) &&
    selected > 0 && selected <= recentRowLimit ? selected : undefined;
}

/** A separately enrolled descriptor. Ready bytes can leave only through the admitted native port. */
export function openRecentActs(history: OrderedHistory, options: { namespace?: string; names?: VizToolNameStyle } = {}) {
  if (!nativeHistoryOwners.has(history) || !enqueue) throw new Error('recent acts host unavailable');
  const namespace = options.namespace ?? 'viz';
  const names = createToolNameMap(namespace, options.names ?? 'dotted', [{ name: 'recent_acts' }]);
  const descriptor: VizTool = {
    name: names.encode(namespace + '.recent_acts'),
    description: 'Read the newest recorded acts in the current host-authorized cut. This preview does not acknowledge delivery.',
    inputSchema: { type: 'object', additionalProperties: false,
      properties: { limit: { type: 'integer', minimum: 1, maximum: recentRowLimit } } },
  };
  let active: Route | undefined;
  let awaiting: Prepared | undefined;

  return Object.freeze({
    descriptor: () => structuredClone(descriptor),
    connect(reader: string, endpoint: MessagePort): RecentActsRoute {
      if (typeof reader !== 'string' || !reader.length || reader.length > 256 ||
          !Port || !(endpoint instanceof Port)) throw new Error('recent acts route unavailable');
      const handle = Object.freeze({}) as RecentActsRoute;
      active = { handle, reader, endpoint, epoch: {} };
      awaiting = undefined;
      return handle;
    },
    authorize(route: RecentActsRoute, cut: RecentCut): boolean {
      const owner = active;
      if (!owner || owner.handle !== route) return false;
      // Retire the previous immutable authorization before copying any replacement.
      owner.grant = undefined;
      const epoch = {};
      owner.epoch = epoch;
      let detached;
      try { detached = copyRecentCut(cut); } catch { return false; }
      if (!detached || active !== owner || owner.epoch !== epoch || !exactCut(history, detached)) return false;
      owner.grant = detached;
      return true;
    },
    revoke(route: RecentActsRoute): void {
      if (active?.handle !== route) return;
      active.epoch = {};
      active.grant = undefined;
    },
    prepare(route: RecentActsRoute, args?: string): PreparedRecentActs | undefined {
      const owner = active;
      if (!owner || owner.handle !== route || awaiting) return;
      const grant = owner.grant;
      let limit: number | undefined;
      try { limit = requestedLimit(args); } catch { limit = undefined; }
      if (active !== owner || awaiting) return;
      const body = grant && limit !== undefined ? projectRecent(history, grant, limit).body : unavailableRecent;
      const ticket = Object.freeze({}) as PreparedRecentActs;
      awaiting = { ticket, owner, grant, body };
      return ticket;
    },
    send(ticket: PreparedRecentActs): boolean {
      const prepared = awaiting;
      if (!prepared || prepared.ticket !== ticket || active !== prepared.owner) return false;
      awaiting = undefined;
      const grant = prepared.grant;
      const body = grant && active.grant === grant && exactCut(history, grant) ? prepared.body : unavailableRecent;
      try {
        // No application callback or asynchronous step comes between the authority comparison and native enqueue.
        Reflect.apply(enqueue, active.endpoint, [body]);
        return true;
      } catch {
        return false;
      }
    },
  });
}

export type { RecentCut, RecentRowGrant } from '../session/orderedHistory/recent/authority.js';
