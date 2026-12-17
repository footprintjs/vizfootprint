import type { ReceiverFormat } from '../../formatNames.js';
import type { OrderedHistory } from '../journal.js';
import type { ReaderStore, ReaderState, Page, Acceptance, OrdinaryApplication } from '../readerStore.js';
import type { HistoryGrant, Act, OrdinaryRecovery } from './contracts.js';
import type { ValueOmissionGrant, OmissionSpan } from '../valueOmission/projection.js';
import type { ServingConsumer } from '../receivers.js';
import type { OmissionJoinCustody } from '../valueOmission/joinAdmission.js';
import { readerAuthority, inspectLimit, entryLimit } from './authority.js';
import { linkNeedsProof, projectNativeLink } from '../link/projection.js';
import { byteLimit, unavailable, readyBody, encoder, tooLarge } from '../delivery/bodies.js';
import type { InteractionSession } from '../../contract.js';
import { versionOneHolds } from '../delivery/versionOne.js';
import { fitAlone } from '../delivery/ordinary.js';
import { annotateReversals } from '../reversal.js';
import { annotateNativeUndo } from '../undo/projection.js';

export function openReader(accepts: readonly ReceiverFormat[], history: OrderedHistory, store: ReaderStore,
  current: () => HistoryGrant | ValueOmissionGrant | undefined,
  filter?: { readonly revision: string; isOwn(act: Readonly<Act>): boolean }, consumer?: ServingConsumer,
  recovery?: OrdinaryRecovery, joinCustody?: OmissionJoinCustody, needsReceiver = false) {
  const authority = readerAuthority(accepts, history, store, current, filter, consumer, recovery, joinCustody, needsReceiver);
  const {
    authorized, key, joined, positionAt, currentPosition, view, binding, protectedPage,
    mayServeProtectedPage, omission, mayReadSpan, lifetime, qualified, linkEnabled, allowed,
    protectReturn, mayDiscloseSpan, matchEnabled, applicationRecorded, verifyOrdinary,
    ordinarySpan, project, mayDisclose, linkOwner, mayDiscloseUndo, mayRecover, recoverApplication,
    readyBodyMatches, omissionConsumer, ordinaryApplication, undoEnabled, cut,
  } = authority;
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
          if (!omission || (!lifetime.disposed && (!joined || authorized()))) tx.write({...state, window:{...w, denied:true}});
          return 'unavailable';
        }
        if (!authorized()) return 'unavailable';
        tx.write({...state, window:{...w, verified:end}});
        return end === w.cut ? 'ready' : 'pending';
      });
      return omission && lifetime.disposed ? 'unavailable' : outcome;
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
        if (omission && (lifetime.disposed || (joined && state.position === state.window.cut && !authorized()))) return undefined;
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
        // A page waiting from before a receiver's cutover was made by the ordinary reader and can hold what version 1
        // lacks. A receiver is never handed it: when its inbox does not hold it, the page is made again for this
        // format from the record, under the same ID and from the same position; when it does, only `accept` finishes it.
        const madeElsewhere = !!consumer && !!w.pending && !protectedPage(w.pending) && !versionOneHolds(w.pending.body, matchEnabled);
        if (madeElsewhere && applicationRecorded(consumer, id, w.pending!.body)) return unavailable;
        if (w.pending && !madeElsewhere) {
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
            const projected = project(through, act);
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
            // Alone and still too large: the ordinary reader leaves out its largest parts, named, until it fits.
            // A version-1 receiver is refused as that version was. (An own act is never in `acts`, so a page that
            // holds only one is never too large.)
            const done = through + 1 === w.cut;
            const fitted = consumer ? undefined : fitAlone(acts[0] as Record<string, unknown>,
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
    dispose() { lifetime.disposed = true; },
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
