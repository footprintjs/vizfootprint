import type { InteractionSession } from '../../session/session.js';
import {
  activeWalkCommit, findSettledWalk, isCurrentWalk, type SettledWalk, type WalkAddress,
} from '../../session/walkSelection/source.js';
import type { Reply } from '../overviewBudget/wire.js';
import type { VizToolNameStyle } from '../toolNames.js';
import { walkAuthority, type WalkSelectionGrant } from './authority.js';
import { prepareWalk } from './prepareChart.js';
import { unavailableWalk, walkPage, walkRefusalBytes, walkSummary, walkWireLimit } from './projection.js';
import { parseWalkRequest, validAddress, walkCatalogue } from './request.js';

export interface WalkSelectionOptions {
  readonly overviewMaxBytes: number;
  readonly currentGrant: () => WalkSelectionGrant | undefined;
  readonly namespace?: string;
  readonly names?: VizToolNameStyle;
}

declare const preparedWalk: unique symbol;
export type PreparedWalkSelection = { readonly [preparedWalk]: true };

interface ReadHandle {
  readonly id: string;
  readonly address: WalkAddress;
  readonly walk: SettledWalk;
}

/** Each immutable slot object is one version, including the initial empty slot. */
interface ReadSlot { readonly version: number; readonly handle?: ReadHandle }

type Admitted = { readonly kind: 'summary'; readonly address: WalkAddress; readonly walk: SettledWalk }
  | { readonly kind: 'full'; readonly expectedSlot: ReadSlot; readonly handle: ReadHandle;
      readonly nextSlot?: ReadSlot; readonly offset: number };

interface Prepared {
  readonly admitted: Admitted;
  readonly reply: Reply;
}

const maxPrepared = 2;

/**
 * The host enrolls a single recipient. Hand only the restricted descriptor/call route
 * or the inbox delivery to that recipient. The host retains the rest of this port.
 */
export function openWalkSelectionReader(session: InteractionSession, options: WalkSelectionOptions) {
  const { overviewMaxBytes } = options;
  if (!Number.isSafeInteger(overviewMaxBytes) || overviewMaxBytes < walkRefusalBytes) {
    throw new RangeError('Walk selection requires a valid overview byte limit.');
  }
  const catalogue = walkCatalogue(options.namespace ?? 'viz', options.names ?? 'dotted');
  const tickets = new Map<PreparedWalkSelection, Prepared | undefined>();
  const enrollment = globalThis.crypto.randomUUID();
  let slot: ReadSlot = { version: 0 };
  let inbox: string | undefined;
  let disposed = false;

  function retire(): void {
    disposed = true;
    slot = { version: slot.version };
    tickets.clear();
    // An already enqueued response belongs to its original recipient.
  }

  const authority = walkAuthority(session, options.currentGrant, retire);

  function admit(name: string, args: unknown, expectedSlot: ReadSlot): Admitted | undefined {
    if (disposed || !authority.current() || disposed) return;
    const request = parseWalkRequest(catalogue.route(name), args);
    if (!request) return;
    if (request.kind === 'summary') {
      const commitId = activeWalkCommit(session, request.viewId);
      if (!validAddress(commitId)) return;
      const address = { viewId: request.viewId, commitId };
      if (!authority.permits(address, 'summary') || disposed) return;
      const walk = findSettledWalk(session, address);
      return walk && { kind: 'summary', address, walk };
    }

    const held = expectedSlot.handle;
    if (request.kind === 'page' && (!held || held.id !== request.read || request.offset >= held.walk.count)) return;
    const address = request.kind === 'start' ? request.address : held!.address;
    if (!authority.permits(address, 'full') || disposed || slot !== expectedSlot) return;
    const walk = findSettledWalk(session, address);
    if (!walk || (request.kind === 'page' && walk.record !== held!.walk.record)) return;
    const offset = request.kind === 'page' ? request.offset : 0;
    if (held?.walk.record === walk.record) return { kind: 'full', expectedSlot, handle: held, offset };
    const version = expectedSlot.version + 1;
    /* v8 ignore next -- Exhaustion takes Number.MAX_SAFE_INTEGER successful starts in one live registration. */
    if (!Number.isSafeInteger(version)) return;
    const handle = { id: 'w-' + enrollment + '-' + version.toString(36), address, walk };
    return { kind: 'full', expectedSlot, handle, offset, nextSlot: { version, handle } };
  }

  async function prepare(name: string, args: unknown): Promise<Prepared | undefined> {
    const expectedSlot = slot;
    try {
      return await prepareWalk(() => admit(name, args, expectedSlot), (admitted) => {
        const reply = admitted.kind === 'summary'
          ? walkSummary(admitted.walk, admitted.address, Math.min(overviewMaxBytes, walkWireLimit))
          : walkPage(admitted.handle.walk, admitted.handle.address, admitted.handle.id, admitted.offset);
        return reply && { admitted, reply };
      });
    } catch {
      return undefined;
    }
  }

  function mayDeliver(admitted: Admitted): boolean {
    if (disposed) return false;
    const { address, walk } = admitted.kind === 'summary' ? admitted : admitted.handle;
    const purpose = admitted.kind === 'summary' ? 'summary' : 'full';
    if (!authority.permits(address, purpose) || disposed || !isCurrentWalk(session, address, walk.record)) return false;
    // The policy may re-enter and install a new slot. Test after it returns.
    if (admitted.kind === 'summary') return true;
    return slot === admitted.expectedSlot && (admitted.nextSlot !== undefined ||
      (slot.handle === admitted.handle && slot.handle.id === admitted.handle.id));
  }

  function publishSlot(admitted: Admitted): void {
    if (admitted.kind === 'full' && admitted.nextSlot) slot = admitted.nextSlot;
  }

  async function call(name: string, args: unknown): Promise<Reply> {
    const prepared = await prepare(name, args);
    if (!prepared || !mayDeliver(prepared.admitted)) return unavailableWalk;
    publishSlot(prepared.admitted);
    return prepared.reply;
  }

  async function prepareForward(name: string, args: unknown): Promise<PreparedWalkSelection | undefined> {
    if (disposed || tickets.size === maxPrepared) return;
    const ticket = Object.freeze({}) as PreparedWalkSelection;
    tickets.set(ticket, undefined);
    const prepared = await prepare(name, args);
    if (!prepared || !tickets.has(ticket)) {
      tickets.delete(ticket);
      return;
    }
    tickets.set(ticket, prepared);
    return ticket;
  }

  function send(ticket: PreparedWalkSelection): boolean {
    const prepared = tickets.get(ticket);
    if (!prepared) return false;
    tickets.delete(ticket);
    const body = JSON.stringify(prepared.reply);
    if (inbox !== undefined || !mayDeliver(prepared.admitted) || inbox !== undefined) return false;
    // This assignment is the actual confirmed enqueue to the registration's private
    // one-response inbox. No user code runs between validation and slot publication.
    inbox = body;
    publishSlot(prepared.admitted);
    return true;
  }

  return Object.freeze({
    tools: () => structuredClone(catalogue.tools),
    call,
    prepare: prepareForward,
    send,
    discard: (ticket: PreparedWalkSelection) => { tickets.delete(ticket); },
    receive: () => {
      const body = inbox;
      inbox = undefined;
      return body;
    },
    dispose: retire,
  });
}
