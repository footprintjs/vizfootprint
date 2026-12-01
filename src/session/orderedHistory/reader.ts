import type { InteractionSession } from '../session.js';
import type { OrderedHistory } from './journal.js';

type Act = NonNullable<ReturnType<OrderedHistory['at']>>;
export interface HistoryGrant {
  readonly session: InteractionSession;
  /** Stable authenticated reader and immutable host policy revision. */
  readonly reader: string;
  readonly revision: string;
  /** Optional immutable identity of an equivalent authorization proof, attested by the trusted host on reopen. */
  readonly proofIdentity?: string;
  allows(act: Readonly<Act>): boolean;
}
type Page = { id: string; from: number; through: number; body: string };
type Window = { binding: string; cut: number; witness: string; verified: number; denied: boolean; issued?: string; pending?: Page };
type Position = {position: number; anchor: string};
type Acceptance = Position & {from: number; binding: string};
export type ReaderState = Position & { window?: Window };
export interface ReaderTransaction {
  read(): ReaderState | undefined;
  write(state: ReaderState): void;
  accepted(delivery: string): Acceptance | undefined;
  rememberAcceptance(delivery: string, receipt: Acceptance): void;
}
export interface ReaderStore {
  /** Linearizable per key. On error roll back. Commit durably before returning. */
  transaction<T>(key: string, apply: (transaction: ReaderTransaction) => T): T;
}
const unavailable = JSON.stringify({status:'unavailable'}, null, 1);
const tooLarge = JSON.stringify({status:'unavailable', reason:'entry-too-large'}, null, 1);
const unsupported = JSON.stringify({status:'unavailable', reason:'unsupported-value'}, null, 1);
const encoder = new TextEncoder();
const byteLimit = 8192;
const entryLimit = 20;
const inspectLimit = 256;
const readyBody = (id: string, acts: Act[], done: boolean, omittedOwn: number) =>
  JSON.stringify({status:'ready', delivery:id, boundary:done ? 'done' : 'open', acts, ...(omittedOwn ? {omittedOwn} : {})}, null, 1);

// First local consumer supports scalars and arrays of scalars, including interval brushes.
// Size checks precede JSON encoding, so an oversized value cannot create a large wire draft.
function admit(act: Act): string | undefined {
  for (const value of Object.values(act)) {
    if (typeof value === 'string' && value.length > byteLimit) return tooLarge;
    if (value === null || value === undefined) continue;
    if (typeof value === 'number' && (!Number.isFinite(value) || Object.is(value, -0))) return unsupported;
    if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') continue;
    if (typeof value !== 'object') return unsupported;
    if (!Array.isArray(value)) return unsupported;
    if (value.length > byteLimit) return tooLarge;
    let units = value.length;
    for (const item of value) {
      if (typeof item === 'string') units += item.length;
      else if (typeof item === 'number') {
        if (!Number.isFinite(item) || Object.is(item, -0)) return unsupported;
      } else if (item !== null && typeof item !== 'boolean') return unsupported;
      if (units > byteLimit) return tooLarge;
    }
  }
}

