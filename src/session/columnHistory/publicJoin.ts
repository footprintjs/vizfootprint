import { stableJson } from '../../source/stableJson.js';
import { omissionJoinSeed } from '../orderedHistory/valueOmission/joinAdmission.js';
import { OMISSION_READER_FORMATS, receiverRefusal, storeRefusal } from '../orderedHistory/versionRefusal.js';
import { nativeBody, sameRestoredSource } from './checkpoint.js';
import { earlierCheckpointRevision } from '../orderedHistory/earlierRevision.js';
import { unavailable, type ContinuityPublication } from './continuity.js';
import { prepareJoinSource, reopenJoinHistory, reopenJoinWithOmission, type JoinExtension } from './join.js';
import type { DashboardJoinHost, DashboardJoinOptions, DashboardJoinSelection } from './publicJoin/contract.js';
import { calculationsRefusal } from './publicJoin/calculations.js';
import { sameCheckpoint, sameIdentity, sameSelection, type SourceSelection } from './publicJoin/selection.js';
import { custodyKeyRefusal, statementRefusal } from './publicJoin/statement.js';

export type {
  DashboardJoinApplication, DashboardJoinCustody, DashboardJoinGenesis, DashboardJoinHost, DashboardJoinOptions,
  DashboardJoinPublication, DashboardJoinReceiver, DashboardJoinSelection,
} from './publicJoin/contract.js';

async function protectedRun<T>(host: DashboardJoinHost, effect: () => T | Promise<T>) {
  try { return await host.withAuthority(effect); }
  catch { return unavailable; }
}

/** A refusal this door says in words. It is thrown once the host's gate has been left. */
class Refusal { constructor(readonly words: string) {} }

export async function openDashboardJoin(options: DashboardJoinOptions) {
  const {host, mode} = options;
  // Said in words before the store or any custody is read. Every refusal of this door that has no words is `unavailable`.
  const refusal = storeRefusal(host?.store) ??
    (mode === 'create-source' ? undefined : earlierCheckpointRevision(nativeBody(options.checkpoint))) ?? statementRefusal(options) ??
    (mode === 'reopen-successor' ? receiverRefusal(options.receiver?.consumer, OMISSION_READER_FORMATS) : undefined) ??
    calculationsRefusal(host.analyses);
  if (refusal) throw new Error(refusal);
  const moved = mode === 'create-source' ? undefined : options.earlierReaderRecords;
  const opened = await openJoin(options, moved);
  if (opened instanceof Refusal) throw new Error(opened.words);
  return opened;
}

