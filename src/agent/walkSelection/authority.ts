import type { InteractionSession } from '../../session/session.js';
import { activeWalkCommit, type WalkAddress } from '../../session/walkSelection/source.js';

export interface WalkSelectionAsk extends WalkAddress {
  readonly session: InteractionSession;
  readonly reader: string;
  readonly purpose: 'summary' | 'full';
  readonly active: boolean;
}

export interface WalkSelectionGrant {
  readonly session: InteractionSession;
  readonly reader: string;
  allows(ask: WalkSelectionAsk): boolean;
}

/** A registration enrolls exactly one frozen grant. Replacement retires that registration. */
export function walkAuthority(
  session: InteractionSession,
  currentGrant: () => WalkSelectionGrant | undefined,
  retire: () => void,
) {
  const grant = currentGrant();
  const own = (key: string): unknown => grant && Object.getOwnPropertyDescriptor(grant, key)?.value;
  const reader = own('reader');
  const allows = own('allows');
  if (!grant || own('session') !== session || !Object.isFrozen(grant) ||
      typeof reader !== 'string' || !reader.length || reader.length > 256 ||
      typeof allows !== 'function') throw new TypeError('Walk selection requires an immutable reader grant.');

  function current(): boolean {
    try {
      if (currentGrant() === grant) return true;
    } catch { /* A failed host read retires the grant as well. */ }
    retire();
    return false;
  }

  const permits = (address: WalkAddress, purpose: WalkSelectionAsk['purpose']): boolean => {
    if (!current()) return false;
    const active = () => activeWalkCommit(session, address.viewId) === address.commitId;
    const wasActive = active();
    if (purpose === 'summary' && !wasActive) return false;
    const ask = Object.freeze({ session, reader, ...address, purpose, active: wasActive });
    try {
      const allowed = Reflect.apply(allows, grant, [ask]) === true;
      return current() && allowed && active() === wasActive;
    } catch {
      return false;
    }
  };
  return { current, permits };
}
