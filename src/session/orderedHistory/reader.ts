import { nativeEntries } from './nativeEntries.js';
import { recordById } from '../../log/log.js';
import type { InteractionSession } from '../session.js';
import type { OrderedHistory } from './journal.js';
import { annotateReversals } from './reversal.js';

type Act = NonNullable<ReturnType<OrderedHistory['at']>>;
export interface HistoryGrant {
  readonly session: InteractionSession;
  /** Stable authenticated reader and immutable host policy revision. */
  readonly reader: string;
  readonly revision: string;
  /** Optional immutable identity of an equivalent authorization proof, attested by the trusted host on reopen. */
  readonly proofIdentity?: string;
  allows(act: Readonly<Act>): boolean;
  /** Permit the derived relationship between two already allowed native rows in this policy revision. */
  readonly discloseSamePageReversal?: true;
}
type ReversalSpan = { fromAnchor: string; throughAnchor: string };
type Page = { id: string; from: number; through: number; body: string; reversal?: ReversalSpan };
type Window = { binding: string; cut: number; witness: string; verified: number; denied: boolean; issued?: string; pending?: Page };
type Position = {position: number; anchor: string};
type Acceptance = Position & {from: number; binding: string; reversal?: ReversalSpan};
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
/** Opt-in from a host that knows its receiving consumer's wire format. */
export interface NativeMatchConsumer {
  readonly format: 'native-match-v1';
  /** Identity of the authenticated receiving connection for this open. */
  readonly receiver: object;
  /** Current match-capable connection for this reader's route, or undefined when unadmitted. */
  currentReceiver(): object | undefined;
  /** Durable receiving-inbox evidence for this reader, exact delivery ID and complete bytes. */
  hasApplied(id: string, body: string): boolean;
  /** Admit only this receiver's store when it orders generation replacement with durable acceptance.
   * Complete any legacy cutover before returning true. */
  openPartition(legacyKey: string, matchKey: string, servingStore: ReaderStore): boolean;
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

// Check flat values before encoding them, so a large input cannot create an unbounded wire draft.
function flatValueIssue(value: unknown): string | undefined {
  if (typeof value === 'string' && value.length > byteLimit) return tooLarge;
  if (value === null || value === undefined) return;
  if (typeof value === 'number' && (!Number.isFinite(value) || Object.is(value, -0))) return unsupported;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') return;
  if (!Array.isArray(value)) return unsupported;
  if (value.length > byteLimit) return tooLarge;
  let units = value.length;
  for (let index = 0; index < value.length; index++) {
    if (!Object.hasOwn(value, index)) return unsupported;
    const item: unknown = value[index];
    if (typeof item === 'string') units += item.length;
    else if (typeof item === 'number') {
      if (!Number.isFinite(item) || Object.is(item, -0)) return unsupported;
    } else if (item !== null && typeof item !== 'boolean') return unsupported;
    if (units > byteLimit) return tooLarge;
  }
}

/** Only the indexed native match can introduce a match value on the wire. */
function projectAct(history: OrderedHistory, position: number, act: Act, matchEnabled: boolean): Act | string {
  let projected = act;
  for (const [key, value] of Object.entries(act)) {
    if (key === 'value' && value !== null && typeof value === 'object' && !Array.isArray(value)) {
      if (!matchEnabled || act.kind !== 'select') return unsupported;
      const row = nativeEntries.get(history)?.[position];
      if (row?.kind !== 'commit' || row.id !== act.id) return unsupported;
      const record = recordById(history.session.log, row.id);
      if (record?.kind !== 'match' || record.value !== value) return unsupported;
      const items: unknown = Object.getOwnPropertyDescriptor(value, 'values')?.value;
      if (!Array.isArray(items)) return unsupported;
      const issue = flatValueIssue(items);
      if (issue) return issue;
      const polarity = Object.getOwnPropertyDescriptor(value, 'exclude');
      if (polarity && typeof polarity.value !== 'boolean') return unsupported;
      // Build the typed wire body explicitly. Never serialize extra properties of the input object.
      projected = { ...act, value: { values: [...items], ...(polarity && { exclude: polarity.value }) } };
    } else {
      const issue = flatValueIssue(value);
      if (issue) return issue;
    }
  }
  return projected;
}

export function historyReaderKey(history: OrderedHistory, reader: string, revision: string, filterRevision?: string,
  format: 'viz.acts/1' | 'viz.acts/native-match-v1' = 'viz.acts/1'): string {
  const { stream, generation, dataRevision } = history.identity;
  return JSON.stringify([format, stream, generation, history.lineage, history.session.revision, dataRevision, reader, revision, filterRevision ?? null]);
}

export type OrdinaryReaderCut = Readonly<Position & { key: string; reader: string; revision: string; proofIdentity: string }>;

export function openHistoryReader(history: OrderedHistory, store: ReaderStore, current: () => HistoryGrant | undefined,
  filter?: { readonly revision: string; isOwn(act: Readonly<Act>): boolean }, matchConsumer?: NativeMatchConsumer) {
  return openReader(history, store, current, filter, matchConsumer);
}

/** Trusted host enrollment. The ordinary reader's public shape stays the same. */
export function openOrdinaryCutReader(history: OrderedHistory, store: ReaderStore, current: () => HistoryGrant | undefined) {
  let cut: () => OrdinaryReaderCut | undefined = () => undefined;
  const reader = openReader(history, store, current, undefined, undefined, read => { cut = read; });
  return { reader, cut: () => cut() };
}

function openReader(history: OrderedHistory, store: ReaderStore, current: () => HistoryGrant | undefined,
  filter?: { readonly revision: string; isOwn(act: Readonly<Act>): boolean }, matchConsumer?: NativeMatchConsumer,
  bindOrdinaryCut?: (read: () => OrdinaryReaderCut | undefined) => void) {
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
  const legacyKey = historyReaderKey(history, reader, revision, filterRevision);
  const matchEnabled = matchConsumer !== undefined;
  const key = matchEnabled
    ? historyReaderKey(history, reader, revision, filterRevision, 'viz.acts/native-match-v1') : legacyKey;
  const receiver = matchConsumer?.receiver;
  function receiverIsCurrent(): boolean {
    if (!matchConsumer) return true;
    try { return !!receiver && matchConsumer.currentReceiver() === receiver; }
    catch { return false; }
  }
  function applicationRecorded(consumer: NativeMatchConsumer, id: string, body: string): boolean {
    try { return consumer.hasApplied(id, body) === true; }
    catch { return false; }
  }
  if (matchEnabled && (matchConsumer.format !== 'native-match-v1' || !receiverIsCurrent() ||
      typeof matchConsumer.hasApplied !== 'function' || matchConsumer.openPartition(legacyKey, key, store) !== true)) {
    throw new Error('native match consumer or store partition unavailable');
  }
  let disposed = false;
  function authorized(): boolean {
    try {
      return history.complete && !disposed && receiverIsCurrent() && filter?.revision === filterRevision && current() === grant && grant.session === history.session &&
        grant.reader === reader && grant.revision === revision && grant.proofIdentity === proof;
    } catch { return false; }
  }
  function allowed(act: Act): boolean {
    try { return grant.allows(Object.freeze(act)) === true; } catch { return false; }
  }
  function mayReadSpan(from: number, through: number): boolean {
    for (let i = from; i < through; i++) {
      const act = history.at(i);
      if (!act || !allowed(act)) return false;
    }
    return true;
  }
  function permitsReversal(): boolean {
    try { return filter === undefined && grant.discloseSamePageReversal === true; }
    catch { return false; }
  }
  const reversalEnabled = permitsReversal();
  function mayDisclose(): boolean {
    return reversalEnabled && permitsReversal();
  }
  function matchesReversalSpan(span: ReversalSpan, from: number, through: number): boolean {
    return history.witness(from) === span.fromAnchor && history.witness(through) === span.throughAnchor;
  }
  function mayServeProtectedPage(page: Page, state: ReaderState, window: Window): boolean {
    const span = page.reversal!;
    return page.id === window.issued && page.from === state.position && page.through > page.from &&
      page.through <= window.cut && span.fromAnchor === state.anchor &&
      matchesReversalSpan(span, page.from, page.through) && mayDisclose() && authorized();
  }
  function mayRecover(receipt: Acceptance): boolean {
    if (!Number.isSafeInteger(receipt.from) || !Number.isSafeInteger(receipt.position) ||
        receipt.from < 0 || receipt.position < receipt.from || receipt.position - receipt.from > inspectLimit ||
        history.witness(receipt.position) !== receipt.anchor) return false;
    // A new live binding must establish permission for the ORIGINAL offered span, including filtered acts.
    return (receipt.binding === binding || mayReadSpan(receipt.from, receipt.position)) &&
      (receipt.reversal === undefined ||
        (matchesReversalSpan(receipt.reversal, receipt.from, receipt.position) && mayDisclose())) && authorized();
  }
  function qualified(w: Window | undefined): w is Window {
    return !!w && w.binding === binding && !w.denied && w.verified === w.cut && history.witness(w.cut) === w.witness;
  }
  bindOrdinaryCut?.(() => {
    if (!proof || matchEnabled || filter !== undefined || reversalEnabled || permitsReversal() || !authorized()) return undefined;
    return store.transaction(key, tx => {
      const state = tx.read();
      const tail = history.length;
      if (!state || state.window !== undefined || state.position !== tail ||
          history.witness(tail) !== state.anchor || !mayReadSpan(0, tail) || !authorized()) return undefined;
      return Object.freeze({ key, reader, revision, proofIdentity: proof, position: state.position, anchor: state.anchor });
    });
  });
  return {
    /** Only the trusted host drives this private work step. Progress is never served as a public count. */
    qualify(): 'pending' | 'ready' | 'unavailable' {
      if (!authorized()) return 'unavailable';
      return store.transaction(key, tx => {
        const state = tx.read() ?? {position:0, anchor:history.witness(0)!};
        if (history.witness(state.position) !== state.anchor) return 'unavailable';
        let w = state.window ?? {binding, cut:history.length, witness:history.witness(history.length)!, verified:state.position, denied:false};
        if (history.witness(w.cut) !== w.witness ||
            (w.pending?.reversal !== undefined && !mayServeProtectedPage(w.pending, state, w))) return 'unavailable';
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
        const { pending, issued } = state.window;
        if (pending?.reversal !== undefined && !mayServeProtectedPage(pending, state, state.window)) return undefined;
        if (issued) return issued;
        const id = crypto.randomUUID();
        tx.write({...state, window:{...state.window, issued:id}});
        return id;
      });
    },
    /** A delayed read can only recover its own outstanding delivery. */
    page(id: string, servingSession: InteractionSession = history.session): string {
      if (servingSession !== history.session || !authorized()) return unavailable;
      const result = store.transaction(key, tx => {
        const state = tx.read(), w = state?.window;
        if (!state || !qualified(w) || !id || w.issued !== id) return unavailable;
        if (w.pending) {
          const permitted = w.pending.reversal === undefined ? authorized() : mayServeProtectedPage(w.pending, state, w);
          return permitted ? w.pending.body : unavailable;
        }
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
            const projected = projectAct(history, through, act, matchEnabled);
            if (typeof projected === 'string') {
              if (!authorized()) return unavailable;
              if (through === state.position) return projected;
              break;
            }
            acts.push(projected);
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
        const pending: Page = {id, from:state.position, through, body};
        // Only the last successful serialization contains exactly the delivered rows.
        if (mayDisclose()) {
          if (!authorized()) return unavailable;
          const annotated = annotateReversals(history, state.position, body);
          if (annotated !== undefined && encoder.encode(annotated).length <= byteLimit) {
            const throughAnchor = history.witness(through)!;
            pending.reversal = {fromAnchor:state.anchor, throughAnchor};
            if (!mayServeProtectedPage(pending, state, w)) return unavailable;
            pending.body = annotated;
          }
        }
        if (!authorized()) return unavailable;
        tx.write({...state, window:{...w, pending}});
        return pending.body;
      });
      return matchConsumer && !authorized() ? unavailable : result;
    },
    /** Host calls only after its own durable inbox/outbox transaction. */
    accept(id: string): 'accepted' | 'unavailable' {
      if (!authorized() || typeof id !== 'string' || id.length !== 36) return 'unavailable';
      const outcome = store.transaction<'accepted' | 'unavailable'>(key, tx => {
        const receipt = tx.accepted(id);
        if (receipt) return mayRecover(receipt) ? 'accepted' : 'unavailable';
        const state = tx.read(), w = state?.window, p = w?.pending;
        if (!state || !qualified(w) || !p ||
            p.id !== id || p.from !== state.position || !authorized() ||
            (p.reversal !== undefined && !mayServeProtectedPage(p, state, w))) return 'unavailable';
        if (matchConsumer && (!applicationRecorded(matchConsumer, id, p.body) || !authorized())) return 'unavailable';
        const position = {position:p.through, anchor:history.witness(p.through)!};
        tx.rememberAcceptance(id, {...position, from:p.from, binding,
          ...(p.reversal === undefined ? {} : {reversal:p.reversal})});
        const {pending:_, issued:_issued, ...rest} = w;
        tx.write(p.through === w.cut ? position : {...position, window:rest});
        return 'accepted';
      });
      return matchConsumer && !authorized() ? 'unavailable' : outcome;
    },
    dispose() { disposed = true; },
  };
}
