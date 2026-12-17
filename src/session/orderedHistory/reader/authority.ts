import type { ReceiverFormat } from '../../formatNames.js';
import type { OrderedHistory } from '../journal.js';
import type {
  ReaderStore, ReversalSpan, Disclosure, Page, ReaderState, Window, Acceptance, OrdinarySpan,
  OrdinaryApplication, Position,
} from '../readerStore.js';
import type { HistoryGrant, Act, OrdinaryRecovery, OrdinaryReaderCut } from './contracts.js';
import { type ValueOmissionGrant, openOmissionProjection } from '../valueOmission/projection.js';
import type { ServingConsumer } from '../receivers.js';
import { type OmissionJoinCustody, bindOmissionJoin } from '../valueOmission/joinAdmission.js';
import { refuse, storeRefusal, receiverRefusal } from '../versionRefusal.js';
import { viewRefusal } from '../readerRecords.js';
import { nativeHistoryOwners, nativeEntries } from '../nativeEntries.js';
import { byteLimit, encoder } from '../delivery/bodies.js';
import { historyReaderKey, acceptanceKeyRefusal } from '../readerKey.js';
import { projectVersionOne } from '../delivery/versionOne.js';
import { projectOrdinary } from '../delivery/ordinary.js';
import { undoRows } from '../recording.js';
import { linkNeedsProof, projectNativeLink } from '../link/projection.js';

export const entryLimit = 20;
export const inspectLimit = 256;

/** `accepts` is the door's own list of receiver formats. A door that must have a receiver says so with `needsReceiver`. */
export function readerAuthority(accepts: readonly ReceiverFormat[], history: OrderedHistory, store: ReaderStore, current: () => HistoryGrant | ValueOmissionGrant | undefined, filter?: { readonly revision: string; isOwn(act: Readonly<Act>): boolean }, consumer?: ServingConsumer, recovery?: OrdinaryRecovery, joinCustody?: OmissionJoinCustody, needsReceiver = false) {
  // In words, and before the store is touched: a view that cannot be placed or that waits, no store, a receiver this door does not serve.
  refuse(viewRefusal(history) ?? storeRefusal(store) ??
    (consumer || needsReceiver ? receiverRefusal(consumer, accepts) : undefined));
  const linkEnabled = consumer?.format === 'native-link';
  const linkOwner = linkEnabled ? nativeHistoryOwners.get(history) : undefined;
  const initial = current();
  const validKey = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 256;
  const omissionConsumer = consumer?.format === 'value-omission' ? consumer : undefined;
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
  const matchEnabled = consumer?.format === 'native-match';
  const undoEnabled = consumer?.format === 'native-undo';
  // THE ONE CHOICE OF PROJECTION, by door: the ordinary reader gets the ordinary projection; a receiver gets the
  // projection of its format's version (every receiver format is at version 1). Value omission has its own.
  const project = (position: number, act: Act): Act | string => consumer
    ? projectVersionOne(history, position, act, matchEnabled, linkEnabled)
    : projectOrdinary(history, position, act);
  // A value-omission reader has no filter (refused above), so every partition takes the same pieces.
  const key = consumer ? historyReaderKey(view, reader, revision, filterRevision, consumer.format) : legacyKey;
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
  if (consumer && ((linkEnabled && (filter !== undefined || !linkOwner)) ||
      (undoEnabled && (filter !== undefined || nativeEntries.get(history) !== undoRows(view.session) ||
        nativeEntries.get(history) === undefined)) || !receiverIsCurrent() ||
      typeof consumer.hasApplied !== 'function' || (!joined && consumer.openPartition(legacyKey, key, store) !== true))) {
    throw new Error(undoEnabled ? 'native undo consumer or store partition unavailable' :
      linkEnabled ? 'native link consumer or store partition unavailable' :
      omission ? 'value omission consumer or store partition unavailable' : 'native match consumer or store partition unavailable');
  }
  const lifetime = { disposed: false };
  function authorized(): boolean {
    try {
      // Omission readers can be disposed synchronously by a host lookup.
      return view.complete && !lifetime.disposed && (!joined || joined.current()) &&
        receiverIsCurrent() && filter?.revision === filterRevision && current() === grant &&
        grant.session === view.session && grant.reader === reader && grant.revision === revision && grant.proofIdentity === proof &&
        (!omission || !lifetime.disposed);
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
    refuse(acceptanceKeyRefusal(saved?.key, key));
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
  return {
    authorized, key, joined, positionAt, currentPosition, view, binding, protectedPage,
    mayServeProtectedPage, omission, mayReadSpan, lifetime, qualified, linkEnabled, allowed,
    protectReturn, mayDiscloseSpan, matchEnabled, applicationRecorded, verifyOrdinary,
    ordinarySpan, project, mayDisclose, linkOwner, mayDiscloseUndo, mayRecover, recoverApplication,
    readyBodyMatches, omissionConsumer, ordinaryApplication, undoEnabled, cut,
  } as const;
}
