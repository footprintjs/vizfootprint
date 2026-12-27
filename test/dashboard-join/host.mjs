import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual as equal } from 'node:util';
import { groupBy } from 'vizfootprint/calculations';

const inboxSlot = id => JSON.stringify(id);
const EARLIER_KEY = /^\["viz\.acts\/(1|value-omission-v1)",/;
const sealed = body => ({body, sha256:createHash('sha256').update(body).digest('hex')});

export function openHost(path) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
  db.prepare('INSERT OR IGNORE INTO state VALUES (1, ?)').run(JSON.stringify({
    selected: {kind:'unused', stream:'join'}, keys:{}, receipts:{}, inbox:{}, inboxBindings:{}, applications:[], publications:0, claims:0,
  }));
  const read = () => JSON.parse(db.prepare('SELECT body FROM state WHERE id=1').get().body);
  function update(effect) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const state = read(), before = JSON.stringify(state);
      const result = effect(state), after = JSON.stringify(state);
      if (result !== false && before !== after) db.prepare('UPDATE state SET body=? WHERE id=1').run(after);
      db.exec(result === false ? 'ROLLBACK' : 'COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  let endpoint = Object.freeze({});
  const grant = Object.freeze({reader:'test-reader', revision:'policy', proofIdentity:'attested', allows:()=>true});
  const marker = Object.freeze({reader:grant.reader, revision:grant.revision, proofIdentity:grant.proofIdentity,
    decide:()=>({act:true,value:true,marker:true,reason:false})});
  let revoked = false, tail = Promise.resolve(), loseReply = false, pause = false, revokeAfterCommit = false;
  let afterNextRead, afterCheckpointRead, hardExit;
  const currentRecipient = () => !revoked ? endpoint : undefined;
  const inboxKey = ({key,id}) => JSON.stringify([key,id]);
  const ownsInbox = (s, selection) => s.inboxBindings[inboxSlot(selection.inboxId)]===selection.readerKey;
  const applied = (s, d) => ownsInbox(s,s.selected) && equal(s.inbox[inboxKey(d)],{...d,inboxId:s.selected.inboxId});
  const selected = (s, key) => !revoked && (s.selected.kind==='source' || s.selected.kind==='successor') && s.selected.readerKey===key;
  function cutStamp(s,cut) {
    if (!selected(s,cut.key) || s.keys[cut.key]?.position!==cut.position || s.keys[cut.key]?.anchor!==cut.anchor ||
        s.keys[cut.key]?.window) return;
    const oldInbox=Object.entries(s.inbox).filter(([,x])=>x.key===cut.key);
    const oldReceipts=Object.entries(s.receipts).filter(([key])=>JSON.parse(key)[0]===cut.key);
    if (oldReceipts.length!==oldInbox.length || oldReceipts.some(([key,r])=>!r.ordinaryApplication || inboxKey(r.ordinaryApplication)!==key || !applied(s,r.ordinaryApplication))) return;
    return createHash('sha256').update(JSON.stringify([
      s.selected.holder,s.selected.pointer,s.selected.epoch,s.keys[cut.key],oldReceipts,grant.revision,
    ])).digest('hex');
  }
  const api = {
    analyses: [groupBy],
    readCustody(stream) {
      const state = read().selected;
      const hook = afterNextRead;
      afterNextRead = undefined;
      hook?.();
      return (state.stream ?? state.source?.identity.stream ?? state.identity.stream) === stream ? state : undefined;
    },
    currentRecipient,
    current: () => revoked ? undefined : grant,
    withAuthority(effect) {
      const result = tail.then(effect);
      tail = result.then(()=>undefined,()=>undefined);
      return result;
    },
    store: {transaction(key,effect) {
      let recordedAcceptance = false;
      const result = update(s=>{
        assert.ok(selected(s,key),'unselected reader transaction');
        return effect({
          read:()=>structuredClone(s.keys[key]), write:x=>{s.keys[key]=structuredClone(x);},
          accepted:id=>structuredClone(s.receipts[inboxKey({key,id})]),
          rememberAcceptance:(id,receipt)=>{
            recordedAcceptance=true; s.receipts[inboxKey({key,id})]=structuredClone(receipt);
          },
        });
      });
      if (recordedAcceptance && hardExit==='ack') process.exit(73);
      return result;
    }},
    async claimSource(genesis) {
      return update(s=>{
        if (revoked || s.selected.kind!=='unused' || s.selected.stream!==genesis.identity.stream ||
            Object.hasOwn(s.keys,genesis.readerKey) || Object.hasOwn(s.inboxBindings,inboxSlot(genesis.inboxId))) return false;
        s.selected={kind:'source', ...genesis, pointer:genesis.checkpoint.sha256, holder:'old',epoch:'one'};
        s.inboxBindings[inboxSlot(genesis.inboxId)]=genesis.readerKey;
        s.claims++;
        return true;
      });
    },
    mayCreatePage(span) {const s=read(); return selected(s,span.key) && !Object.hasOwn(s.inbox,inboxKey(span));},
    hasApplied(delivery) { const s=read(); return selected(s,delivery.key) && applied(s,delivery); },
    cutStamp(cut) {return cutStamp(read(),cut);},
    async applyPage(selection, delivery) {
      assert.ok(Object.isFrozen(delivery));
      return update(s=>{
        if (!currentRecipient() || !equal(s.selected,selection) || !ownsInbox(s,selection) || delivery.key!==selection.readerKey) return false;
        const key=inboxKey(delivery);
        if (Object.hasOwn(s.inbox,key)) return applied(s,delivery);
        s.inbox[key]={...delivery,inboxId:selection.inboxId};
        s.applications.push(...JSON.parse(delivery.body).acts.map(x=>x.id));
        return true;
      });
    },
    async beginPublication(plan) {
      const fenced = update(s=>{
        if (revoked || !equal(s.selected,plan.source) || cutStamp(s,plan.sourceReader)!==plan.sourceStamp) return false;
        s.selected={kind:'pending',source:s.selected,transitionId:plan.transition.transitionId};
        s.attempt=plan.transition.transitionId;
        return true;
      });
      if (fenced && hardExit==='pending') process.exit(73);
      if (fenced && pause) throw new Error('worker stopped before it observed the outcome');
      return fenced;
    },
    async commitPublication(plan) {
      const result=update(s=>{
        if (revoked || s.selected.kind!=='pending' || s.selected.transitionId!==plan.transition.transitionId ||
            !equal(s.selected.source,plan.source)) return false;
        const source=s.selected.source;
        if (Object.hasOwn(s.keys,plan.target.readerKey) || Object.hasOwn(s.inboxBindings,inboxSlot(plan.transition.inboxId)) ||
            cutStamp({...s,selected:source},plan.sourceReader)!==plan.sourceStamp) {
          s.selected=source;
          delete s.attempt;
          return 'refused';
        }
        s.selected={kind:'successor', identity:plan.target.identity,checkpoint:plan.target.checkpoint,
          pointer:plan.target.checkpoint.sha256, holder:'new',epoch:'two',readerKey:plan.target.readerKey,
          inboxId:plan.transition.inboxId,transition:plan.transition};
        s.inboxBindings[inboxSlot(plan.transition.inboxId)]=plan.target.readerKey;
        s.keys[plan.target.readerKey]=plan.seed;
        s.publications++;
        return true;
      });
      if (result==='refused') return result;
      assert.equal(result,true);
      if (hardExit==='publication') process.exit(73);
      if (revokeAfterCommit) revoked=true;
      if (loseReply) throw new Error('response lost');
      return 'committed';
    },
  };
  return {
    api, read, close:()=>db.close(),
    exitAfter(effect) {hardExit=effect;},
    losePublicationReply() { loseReply=true; },
    pauseAfterFence() {pause=true;},
    revokeAfterPublication() {revokeAfterCommit=true;},
    revokeAfterCustodyRead() {afterNextRead=()=>{revoked=true;};},
    revokeOnLastRestoreCheck() {
      let remaining=2;
      afterCheckpointRead=()=>{if (--remaining===0) revoked=true;};
    },
    grant() {revoked=false; endpoint=Object.freeze({});},
    // The durable state as a build before the public-name change wrote it. Every stored reader key (custody,
    // positions, receipts, inbox and its bindings) in the earlier spelling, and a custody checkpoint whose
    // native body names no reader records. Beside the generated names test, this file and
    // `earlierSpelling.fixture.ts` are the only two that spell an earlier name.
    writtenBefore:()=>EARLIER_KEY.test(read().selected.readerKey),
    spelledBefore:key=>EARLIER_KEY.test(key),
    // The reader key inside the stored acceptance of one delivery.
    acceptanceKey(id,value) {update(s=>{s.receipts[inboxKey({key:s.selected.readerKey,id})].ordinaryApplication.key=value;});},
    // One of the three reader keys a custody record names: `readerKey`, or a key of the successor's `transition`.
    custodyKey(field,value) {update(s=>{(field==='readerKey'?s.selected:s.selected.transition)[field]=value;});},
    asWrittenBefore() {
      const body=db.prepare('SELECT body FROM state WHERE id=1').get().body;
      const earlier=body.replace(/(\\+)"viz\.acts\1",null,/g,'$1"viz.acts/1$1",')
        .replace(/(\\+)"viz\.acts\1",\{\1"format\1":\1"value-omission\1",\1"version\1":1\},/g,'$1"viz.acts/value-omission-v1$1",');
      assert.notEqual(earlier,body);
      db.prepare('UPDATE state SET body=? WHERE id=1').run(earlier);
      update(s=>{
        const capsule=JSON.parse(s.selected.checkpoint.body), {readerRecords,...native}=JSON.parse(capsule.original.body);
        assert.deepEqual(readerRecords,{name:'viz.acts',version:1});
        const original=sealed(JSON.stringify(native));
        s.selected.checkpoint=sealed(JSON.stringify({...capsule,original}));
        s.selected.pointer=s.selected.checkpoint.sha256;
      });
    },
    // The recipe of the CHANGELOG table "Stored reader keys", applied to everything this host keyed by a reader key.
    // `custody:false` leaves the custody record's own keys as they were.
    respellStoredKeys({custody=true}={}) {
      const before=read().selected;
      const body=db.prepare('SELECT body FROM state WHERE id=1').get().body;
      const respelled=body.replace(/(\\+)"viz\.acts\/1\1",/g,'$1"viz.acts$1",null,')
        .replace(/(\\+)"viz\.acts\/value-omission-v1\1",/g,'$1"viz.acts$1",{$1"format$1":$1"value-omission$1",$1"version$1":1},');
      assert.notEqual(respelled,body);
      db.prepare('UPDATE state SET body=? WHERE id=1').run(respelled);
      if (!custody) update(s=>{
        s.selected.readerKey=before.readerKey;
        if (before.transition) s.selected.transition=before.transition;
      });
    },
    earlierFormat:format=>format+'-v1',
    namesReaderRecords:()=>JSON.parse(JSON.parse(read().selected.checkpoint.body).original.body).readerRecords,
    withoutInbox(check) {
      const before=read().inbox;
      update(s=>{s.inbox={};});
      return Promise.resolve().then(check).finally(()=>update(s=>{s.inbox=before;}));
    },
    withCrossedInbox(check, id=Object.values(read().inbox)[0].id, field='anchor', value='other-witness') {
      const before=read().inbox;
      update(s=>{Object.values(s.inbox).find(page=>page.id===id)[field]=value;});
      return Promise.resolve().then(check).finally(()=>update(s=>{s.inbox=before;}));
    },
    occupyTargetInbox(withDelivery) {
      update(s=>{
        const key='foreign-reader';
        s.inboxBindings[inboxSlot('target')]=key;
        if (withDelivery) s.inbox[inboxKey({key,id:'foreign-delivery'})]={key,id:'foreign-delivery',inboxId:'target'};
      });
    },
    rejectPending() {update(s=>{assert.equal(s.selected.kind,'pending');s.selected=s.selected.source;delete s.attempt;});},
    checkpoint(checkpoint) {update(s=>{assert.ok(selected(s,s.selected.readerKey));s.selected.checkpoint=checkpoint;s.selected.pointer=checkpoint.sha256;});},
    receiver() {
      const admitted=endpoint;
      const transition=read().selected.transition;
      const current = (id, recipient) => {
        const state=read(), s=state.selected;
        return currentRecipient()===admitted && recipient===admitted && s.kind==='successor' &&
          ownsInbox(state,s) && s.transition.transitionId===id ? s : undefined;
      };
      return {
        custody:{transition,readCurrent:(id,r)=>current(id,r)?.transition},
        currentCheckpoint(id,r) {
          const checkpoint=current(id,r)?.checkpoint.sha256; afterCheckpointRead?.(); return checkpoint;
        },
        current:()=>currentRecipient()===admitted ? marker : undefined,
        consumer:{format:'value-omission',version:1, receiver:admitted,currentReceiver:currentRecipient,inboxId:transition.inboxId,
          hasApplied(id,body) {
            const s=read();
            return currentRecipient()===admitted && s.inbox[inboxKey({key:s.selected.readerKey,id})]?.body===body;
          },
          openPartition() {throw new Error('joined partition must already be published');},
        },
      };
    },
  };
}
