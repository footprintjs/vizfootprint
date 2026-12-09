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
import { acceptanceKeyRefusal, historyReaderKey } from './readerKey.js';
import type { Consumer, ServingConsumer, ValueOmissionConsumer } from './receivers.js';
import { HISTORY_READER_FORMATS, OMISSION_READER_FORMATS, receiverRefusal, refuse, storeRefusal } from './versionRefusal.js';
import { viewRefusal } from './readerRecords.js';
import type { ReceiverFormat } from '../formatNames.js';
import type { OmissionReason } from './sentence/actSentence.js';
import type { Acceptance, Disclosure, OrdinaryApplication, OrdinarySpan, Page, Position, ReaderState, ReaderStore, ReversalSpan, Window } from './readerStore.js';

export type { OrdinaryApplication, ReaderState, ReaderStore, ReaderTransaction } from './readerStore.js';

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
const unavailable = JSON.stringify({status:'unavailable'}, null, 1);
const tooLarge = JSON.stringify({status:'unavailable', reason:'entry-too-large'}, null, 1);
const unsupported = JSON.stringify({status:'unavailable', reason:'unsupported-value'}, null, 1);
const encoder = new TextEncoder();
const byteLimit = 8192;
const entryLimit = 20;
const inspectLimit = 256;
const readyBody = (id: string, acts: readonly object[], done: boolean, omittedOwn: number) =>
  JSON.stringify({status:'ready', delivery:id, boundary:done ? 'done' : 'open', acts, ...(omittedOwn ? {omittedOwn} : {})}, null, 1);

type Issue = OmissionReason;
type Carried = { readonly value: unknown } | { readonly issue: Issue };

const finiteScalar = (value: unknown): boolean =>
  value === null || typeof value === 'boolean' || typeof value === 'string' ||
  (typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0));

// Check flat values before encoding them, so a large input cannot create an unbounded wire draft.
function flatValueIssue(value: unknown): Issue | undefined {
  if (typeof value === 'string' && value.length > byteLimit) return 'too-large';
  if (value === null || value === undefined) return;
  if (typeof value === 'number' && (!Number.isFinite(value) || Object.is(value, -0))) return 'unsupported-value';
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') return;
  if (!Array.isArray(value)) return 'unsupported-value';
  if (value.length > byteLimit) return 'too-large';
  let units = value.length;
  for (let index = 0; index < value.length; index++) {
    if (!Object.hasOwn(value, index)) return 'unsupported-value';
    const item: unknown = value[index];
    if (typeof item === 'string') units += item.length;
    else if (typeof item === 'number') {
      if (!Number.isFinite(item) || Object.is(item, -0)) return 'unsupported-value';
    } else if (item !== null && typeof item !== 'boolean') return 'unsupported-value';
    if (units > byteLimit) return 'too-large';
  }
}

const flat = (value: unknown): Carried => {
  const issue = flatValueIssue(value);
  return issue ? { issue } : { value };
};

/** An own data property, read once; a getter is never run. */
const own = (value: object, key: string): PropertyDescriptor | undefined => Object.getOwnPropertyDescriptor(value, key);

/**
 * A CELL'S VALUE as what it is: two sides, each a point (one scalar) or an
 * interval (`[lo, hi]`, either bound a scalar or `null` for half-open). Built
 * fresh, so nothing else on the recorded arrays rides along.
 */
function cellValue(value: unknown): Carried {
  if (!Array.isArray(value) || value.length !== 2 || !Object.hasOwn(value, 0) || !Object.hasOwn(value, 1)) return { issue: 'unsupported-value' };
  let units = 0;
  const sides: unknown[] = [];
  for (const side of [value[0], value[1]] as unknown[]) {
    const items = Array.isArray(side) ? side : [side];
    if (Array.isArray(side) && (side.length !== 2 || !Object.hasOwn(side, 0) || !Object.hasOwn(side, 1))) return { issue: 'unsupported-value' };
    for (const item of items) {
      if (!finiteScalar(item)) return { issue: 'unsupported-value' };
      if (typeof item === 'string') units += item.length;
    }
    if (units > byteLimit) return { issue: 'too-large' };
    sides.push(Array.isArray(side) ? [side[0], side[1]] : side);
  }
  return { value: sides };
}

/**
 * A NEIGHBOURHOOD'S VALUE as what it is: the walk's question (`seed`,
 * `derivation`, `hops`, and `to` on a path) with its answer (`ids`). Read field
 * by field from own data properties and built fresh, as a match body is.
 */