async function openJoin(options: DashboardJoinOptions, moved: 'moved' | undefined) {
  const {host, definition, mode} = options;
  const identity = Object.freeze({...options.identity});
  const {stream} = identity;
  let recipient: ReturnType<DashboardJoinHost['currentRecipient']>;
  let grant: ReturnType<DashboardJoinHost['current']>;
  try { recipient = host.currentRecipient(); grant = host.current(); }
  catch { return unavailable; }
  if (!recipient || !grant) return unavailable;
  const admittedGrant = grant;
  const mayReturn = () => host.currentRecipient() === recipient && host.current() === admittedGrant;
  return protectedRun(host, async () => {
    if (!mayReturn()) return unavailable;
    let current = host.readCustody(stream);
    if (mode === 'create-source') {
      const {inboxId} = options;
      if (current?.kind !== 'unused' || current.stream !== stream || !inboxId || inboxId.length > 256) return unavailable;
      const genesis = await prepareJoinSource(definition, identity, admittedGrant.reader, admittedGrant.revision);
      const before = host.readCustody(stream);
      if (!mayReturn() || before?.kind !== 'unused' || before.stream !== stream ||
          await host.claimSource(Object.freeze({...genesis, identity, inboxId})) !== true) return unavailable;
      current = host.readCustody(stream);
      if (current?.kind !== 'source' || current.inboxId !== inboxId || current.readerKey !== genesis.readerKey ||
          !sameCheckpoint(current.checkpoint, genesis.checkpoint)) return unavailable;
    } else if (current?.kind !== (mode === 'reopen-source' ? 'source' : 'successor') ||
      !sameCheckpoint(current.checkpoint, options.checkpoint)) return unavailable;
    if (!current || (current.kind !== 'source' && current.kind !== 'successor') ||
        !sameIdentity(current.identity, identity) || !mayReturn()) return unavailable;
    const misspelled = custodyKeyRefusal(current);
    if (misspelled) return new Refusal(misspelled);
    const selection = Object.freeze({ ...current, identity: Object.freeze({...current.identity}),
      checkpoint: Object.freeze({...current.checkpoint}),
      ...(current.kind === 'successor' ? {transition: Object.freeze({...current.transition})} : {}),
    }) as DashboardJoinSelection;
    const remainsSelected = () => sameSelection(host.readCustody(stream), selection) && mayReturn();
    // Internal operations take the native owner gate. This opener already holds the host gate,
    // so the successor restore uses the current gate directly and installs the normal one afterwards.
    const bound = {store: host.store, analyses: host.analyses, current: () => remainsSelected() ? admittedGrant : undefined,
      hasApplied: (delivery: Parameters<DashboardJoinHost['hasApplied']>[0]) => host.hasApplied(delivery),
      mayCreatePage: (delivery: Parameters<DashboardJoinHost['mayCreatePage']>[0]) => host.mayCreatePage(delivery),
      cutStamp: (cut: Parameters<DashboardJoinHost['cutStamp']>[0]) => host.cutStamp(cut),
    };
    let opening = true;
    const restoreHost = {...bound, withAuthority<T>(effect: () => T | Promise<T>) {
      return opening ? Promise.resolve(effect()) : host.withAuthority(effect);
    }};
    const native = selection.kind === 'source'
      ? await reopenJoinHistory(definition, identity, restoreHost, selection.checkpoint, selection.readerKey, moved)
      : mode === 'reopen-successor' &&
        stableJson(selection.transition) === stableJson(options.receiver.custody.transition) &&
        options.receiver.consumer.inboxId === selection.inboxId && options.receiver.consumer.receiver === recipient
        ? await reopenJoinWithOmission(definition, identity, restoreHost, selection.checkpoint, options.receiver, moved)
        : undefined;
    opening = false;
    if (!native || (mode === 'reopen-successor' && options.receiver.consumer.currentReceiver() !== recipient) ||
        !remainsSelected()) return unavailable;
    const admittedOwner = native;

    async function applyPending(id: string) {
      try {
        return await admittedOwner.applyPending(id, async delivery => {
          if (!remainsSelected() || delivery.key !== selection.readerKey) return false;
          const applied = await host.applyPage(selection, delivery);
          return applied === true && remainsSelected();
        });
      } catch { return unavailable; }
    }

    const operations = Object.freeze({
      select: native.select, seek: native.seek, bookmark: native.bookmark,
      analyze: native.analyze, brush: native.brush, rows: native.rows,
      qualify: native.qualify, issue: native.issue, page: native.page, accept: native.accept,
      checkpoint: native.checkpoint, applyPending,
    });
    if (selection.kind === 'successor') return {status: 'successor' as const, owner: operations};

    async function stage(extension: Omit<JoinExtension, 'expectedSource'>, inboxId: string) {
      try { return await admittedOwner.stageOmission({...extension, expectedSource: selection.pointer}, inboxId); }
      catch { return unavailable; }
    }

    async function publish(ticket: Parameters<typeof admittedOwner.publish>[0]) {
      try { return await publishOnce(ticket); }
      catch { return unavailable; }
    }

    async function publishOnce(ticket: Parameters<typeof admittedOwner.publish>[0]) {
      let submitted: ContinuityPublication | undefined;
      const result = await admittedOwner.publish(ticket, async plan => {
        const {omission: transition, sourceStamp, transitionId} = plan;
        if (!transition || !sourceStamp || transitionId !== transition.transitionId ||
            plan.expectedSource !== selection.pointer || plan.sourceReader.key !== selection.readerKey ||
            !sameRestoredSource(plan.sourceCheckpoint, selection.checkpoint) || !remainsSelected()) return 'refused';
        const source = Object.freeze(selection as SourceSelection);
        const attempt = Object.freeze({
          ...plan, source, sourceStamp, transition, seed: Object.freeze(omissionJoinSeed(transition)),
        });
        if (await host.beginPublication(attempt) !== true) return 'refused';
        const pending = host.readCustody(stream);
        if (!mayReturn() || pending?.kind !== 'pending' || pending.transitionId !== transitionId ||
            !sameSelection(pending.source, source)) throw new Error('dashboard join publication unresolved');
        submitted = plan;
        const committed = await host.commitPublication(attempt);
        if (committed === 'refused' && !sameSelection(host.readCustody(stream), source))
          throw new Error('dashboard join publication unresolved');
        return committed;
      });
      if (result.status !== 'published' || !submitted) return unavailable;
      const expected = submitted;
      return protectedRun(host, () => {
        const selected = host.readCustody(stream);
        return selected?.kind === 'successor' && selected.holder !== selection.holder && selected.epoch !== selection.epoch &&
          sameIdentity(selected.identity, expected.target.identity) && sameCheckpoint(selected.checkpoint, expected.target.checkpoint) &&
          selected.readerKey === expected.target.readerKey && selected.inboxId === expected.omission?.inboxId &&
          stableJson(selected.transition) === stableJson(expected.omission) && mayReturn()
          ? result : unavailable;
      });
    }

    const source = Object.freeze({...operations, restoreSaved: native.restoreSaved, forgetSaved: native.forgetSaved,
      stage, publish,
    });
    return {status: 'source' as const, owner: source};
  });
}
