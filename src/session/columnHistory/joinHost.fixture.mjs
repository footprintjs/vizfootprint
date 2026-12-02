import assert from 'node:assert/strict';
import { omissionJoinSeed } from '../orderedHistory/valueOmission/joinAdmission.js';

export const trialInbox = 'joined-consumer-inbox';

export function native(capsule) {
  return JSON.parse(JSON.parse(capsule.body).original.body);
}

export function host(data = {keys:{}, inbox:{}, receipts:{}, versions:{}, pointer:'original', holder:1, applied:[]},
  persist = () => {}) {
  const holder = data.holder;
  const grant = { reader:'fixture', revision:'policy', proofIdentity:'policy', allows:()=>true };
  let queue = Promise.resolve();
  const withAuthority = effect => {
    const value = queue.then(effect);
    queue = value.then(() => undefined, () => undefined);
    return value;
  };
  let endpoint = Object.freeze({});
  const current = () => data.holder === holder ? grant : undefined;
  const markerGrant = Object.freeze({
    reader:grant.reader,revision:grant.revision,proofIdentity:grant.proofIdentity,
    decide:()=>({act:true,value:true,marker:true,reason:true}),
  });
  const receiptKey = (key,id) => JSON.stringify([key,id]);
  const anchor = position => {
    const history = native(data.checkpoint);
    return position === 0 ? history.lineage : history.entries[position - 1]?.witness;
  };
  const store = { transaction(key,effect) {
    if (!current()) throw Error('stale holder');
    const result = effect({
      read: () => structuredClone(data.keys[key]),
      write(state) {
        data.keys[key] = structuredClone(state);
        data.versions[key] = (data.versions[key] ?? 0) + 1;
      },
      accepted: id => structuredClone(data.receipts[receiptKey(key,id)]),
      rememberAcceptance(id,receipt) {
        data.receipts[receiptKey(key,id)] = structuredClone(receipt);
      },
    });
    persist(data);
    return result;
  } };
  const currentKey = () => data.target?.readerKey ?? Object.keys(data.keys)[0];
  function hasApplied(offer) {
    if (!current() || offer.key !== currentKey()) return false;
    const entry = data.inbox[receiptKey(offer.key,offer.id)];
    return !!entry && (!data.marker || entry.inboxId === data.marker.inboxId) && entry.key === offer.key && entry.id === offer.id &&
      entry.from === offer.from && entry.through === offer.through &&
      entry.fromAnchor === offer.fromAnchor && entry.anchor === offer.anchor && entry.body === offer.body;
  }
  function reconciled(key,id,receipt) {
    const proof = receipt.ordinaryApplication;
    return !!proof && proof.key === key && proof.id === id && proof.from === receipt.from &&
      proof.through === receipt.position && proof.fromAnchor === anchor(receipt.from) &&
      proof.anchor === receipt.anchor && proof.anchor === anchor(receipt.position) &&
      typeof proof.body === 'string' && hasApplied(proof);
  }
  function cutStamp(cut) {
    const row = data.keys[cut.key];
    if (!current() || cut.key !== currentKey() || row?.window !== undefined ||
        row?.position !== cut.position || row?.anchor !== cut.anchor) return undefined;
    for (const [index,receipt] of Object.entries(data.receipts)) {
      const [key,id] = JSON.parse(index);
      if (key === cut.key && !reconciled(key,id,receipt)) return undefined;
    }
    for (const index of Object.keys(data.inbox)) {
      if (JSON.parse(index)[0] === cut.key && !data.receipts[index]) return undefined;
    }
    return JSON.stringify([holder,data.pointer,data.versions[cut.key],grant.revision]);
  }
  return {
    options: {store,current,hasApplied,cutStamp,withAuthority,mayCreatePage: offer => current() &&
      offer.key === currentKey() && !Object.hasOwn(data.inbox,receiptKey(offer.key,offer.id)) &&
      offer.fromAnchor === anchor(offer.from) && offer.anchor === anchor(offer.through)},
    cold() {
      data.holder++;
      persist(data);
      return host(JSON.parse(JSON.stringify(data)),persist);
    },
    async save(owner) {
      data.checkpoint = await owner.checkpoint();
      assert.equal(typeof data.checkpoint.sha256,'string');
      persist(data);
      return data.checkpoint;
    },
    position() {
      const row = data.keys[currentKey()];
      return {position:row.position,anchor:row.anchor};
    },
    apply(id,body,receiver) {
      assert.ok(current());
      if (data.marker) assert.equal(receiver,endpoint);
      const key = currentKey(), page = data.keys[key]?.window?.pending;
      assert.equal(page?.id,id);
      assert.equal(page?.body,body);
      const index = receiptKey(key,id);
      const entry = {key,id,body,...(data.marker && {inboxId:data.marker.inboxId}),from:page.from,through:page.through,fromAnchor:anchor(page.from),anchor:anchor(page.through)};
      if (data.inbox[index]) {
        assert.deepEqual(data.inbox[index],entry);
        return;
      }
      data.inbox[index] = entry;
      data.applied.push(...JSON.parse(body).acts.map(act => act.id));
      persist(data);
    },
    commit: async plan => {
      if (!current() || !plan.transitionId || data.transition?.id === plan.transitionId || plan.expectedSource !== data.pointer || plan.sourceStamp !== cutStamp(plan.sourceReader) ||
          plan.sourceCheckpoint.sha256 !== data.checkpoint.sha256 || data.keys[plan.target.readerKey] ||
          Object.keys(data.inbox).some(index => JSON.parse(index)[0] === plan.target.readerKey)) return 'refused';
      const {readerKey,position,anchor} = plan.target;
      const marker = plan.omission;
      if (marker && (marker.inboxId !== trialInbox || data.inboxes?.[marker.inboxId] ||
          !readerKey.startsWith('["viz.acts/value-omission-v1",') ||
          marker.transitionId !== plan.transitionId || marker.sourceReaderKey !== plan.sourceReader.key ||
          marker.sourceCheckpoint !== plan.sourceCheckpoint.sha256 || marker.targetReaderKey !== readerKey ||
          marker.targetCheckpoint !== plan.target.checkpoint.sha256 ||
          marker.position !== position || marker.anchor !== anchor || marker.proofIdentity !== grant.proofIdentity)) return 'refused';
      data.keys[readerKey] = marker ? omissionJoinSeed(marker) : {position,anchor};
      if (marker) {
        data.inboxes = {...data.inboxes,[marker.inboxId]:readerKey};
        data.marker = structuredClone(marker);
      }
      data.versions[readerKey] = 1;
      data.pointer = plan.target.checkpoint.sha256;
      data.checkpoint = plan.target.checkpoint;
      data.holder++;
      data.target = plan.target;
      data.transition = {id:plan.transitionId,source:plan.sourceCheckpoint.sha256,target:data.pointer,readerKey,position,anchor};
      persist(data);
      return 'committed';
    },
    target() {
      const transition = data.transition, target = data.target;
      assert.ok(current());
      assert.equal(data.pointer,transition.target);
      assert.equal(target.checkpoint.sha256,transition.target);
      assert.equal(target.readerKey,transition.readerKey);
      assert.deepEqual({position:target.position,anchor:target.anchor},
        {position:transition.position,anchor:transition.anchor});
      return structuredClone(target);
    },
    markerReceiver() {
      const receiver = endpoint;
      const expected = data.marker;
      assert.ok(current());
      assert.ok(expected);
      const readCurrent = (id,recipient) => {
        if (!current() || recipient !== endpoint || id !== data.transition.id ||
            data.pointer !== expected.targetCheckpoint || currentKey() !== expected.targetReaderKey ||
            data.inboxes[expected.inboxId] !== currentKey() ||
            data.target.checkpoint.sha256 !== expected.targetCheckpoint ||
            anchor(expected.position) !== expected.anchor) return undefined;
        return structuredClone(data.marker);
      };
      return {
        current: () => current() && receiver === endpoint ? markerGrant : undefined,
        consumer: {
          format:'value-omission-v1', inboxId:expected.inboxId, receiver,
          currentReceiver:() => current() ? endpoint : undefined,
          openPartition:() => { throw Error('joined partition must come from publication'); },
          hasApplied(id,body) {
            const key = currentKey(), entry = data.inbox[receiptKey(key,id)];
            return !!current() && receiver === endpoint && entry?.inboxId === expected.inboxId &&
              entry?.key === key && entry?.id === id && entry?.body === body &&
              entry.fromAnchor === anchor(entry.from) && entry.anchor === anchor(entry.through);
          },
        },
        custody: { transition:structuredClone(expected), readCurrent },
        currentCheckpoint: (id,recipient) => readCurrent(id,recipient) ? data.checkpoint.sha256 : undefined,
      };
    },
    replaceEndpoint() { endpoint = Object.freeze({}); },
    applied: () => [...data.applied],
    snapshot: () => structuredClone(data),
  };
}