function neighbourhoodValue(value: object): Carried {
  const seed = own(value, 'seed'), derivation = own(value, 'derivation'), hops = own(value, 'hops'), to = own(value, 'to'), ids = own(value, 'ids');
  if (!seed || !finiteScalar(seed.value) || typeof derivation?.value !== 'string' || derivation.value.length > 64 ||
      !hops || !(hops.value === null || (Number.isSafeInteger(hops.value) && hops.value >= 0)) ||
      (to && !finiteScalar(to.value)) || !Array.isArray(ids?.value)) return { issue: 'unsupported-value' };
  const issue = flatValueIssue(ids.value) ?? (typeof seed.value === 'string' && seed.value.length > byteLimit ? 'too-large' : undefined);
  if (issue) return { issue };
  return { value: { seed: seed.value, derivation: derivation.value, hops: hops.value, ...(to && { to: to.value }), ids: [...ids.value as unknown[]] } };
}

/** The native record behind a commit act, when the journal row at `position` is that commit. */
function recordAt(history: OrderedHistory, position: number, act: Act) {
  const row = nativeEntries.get(history)?.[position];
  return row?.kind === 'commit' && row.id === act.id ? recordById(history.session.log, row.id) : undefined;
}

/** A recorded value, carried as what it is or named as an issue. A match body rides only to a receiver that decodes it. */
function carryValue(history: OrderedHistory, position: number, act: Act, value: unknown, matchEnabled: boolean): Carried {
  if (value === null || typeof value !== 'object') return flat(value);
  // The record is looked up only for a value whose shape it decides: a two-column kind's, or a match a receiver decodes.
  if ('fields' in act) {
    const record = recordAt(history, position, act);
    if (record?.value !== value) return Array.isArray(value) ? flat(value) : { issue: 'unsupported-value' };
    if (record.kind === 'cell') return cellValue(value);
    return record.kind === 'neighbourhood' && !Array.isArray(value) ? neighbourhoodValue(value) : flat(value);
  }
  if (Array.isArray(value)) return flat(value);
  if (!matchEnabled || act.kind !== 'select') return { issue: 'unsupported-value' };
  const record = recordAt(history, position, act);
  if (record?.kind !== 'match' || record.value !== value) return { issue: 'unsupported-value' };
  const items: unknown = own(value, 'values')?.value;
  if (!Array.isArray(items)) return { issue: 'unsupported-value' };
  const issue = flatValueIssue(items);
  if (issue) return { issue };
  const polarity = own(value, 'exclude');
  if (polarity && typeof polarity.value !== 'boolean') return { issue: 'unsupported-value' };
  // Build the typed wire body explicitly. Never serialize extra properties of the input object.
  return { value: { values: [...items], ...(polarity && { exclude: polarity.value }) } };
}

/** The fields every delivered act keeps however large it is: where it was, what kind, and who. */
const IDENTITY = new Set(['id', 'at', 'kind', 'by', 'computedBy']);
// (`JSON.stringify` of `undefined` is `undefined`, which encodes as no bytes)
const bytesOf = (value: unknown): number => encoder.encode(JSON.stringify(value)).length;

/**
 * An act that cannot fit a page on its own, made to fit: its largest parts are
 * left out one by one, each named in `omitted` as too large, until it fits. Its
 * identity is never left out; when that alone does not fit, there is no act to
 * deliver (`undefined`).
 */
function fitAlone(act: Record<string, unknown>, fits: (act: object) => boolean): Record<string, unknown> | undefined {
  const omitted: Record<string, Issue> = { ...(act.omitted as Record<string, Issue> | undefined) };
  const kept: Record<string, unknown> = { ...act };
  delete kept.omitted;
  const parts = Object.keys(kept).filter((key) => !IDENTITY.has(key)).sort((a, b) => bytesOf(kept[b]) - bytesOf(kept[a]));
  for (const key of parts) {
    delete kept[key];
    omitted[key] ??= 'too-large';
    const next = { ...kept, omitted: { ...omitted } };
    if (fits(next)) return next;
  }
  return undefined;
}

/**
 * Project an act for delivery. A field the reader cannot carry — too large, or a
 * kind of value this receiver does not decode — is left out and NAMED in
 * `omitted` (`{ value: 'too-large' }`), so the act is still delivered and the
 * reader goes on. Only a native link that cannot be proved is refused.
 */