export function openHistoryReader(history: OrderedHistory, store: ReaderStore, current: () => HistoryGrant | undefined,
  filter?: { readonly revision: string; isOwn(act: Readonly<Act>): boolean }) {
  const initial = current();
  const validKey = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 256;
  if (!initial || initial.session !== history.session || !validKey(initial.reader) || !validKey(initial.revision) ||
      (initial.proofIdentity !== undefined && !validKey(initial.proofIdentity))) throw new Error('history grant unavailable');
  const grant: HistoryGrant = initial;
  const reader = grant.reader, revision = grant.revision;
  if (filter && !validKey(filter.revision)) throw new Error('history filter needs a revision');
  const proof = grant.proofIdentity;
  const binding = proof ? 'attested:' + proof : 'live:' + crypto.randomUUID();
  const filterRevision = filter?.revision;
  const {stream, generation, dataRevision} = history.identity;
  const key = JSON.stringify(['viz.acts/1', stream, generation, history.lineage, history.session.revision, dataRevision, reader, revision, filterRevision ?? null]);
  let disposed = false;
  function authorized(): boolean {
    try {
      return history.complete && !disposed && filter?.revision === filterRevision && current() === grant && grant.session === history.session &&
        grant.reader === reader && grant.revision === revision && grant.proofIdentity === proof;
    } catch { return false; }
  }
  function allowed(act: Act): boolean {
    try { return grant.allows(act) === true; } catch { return false; }
  }
  function mayReadSpan(from: number, through: number): boolean {
    for (let i = from; i < through; i++) {
      const act = history.at(i);
      if (!act || !allowed(act)) return false;
    }
    return true;
  }
  function mayRecover(receipt: Acceptance): boolean {
    if (!Number.isSafeInteger(receipt.from) || !Number.isSafeInteger(receipt.position) ||
        receipt.from < 0 || receipt.position < receipt.from || receipt.position - receipt.from > inspectLimit ||
        history.witness(receipt.position) !== receipt.anchor) return false;
    // A new live binding must establish permission for the ORIGINAL offered span, including filtered acts.
    return (receipt.binding === binding || mayReadSpan(receipt.from, receipt.position)) && authorized();
  }
  function qualified(w: Window | undefined): w is Window {
    return !!w && w.binding === binding && !w.denied && w.verified === w.cut && history.witness(w.cut) === w.witness;
  }
  return {
    /** Only the trusted host drives this private work step. Progress is never served as a public count. */
    qualify(): 'pending' | 'ready' | 'unavailable' {
      if (!authorized()) return 'unavailable';
      return store.transaction(key, tx => {
        const state = tx.read() ?? {position:0, anchor:history.witness(0)!};
        if (history.witness(state.position) !== state.anchor) return 'unavailable';
        let w = state.window ?? {binding, cut:history.length, witness:history.witness(history.length)!, verified:state.position, denied:false};
        if (history.witness(w.cut) !== w.witness) return 'unavailable';
        if (w.binding !== binding) w = {...w, binding, verified:state.position, denied:false};
        if (w.denied) return 'unavailable';
        const end = Math.min(w.verified + inspectLimit, w.cut);
        if (!mayReadSpan(w.verified, end)) {
          tx.write({...state, window:{...w, denied:true}});
          return 'unavailable';
        }
        if (!authorized()) return 'unavailable';
        tx.write({...state, window:{...w, verified:end}});
        return end === w.cut ? 'ready' : 'pending';
      });
    },
    /** The trusted host persists this identity before the receiver requests its page. */
    issue(): string | undefined {
      if (!authorized()) return undefined;
      return store.transaction(key, tx => {
        const state = tx.read();
        if (!state || !qualified(state.window)) return undefined;
        if (state.window.issued) return state.window.issued;
        const id = crypto.randomUUID();
        tx.write({...state, window:{...state.window, issued:id}});
        return id;
      });
    },
    /** A delayed read can only recover its own outstanding delivery. */
    page(id: string, servingSession: InteractionSession = history.session): string {
      if (servingSession !== history.session || !authorized()) return unavailable;
      return store.transaction(key, tx => {
        const state = tx.read(), w = state?.window;
        if (!state || !qualified(w) || !id || w.issued !== id) return unavailable;
        if (w.pending) return authorized() ? w.pending.body : unavailable;
        const acts: Act[] = [];
        let through = state.position;
        let omittedOwn = 0;
        let body = readyBody(id, acts, through === w.cut, omittedOwn);
        const stop = Math.min(w.cut, through + inspectLimit);
        while (through < stop && acts.length < entryLimit) {
          const act = history.at(through);
          if (!act || !allowed(act)) return unavailable;
          let own = false;
          try { own = act.by !== 'unknown' && filter?.isOwn(act) === true; }
          catch { return unavailable; }
          if (!own) {
            const issue = admit(act);
            if (issue) {
              if (!authorized()) return unavailable;
              if (through === state.position) return issue;
              break;
            }
            acts.push(act);
          }
          const nextOmitted = omittedOwn + Number(own);
          const draft = readyBody(id, acts, through + 1 === w.cut, nextOmitted);
          if (encoder.encode(draft).length > byteLimit) {
            if (through === state.position) return authorized() ? tooLarge : unavailable;
            break;
          }
          through++;
          omittedOwn = nextOmitted;
          body = draft;
        }
        if (!authorized()) return unavailable;
        const pending = {id, from:state.position, through, body};
        tx.write({...state, window:{...w, pending}});
        return body;
      });
    },
    /** Host calls only after its own durable inbox/outbox transaction. */
    accept(id: string): 'accepted' | 'unavailable' {
      if (!authorized() || typeof id !== 'string' || id.length !== 36) return 'unavailable';
      return store.transaction(key, tx => {
        const receipt = tx.accepted(id);
        if (receipt) return mayRecover(receipt) ? 'accepted' : 'unavailable';
        const state = tx.read(), w = state?.window, p = w?.pending;
        if (!state || !qualified(w) || !p ||
            p.id !== id || p.from !== state.position || !authorized()) return 'unavailable';
        const position = {position:p.through, anchor:history.witness(p.through)!};
        tx.rememberAcceptance(id, {...position, from:p.from, binding});
        const {pending:_, issued:_issued, ...rest} = w;
        tx.write(p.through === w.cut ? position : {...position, window:rest});
        return 'accepted';
      });
    },
    dispose() { disposed = true; },
  };
}
