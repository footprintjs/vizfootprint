import { nativeEntries, nativeHistoryOwners } from './nativeEntries.js';
import { recordById } from '../../log/log.js';
import type { InteractionSession } from '../session.js';
import type { OrderedHistory } from './journal.js';
import { annotateReversals } from './reversal.js';
import { undoRows } from './recording.js';
import { annotateNativeUndo } from './undo/projection.js';
import { linkNeedsProof, projectNativeLink } from './link/projection.js';
import { openOmissionProjection, type OmissionSpan, type ValueOmissionGrant } from './valueOmission/projection.js';
import { bindOmissionJoin, type OmissionJoinCustody } from './valueOmission/joinAdmission.js';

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
  /** Separately authorize a native undo reference between already admitted rows. */
  readonly discloseNativeUndo?: true;
}
type ReversalSpan = { fromAnchor: string; throughAnchor: string };
type Disclosure = { reversal?: ReversalSpan; undo?: ReversalSpan; link?: ReversalSpan; omission?: OmissionSpan };
type Page = { id: string; from: number; through: number; body: string } & Disclosure;
type Window = { binding: string; cut: number; witness: string; verified: number; denied: boolean; issued?: string; pending?: Page };
type Position = { position: number; anchor: string; omissionInbox?: string; omissionBinding?: string; omissionTransition?: string };
type AcceptedApplication = { readonly id: string; readonly body: string };
type Acceptance = Position & {from: number; binding: string; ordinaryApplication?: OrdinaryApplication; undoApplication?: AcceptedApplication;
  linkApplication?: AcceptedApplication; omissionApplication?: AcceptedApplication} & Disclosure;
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
interface OrderedReceiver {
  /** Identity of the authenticated receiving connection for this open. */
  readonly receiver: object;
  /** Current compatible connection for this reader's route, or undefined when unadmitted. */
  currentReceiver(): object | undefined;
  /** Durable receiving-inbox evidence for this reader, exact delivery ID and complete bytes. */
  hasApplied(id: string, body: string): boolean;
  /** Admit only this receiver's store when it orders generation replacement with durable acceptance.
   * Complete any required legacy cutover before returning true. */
  openPartition(legacyKey: string, newKey: string, servingStore: ReaderStore): boolean;
}
export interface NativeMatchConsumer extends OrderedReceiver {
  readonly format: 'native-match-v1';
}
/** A fresh binding and inbox for one native undo wire format. It never transfers legacy state. */
export interface NativeUndoConsumer extends OrderedReceiver {
  readonly format: 'native-undo-v1';
}
/** Independent link-capable partition. Its host never transfers ordinary or match state. */
export interface NativeLinkConsumer extends OrderedReceiver {
  readonly format: 'native-link-v1';
}
type Consumer = NativeMatchConsumer | NativeUndoConsumer | NativeLinkConsumer;
export interface ValueOmissionConsumer extends OrderedReceiver {
  readonly format: 'value-omission-v1';
  /** Durable inbox identity. Replacing the current connection does not replace its inbox. */
  readonly inboxId: string;
}
type ServingConsumer = Consumer | ValueOmissionConsumer;

const unavailable = JSON.stringify({status:'unavailable'}, null, 1);
const tooLarge = JSON.stringify({status:'unavailable', reason:'entry-too-large'}, null, 1);
const unsupported = JSON.stringify({status:'unavailable', reason:'unsupported-value'}, null, 1);
const encoder = new TextEncoder();
const byteLimit = 8192;
const entryLimit = 20;
const inspectLimit = 256;
const readyBody = (id: string, acts: readonly object[], done: boolean, omittedOwn: number) =>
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