function projectAct(history: OrderedHistory, position: number, act: Act, matchEnabled: boolean, linkEnabled: boolean): Act | string {
  if (linkEnabled && linkNeedsProof(act)) {
    const link = projectNativeLink(history, position, act, byteLimit);
    if (link === undefined) return unsupported;
    if (link === 'too-large') return tooLarge;
    // The native projection supplies fixed commit metadata and has already bounded the edge ID.
    return { ...act, value: link };
  }
  const projected: Record<string, unknown> = {};
  const omitted: Record<string, Issue> = {};
  for (const [key, value] of Object.entries(act)) {
    const carried = key === 'value' ? carryValue(history, position, act, value, matchEnabled) : flat(value);
    // An act that cannot say where it was, what kind or who is not one to deliver: refused as before.
    if ('issue' in carried && IDENTITY.has(key)) return carried.issue === 'too-large' ? tooLarge : unsupported;
    if ('issue' in carried) omitted[key] = carried.issue;
    else projected[key] = carried.value;
  }
  return (Object.keys(omitted).length ? { ...projected, omitted } : projected) as Act;
}

export type OrdinaryReaderCut = Readonly<Position & { key: string; reader: string; revision: string; proofIdentity: string }>;

export function openHistoryReader(history: OrderedHistory, store: ReaderStore, current: () => HistoryGrant | undefined,
  filter?: { readonly revision: string; isOwn(act: Readonly<Act>): boolean }, consumer?: Consumer) {
  return openReader(HISTORY_READER_FORMATS, history, store, current, filter, consumer).reader;
}

/** Standalone enrollment on an exact native history. A new partition starts at genesis. */
export function openValueOmissionReader(history: OrderedHistory, store: ReaderStore,
  current: () => ValueOmissionGrant | undefined, consumer: ValueOmissionConsumer) {
  return openReader(OMISSION_READER_FORMATS, history, store, current, undefined, consumer, undefined, undefined, true).reader;
}

// Called inside the verified join owner's host gate after durable publication.
export function openJoinedValueOmissionReader(history: OrderedHistory, store: ReaderStore,
  current: () => ValueOmissionGrant | undefined, consumer: ValueOmissionConsumer, custody: OmissionJoinCustody, recovery: OrdinaryRecovery) {
  const {reader, pendingApplication} = openReader(OMISSION_READER_FORMATS, history, store, current, undefined, consumer, recovery, custody);
  return {...reader, pendingApplication};
}

export interface OrdinaryRecovery {
  /** The enrolled host verifies exact application before accepting or recovering a receipt. */
  readonly hasApplied: (delivery: OrdinaryApplication) => boolean;
  /** Authoritative inbox absence before a previously issued ID can gain its first body. */
  readonly mayCreatePage: (delivery: OrdinarySpan) => boolean;
}

/** Trusted host enrollment. The ordinary reader's public shape stays the same. */
export function openOrdinaryCutReader(history: OrderedHistory, store: ReaderStore, current: () => HistoryGrant | undefined,
  recovery?: OrdinaryRecovery) {
  return openReader(HISTORY_READER_FORMATS, history, store, current, undefined, undefined, recovery);
}

/** `accepts` is the door's own list of receiver formats. A door that must have a receiver says so with `needsReceiver`. */
function openReader(accepts: readonly ReceiverFormat[], history: OrderedHistory, store: ReaderStore,
  current: () => HistoryGrant | ValueOmissionGrant | undefined,
  filter?: { readonly revision: string; isOwn(act: Readonly<Act>): boolean }, consumer?: ServingConsumer,
  recovery?: OrdinaryRecovery, joinCustody?: OmissionJoinCustody, needsReceiver = false) {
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
          let draft = readyBody(id, acts, through + 1 === w.cut, nextOmitted);
          if (encoder.encode(draft).length > byteLimit) {
            if (through !== state.position) break;
            // Alone and still too large: leave out its largest parts, named, until it fits. A native link keeps
            // its own refusal: its value is the proof the receiver decodes. (An own act is never in `acts`, so a
            // page that holds only one is never too large.)
            const done = through + 1 === w.cut;
            const fitted = linkEnabled && linkNeedsProof(act) ? undefined : fitAlone(acts[0] as Record<string, unknown>,
              (row) => encoder.encode(readyBody(id, [row], done, nextOmitted)).length <= byteLimit);
            if (!fitted) return authorized() ? tooLarge : unavailable;
            acts[0] = fitted;
            draft = readyBody(id, acts, done, nextOmitted);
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
          if (consumer?.format === 'native-undo') {
            const application = receipt.undoApplication;
            if (application?.id !== id || typeof application.body !== 'string' || application.body.length > byteLimit ||
                encoder.encode(application.body).length > byteLimit || !applicationRecorded(consumer, id, application.body)) return 'unavailable';
          }
          if (consumer?.format === 'native-link') {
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