/** Project structured values only for the corresponding native delivery format. */
function projectAct(history: OrderedHistory, position: number, act: Act, matchEnabled: boolean, linkEnabled: boolean): Act | string {
  if (linkEnabled && linkNeedsProof(act)) {
    const link = projectNativeLink(history, position, act, byteLimit);
    if (link === undefined) return unsupported;
    if (link === 'too-large') return tooLarge;
    // The native projection supplies fixed commit metadata and has already bounded the edge ID.
    return { ...act, value: link };
  }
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

export function historyReaderKey(history: Pick<OrderedHistory, 'session' | 'identity' | 'lineage'>, reader: string, revision: string, filterRevision?: string,
  format: 'viz.acts/1' | 'viz.acts/native-match-v1' | 'viz.acts/native-undo-v1' | 'viz.acts/native-link-v1' | 'viz.acts/value-omission-v1' = 'viz.acts/1'): string {
  const { stream, generation, dataRevision } = history.identity;
  return JSON.stringify([format, stream, generation, history.lineage, history.session.revision, dataRevision, reader, revision, filterRevision ?? null]);
}

export type OrdinaryReaderCut = Readonly<Position & { key: string; reader: string; revision: string; proofIdentity: string }>;

export function openHistoryReader(history: OrderedHistory, store: ReaderStore, current: () => HistoryGrant | undefined,
  filter?: { readonly revision: string; isOwn(act: Readonly<Act>): boolean }, consumer?: Consumer) {
  return openReader(history, store, current, filter, consumer).reader;
}

/** Standalone enrollment on an exact native history. A new partition starts at genesis. */
export function openValueOmissionReader(history: OrderedHistory, store: ReaderStore,
  current: () => ValueOmissionGrant | undefined, consumer: ValueOmissionConsumer) {
  if (consumer.format !== 'value-omission-v1') throw new Error('value omission receiver format unavailable');
  return openReader(history, store, current, undefined, consumer).reader;
}

// Called inside the verified join owner's host gate after durable publication.
export function openJoinedValueOmissionReader(history: OrderedHistory, store: ReaderStore,
  current: () => ValueOmissionGrant | undefined, consumer: ValueOmissionConsumer, custody: OmissionJoinCustody, recovery: OrdinaryRecovery) {
  const {reader, pendingApplication} = openReader(history, store, current, undefined, consumer, recovery, custody);
  return {...reader, pendingApplication};
}

type OrdinarySpan = Readonly<{
  key: string; id: string; from: number; through: number; fromAnchor: string; anchor: string;
}>;
export type OrdinaryApplication = OrdinarySpan & Readonly<{ body: string }>;

export interface OrdinaryRecovery {
  /** The enrolled host verifies exact application before accepting or recovering a receipt. */
  readonly hasApplied: (delivery: OrdinaryApplication) => boolean;
  /** Authoritative inbox absence before a previously issued ID can gain its first body. */
  readonly mayCreatePage: (delivery: OrdinarySpan) => boolean;
}

/** Trusted host enrollment. The ordinary reader's public shape stays the same. */
export function openOrdinaryCutReader(history: OrderedHistory, store: ReaderStore, current: () => HistoryGrant | undefined,
  recovery?: OrdinaryRecovery) {
  return openReader(history, store, current, undefined, undefined, recovery);
}

function openReader(history: OrderedHistory, store: ReaderStore, current: () => HistoryGrant | ValueOmissionGrant | undefined,
  filter?: { readonly revision: string; isOwn(act: Readonly<Act>): boolean }, consumer?: ServingConsumer,
  recovery?: OrdinaryRecovery, joinCustody?: OmissionJoinCustody) {
  const linkEnabled = consumer?.format === 'native-link-v1';
  const linkOwner = linkEnabled ? nativeHistoryOwners.get(history) : undefined;
  const initial = current();
  const validKey = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 256;
  const omissionConsumer = consumer?.format === 'value-omission-v1' ? consumer : undefined;
  const omission = omissionConsumer && initial && 'decide' in initial && typeof initial.decide === 'function' &&
    validKey(initial.proofIdentity) && validKey(omissionConsumer.inboxId)
    ? openOmissionProjection(history, initial, omissionConsumer.inboxId, byteLimit) : undefined;
  if (omissionConsumer && (!omission || filter)) throw new Error('value omission grant or native history unavailable');
  const view = omission?.owner ?? linkOwner ?? history;
  if (!initial || initial.session !== view.session || !validKey(initial.reader) || !validKey(initial.revision) ||
      (initial.proofIdentity !== undefined && !validKey(initial.proofIdentity))) throw new Error('history grant unavailable');
  const grant = initial;
  const reader = grant.reader, revision = grant.revision;
  if (filter && !validKey(filter.revision)) throw new Error('history filter needs a revision');
  const proof = grant.proofIdentity;
  const binding = proof ? 'attested:' + proof : 'live:' + crypto.randomUUID();
  const filterRevision = filter?.revision;
  const legacyKey = historyReaderKey(view, reader, revision, filterRevision);
  const matchEnabled = consumer?.format === 'native-match-v1';
  const undoEnabled = consumer?.format === 'native-undo-v1';
  const key = matchEnabled
    ? historyReaderKey(view, reader, revision, filterRevision, 'viz.acts/native-match-v1')
    : undoEnabled ? historyReaderKey(view, reader, revision, filterRevision, 'viz.acts/native-undo-v1')
    : linkEnabled ? historyReaderKey(view, reader, revision, filterRevision, 'viz.acts/native-link-v1')
    : omission ? historyReaderKey(view, reader, revision, undefined, 'viz.acts/value-omission-v1') : legacyKey;
  const receiver = consumer?.receiver;
  const joined = joinCustody && omission && bindOmissionJoin(joinCustody, view, key, reader, proof, omission.inboxId, receiver);
  if (joinCustody && (!joined || typeof recovery?.hasApplied !== 'function')) throw new Error('joined omission transition unavailable');
  function receiverIsCurrent(): boolean {
    if (!consumer) return true;
    try { return !!receiver && consumer.currentReceiver() === receiver && (!omission || omissionConsumer?.inboxId === omission.inboxId); }
    catch { return false; }
  }
  function applicationRecorded(consumer: ServingConsumer, id: string, body: string): boolean {
    try { return consumer.hasApplied(id, body) === true; }
    catch { return false; }
  }
  if (consumer && ((!matchEnabled && !undoEnabled && !linkEnabled && !omission) ||
      (linkEnabled && (filter !== undefined || !linkOwner)) ||
      (undoEnabled && (filter !== undefined || nativeEntries.get(history) !== undoRows(view.session) ||
        nativeEntries.get(history) === undefined)) || !receiverIsCurrent() ||
      typeof consumer.hasApplied !== 'function' || (!joined && consumer.openPartition(legacyKey, key, store) !== true))) {
    throw new Error(undoEnabled ? 'native undo consumer or store partition unavailable' :
      linkEnabled ? 'native link consumer or store partition unavailable' :
      omission ? 'value omission consumer or store partition unavailable' : 'native match consumer or store partition unavailable');
  }
  let disposed = false;
  function authorized(): boolean {
    try {
      // Omission readers can be disposed synchronously by a host lookup.
      return view.complete && !disposed && (!joined || joined.current()) &&
        receiverIsCurrent() && filter?.revision === filterRevision && current() === grant &&
        grant.session === view.session && grant.reader === reader && grant.revision === revision && grant.proofIdentity === proof &&
        (!omission || !disposed);
    } catch { return false; }
  }
  function allowed(act: Act): boolean {
    try { return 'allows' in grant && grant.allows(Object.freeze(act)) === true; } catch { return false; }
  }
  function mayReadSpan(from: number, through: number): boolean {
    for (let i = from; i < through; i++) {
      if (omission) {
        if (!omission.permits(i)) return false;
      } else {
        const act = view.at(i);
        if (!act || !allowed(act)) return false;
      }
    }
    return true;
  }
  function permitsReversal(): boolean {
    try { return filter === undefined && 'discloseSamePageReversal' in grant && grant.discloseSamePageReversal === true; }
    catch { return false; }
  }
  const reversalEnabled = permitsReversal();
  function mayDisclose(): boolean {
    return reversalEnabled && permitsReversal();
  }
  function permitsUndo(): boolean {
    try { return undoEnabled && 'discloseNativeUndo' in grant && grant.discloseNativeUndo === true; }
    catch { return false; }
  }
  const undoDisclosedAtOpen = permitsUndo();
  function mayDiscloseUndo(): boolean {
    return undoDisclosedAtOpen && permitsUndo();
  }
  function matchesReversalSpan(span: ReversalSpan, from: number, through: number): boolean {
    return view.witness(from) === span.fromAnchor && view.witness(through) === span.throughAnchor;
  }
  function protectedPage(page: Disclosure | undefined): boolean {
    return !!omission || linkEnabled || page?.reversal !== undefined || page?.undo !== undefined;
  }
  function mayServeLinkSpan(span: ReversalSpan | undefined, from: number, through: number): boolean {
    if (!span || !Number.isSafeInteger(from) || !Number.isSafeInteger(through) ||
        from < 0 || through < from || through - from > entryLimit || !matchesReversalSpan(span, from, through)) return false;
    for (let position = from; position < through; position++) {
      const act = view.at(position);
      if (!act || !allowed(act)) return false;
      if (linkNeedsProof(act)) {
        const value = projectNativeLink(history, position, act, byteLimit);
        if (!value || value === 'too-large') return false;
      }
    }
    return true;
  }
  function readyBodyMatches(id: string, body: unknown): body is string {
    if (typeof body !== 'string' || body.length > byteLimit || encoder.encode(body).length > byteLimit) return false;
    try {
      const page = JSON.parse(body);
      return page?.status === 'ready' && page.delivery === id;
    } catch { return false; }
  }
  function mayDiscloseSpan(page: Disclosure, from: number, through: number): boolean {
    return (!omission || omission.recheck(from, through, page.omission, entryLimit)) &&
      (!linkEnabled || mayServeLinkSpan(page.link, from, through)) &&
      (page.reversal === undefined || (matchesReversalSpan(page.reversal, from, through) && mayDisclose())) &&
      (page.undo === undefined || (matchesReversalSpan(page.undo, from, through) && mayDiscloseUndo())) && authorized();
  }
  function mayServeProtectedPage(page: Page, state: ReaderState, window: Window): boolean {
    return page.id === window.issued && page.from === state.position &&
      ((linkEnabled || omission) ? page.through >= page.from : page.through > page.from) &&
      ((!linkEnabled && !omission) || readyBodyMatches(page.id, page.body)) &&
      page.through <= window.cut && view.witness(page.from) === state.anchor &&
      mayDiscloseSpan(page, page.from, page.through);
  }
  function mayRecover(receipt: Acceptance): boolean {
    if (!Number.isSafeInteger(receipt.from) || !Number.isSafeInteger(receipt.position) ||
        receipt.from < 0 || receipt.position < receipt.from || receipt.position - receipt.from > inspectLimit ||
        view.witness(receipt.position) !== receipt.anchor) return false;
    // A new live binding must establish permission for the ORIGINAL offered span, including filtered acts.
    return (omission ? receipt.binding === binding && currentPosition(receipt) &&
        (!joined || receipt.from >= joined.position)
      : receipt.binding === binding || mayReadSpan(receipt.from, receipt.position)) &&
      mayDiscloseSpan(receipt, receipt.from, receipt.position);
  }
  function ordinarySpan(id: string, from: number, through: number): OrdinarySpan | undefined {
    const fromAnchor = view.witness(from), anchor = view.witness(through);
    return fromAnchor && anchor ? { key, id, from, through, fromAnchor, anchor } : undefined;
  }
  function verifyOrdinary<T extends OrdinarySpan>(verify: (delivery: T) => boolean, delivery: T | undefined): boolean {
    try {
      return delivery !== undefined && verify(Object.freeze(delivery)) === true && authorized();
    } catch { return false; }
  }
  function ordinaryApplication(id: string, from: number, through: number, body: unknown): OrdinaryApplication | undefined {
    const span = ordinarySpan(id, from, through);
    return span && readyBodyMatches(id, body) ? { ...span, body } : undefined;
  }
  function recoverApplication(id: string, receipt: Acceptance): boolean {
    if (!recovery) return true;
    const saved = receipt.ordinaryApplication;
    const expected = ordinaryApplication(id, receipt.from, receipt.position, saved?.body);
    return !!saved && !!expected && saved.key === key && saved.id === id &&
      saved.from === expected.from && saved.through === expected.through &&
      saved.fromAnchor === expected.fromAnchor && saved.anchor === expected.anchor &&
      verifyOrdinary(recovery.hasApplied, expected);
  }
  const protectReturn = undoEnabled || linkEnabled || !!omission;
  const positionAt = (position: number): Position => ({position, anchor:view.witness(position)!,
    ...(omission && {omissionInbox:omission.inboxId, omissionBinding:binding}),
    ...(joined && {omissionTransition:joined.transitionId})});
  const currentPosition = (state: Position) => !omission ||
    (state.omissionInbox === omission.inboxId && state.omissionBinding === binding && state.omissionTransition === joined?.transitionId &&
      Number.isSafeInteger(state.position) && state.position >= (joined?.position ?? 0) &&
      state.position <= view.length && view.witness(state.position) === state.anchor);
  if (joined && (!authorized() || !store.transaction(key, tx => {
    const state = tx.read();
    return state !== undefined && currentPosition(state);
  }) || !authorized())) throw new Error('joined omission partition unavailable');
  function qualified(w: Window | undefined): w is Window {
    return !!w && w.binding === binding && !w.denied && w.verified === w.cut && view.witness(w.cut) === w.witness;
  }
  function cut(): OrdinaryReaderCut | undefined {
    if (!proof || consumer || filter !== undefined || reversalEnabled || permitsReversal() || !authorized()) return undefined;
    return store.transaction(key, tx => {
      const state = tx.read();
      const tail = view.length;
      if (!state || state.window !== undefined || state.position !== tail ||
          view.witness(tail) !== state.anchor || !mayReadSpan(0, tail) || !authorized()) return undefined;
      return Object.freeze({ key, reader, revision, proofIdentity: proof, position: state.position, anchor: state.anchor });
    });
  }
  const readerDoor = {
    /** Only the trusted host drives this private work step. Progress is never served as a public count. */
    qualify(): 'pending' | 'ready' | 'unavailable' {
      if (!authorized()) return 'unavailable';
      const outcome = store.transaction<'pending' | 'ready' | 'unavailable'>(key, tx => {
        const state: ReaderState | undefined = tx.read() ?? (joined ? undefined : positionAt(0));
        if (!state || !currentPosition(state) || view.witness(state.position) !== state.anchor) return 'unavailable';
        let w = state.window ?? {binding, cut:view.length, witness:view.witness(view.length)!, verified:state.position, denied:false};
        if (view.witness(w.cut) !== w.witness ||
            (w.pending && protectedPage(w.pending) && !mayServeProtectedPage(w.pending, state, w))) return 'unavailable';
        if (w.binding !== binding) {
          if (omission) return 'unavailable';
          w = {...w, binding, verified:state.position, denied:false};
        }
        if (w.denied) return 'unavailable';
        const end = Math.min(w.verified + inspectLimit, w.cut);
        if (!mayReadSpan(w.verified, end)) {
          if (!omission || (!disposed && (!joined || authorized()))) tx.write({...state, window:{...w, denied:true}});
          return 'unavailable';
        }
        if (!authorized()) return 'unavailable';
        tx.write({...state, window:{...w, verified:end}});
        return end === w.cut ? 'ready' : 'pending';
      });
      return omission && disposed ? 'unavailable' : outcome;
    },
    /** The trusted host persists this identity before the receiver requests its page. */
    issue(): string | undefined {
      if (!authorized()) return undefined;
      let protectedDelivery: Page | undefined;
      const id = store.transaction(key, tx => {
        const state = tx.read();
        if (!state || !currentPosition(state) || !qualified(state.window)) return undefined;
        const { pending, issued } = state.window;
        if (pending && protectedPage(pending)) {
          if (!mayServeProtectedPage(pending, state, state.window)) return undefined;
          protectedDelivery = pending;
        }
        if (linkEnabled && !pending && state.position < state.window.cut) {
          const first = view.at(state.position);
          if (!first || !allowed(first) ||
              (linkNeedsProof(first) && projectNativeLink(history, state.position, first, byteLimit) === undefined) ||
              !authorized()) return undefined;
        }
        if (omission && !pending && state.position < state.window.cut &&
            (!omission.permits(state.position) || !authorized())) return undefined;
        if (issued) return issued;
        if (omission && (disposed || (joined && state.position === state.window.cut && !authorized()))) return undefined;
        const id = crypto.randomUUID();
        tx.write({...state, window:{...state.window, issued:id}});
        return id;
      });
      if (protectReturn && (!authorized() || (protectedDelivery &&
          !mayDiscloseSpan(protectedDelivery, protectedDelivery.from, protectedDelivery.through)))) return undefined;
      return id;
    },
    /** A delayed read can only recover its own outstanding delivery. */
    page(id: string, servingSession: InteractionSession = view.session): string {
      if (servingSession !== view.session || !authorized()) return unavailable;
      let served: Page | undefined;
      const result = store.transaction(key, tx => {
        const state = tx.read(), w = state?.window;
        if (!state || !currentPosition(state) || !qualified(w) || !id || w.issued !== id) return unavailable;
        if (w.pending) {
          const permitted = protectedPage(w.pending) ? mayServeProtectedPage(w.pending, state, w) : authorized();
          if (!permitted) return unavailable;
          served = w.pending;
          return w.pending.body;
        }
        if (recovery && !joined && !verifyOrdinary(recovery.mayCreatePage, ordinarySpan(id, state.position, w.cut))) return unavailable;
        const acts: object[] = [];
        const proofRows: OmissionSpan['rows'][number][] = [];
        let through = state.position;
        let omittedOwn = 0;
        let body = readyBody(id, acts, through === w.cut, omittedOwn);
        const stop = Math.min(w.cut, through + inspectLimit);
        while (through < stop && acts.length < entryLimit) {
          if (omission) {
            const done = through + 1 === w.cut;
            const fits = (row: object) => Object.entries(row).every(([key, value]) =>
              key === 'value' || value === null || value === undefined || typeof value === 'boolean' ||
              (typeof value === 'number' && Number.isSafeInteger(value)) ||
              (typeof value === 'string' && value.length <= byteLimit)) &&
              encoder.encode(readyBody(id, [row], done, 0)).length <= byteLimit;
            const projected = omission.project(through, fits, authorized);
            if (projected === 'unavailable') return unavailable;
            const draft = projected && fits(projected.act) ? readyBody(id, [...acts, projected.act], done, 0) : undefined;
            if (!projected || !draft || encoder.encode(draft).length > byteLimit) {
              if (through === state.position) return unavailable;
              break;
            }
            acts.push(projected.act);
            proofRows.push(projected.proof);
            through++;
            body = draft;
            continue;
          }
          const act = view.at(through);
          if (!act || !allowed(act)) return unavailable;
          let own = false;
          try { own = act.by !== 'unknown' && filter?.isOwn(act) === true; }
          catch { return unavailable; }
          if (!own) {
            const projected = projectAct(history, through, act, matchEnabled, linkEnabled);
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
        if (omission) {
          pending.omission = omission.span(state.position, through, proofRows);
          if (!mayServeProtectedPage(pending, state, w)) return unavailable;
        }
        if (linkEnabled) {
          pending.link = {fromAnchor:state.anchor, throughAnchor:view.witness(through)!};
          if (!mayServeProtectedPage(pending, state, w)) return unavailable;
        }
        // Only the last successful serialization contains exactly the delivered rows.
        if (mayDisclose()) {
          if (!authorized()) return unavailable;
          const annotated = annotateReversals(history, state.position, body, linkOwner?.log);
          if (annotated !== undefined && encoder.encode(annotated).length <= byteLimit) {
            const throughAnchor = view.witness(through)!;
            pending.reversal = {fromAnchor:state.anchor, throughAnchor};
            if (!mayServeProtectedPage(pending, state, w)) return unavailable;
            pending.body = annotated;
          }
        }
        if (mayDiscloseUndo()) {
          if (!authorized()) return unavailable;
          const annotated = annotateNativeUndo(history, state.position, pending.body);
          if (annotated !== undefined && encoder.encode(annotated).length <= byteLimit) {
            pending.undo = {fromAnchor:state.anchor, throughAnchor:view.witness(through)!};
            if (!mayServeProtectedPage(pending, state, w)) return unavailable;
            pending.body = annotated;
          }
        }
        if (!authorized()) return unavailable;
        tx.write({...state, window:{...w, pending}});
        served = pending;
        return pending.body;
      });
      if (protectReturn && served && !mayDiscloseSpan(served, served.from, served.through)) return unavailable;
      return consumer && !authorized() ? unavailable : result;
    },
    /** Host calls only after its own durable inbox/outbox transaction. */
    accept(id: string): 'accepted' | 'unavailable' {
      if (!authorized() || typeof id !== 'string' || id.length !== 36) return 'unavailable';
      let served: Acceptance | undefined;
      const outcome = store.transaction<'accepted' | 'unavailable'>(key, tx => {
        const receipt = tx.accepted(id);
        if (receipt) {
          if (joined) {
            const state = tx.read();
            if (!state || !currentPosition(state) || state.position < receipt.position) return 'unavailable';
          }
          if (!mayRecover(receipt) || !recoverApplication(id, receipt)) return 'unavailable';
          if (consumer?.format === 'native-undo-v1') {
            const application = receipt.undoApplication;
            if (application?.id !== id || typeof application.body !== 'string' || application.body.length > byteLimit ||
                encoder.encode(application.body).length > byteLimit || !applicationRecorded(consumer, id, application.body)) return 'unavailable';
          }
          if (consumer?.format === 'native-link-v1') {
            const application = receipt.linkApplication;
            if (application?.id !== id || !readyBodyMatches(id, application.body) ||
                !applicationRecorded(consumer, id, application.body) ||
                !mayDiscloseSpan(receipt, receipt.from, receipt.position)) return 'unavailable';
          }
          if (omissionConsumer && !joined) {
            const application = receipt.omissionApplication;
            if (application?.id !== id || !readyBodyMatches(id, application.body) ||
                !applicationRecorded(omissionConsumer, id, application.body)) return 'unavailable';
          }
          served = receipt;
          return 'accepted';
        }
        const state = tx.read(), w = state?.window, p = w?.pending;
        if (!state || !currentPosition(state) || !qualified(w) || !p ||
            p.id !== id || p.from !== state.position || !authorized() ||
            (protectedPage(p) && !mayServeProtectedPage(p, state, w))) return 'unavailable';
        const application = recovery && ordinaryApplication(id, p.from, p.through, p.body);
        if (recovery && !verifyOrdinary(recovery.hasApplied, application)) return 'unavailable';
        if (consumer && ((!joined && !applicationRecorded(consumer, id, p.body)) || !authorized())) return 'unavailable';
        if (protectReturn && !mayDiscloseSpan(p, p.from, p.through)) return 'unavailable';
        const position = positionAt(p.through);
        served = {...position, from:p.from, binding,
          // Only opted-in recovery retains the bounded body for exact inbox readback.
          ...(application && {ordinaryApplication:application}),
          ...(undoEnabled && {undoApplication:{id:p.id, body:p.body}}),
          ...(linkEnabled && {linkApplication:{id:p.id, body:p.body}, link:p.link}),
          ...(omission && {omission:p.omission, ...(!joined && {omissionApplication:{id:p.id, body:p.body}})}),
          ...(p.reversal === undefined ? {} : {reversal:p.reversal}),
          ...(p.undo === undefined ? {} : {undo:p.undo})};
        tx.rememberAcceptance(id, served);
        const {pending:_, issued:_issued, ...rest} = w;
        tx.write(p.through === w.cut ? position : {...position, window:rest});
        return 'accepted';
      });
      if (protectReturn && served && !mayDiscloseSpan(served, served.from, served.position)) return 'unavailable';
      return consumer && !authorized() ? 'unavailable' : outcome;
    },
    dispose() { disposed = true; },
  };
  function pendingApplication(id: string): Readonly<OrdinaryApplication> | undefined {
    if (!recovery || !authorized()) return;
    const delivery = store.transaction(key, tx => {
      const state = tx.read(), window = state?.window, page = window?.pending;
      if (!state || !currentPosition(state) || !qualified(window) || !page ||
          window.issued !== id || page.id !== id || page.from !== state.position ||
          view.witness(page.from) !== state.anchor ||
          (protectedPage(page) ? !mayServeProtectedPage(page, state, window) : !mayReadSpan(page.from, page.through))) return;
      return ordinaryApplication(id, page.from, page.through, page.body);
    });
    return delivery && authorized() ? Object.freeze(delivery) : undefined;
  }
  return { reader: readerDoor, cut, pendingApplication };
}
