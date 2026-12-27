/**
 * The phases of the dashboard-join fixture for a host state written before reader keys had their present spelling,
 * and for everything the door says in words before it reads the store or the custody record.
 *
 * | host state | options | the door |
 * |---|---|---|
 * | earlier checkpoint and keys (source, successor) | no statement | rejects in words; store and custody not read; state equal |
 * | the same, the checkpoint given as a spread copy, a copy through JSON, a frozen copy | no statement | the same |
 * | the same | 'dropped', another value | rejects in words: this door takes only 'moved' |
 * | the same | 'moved', nothing respelled, or the store respelled and the custody record not | rejects in words: the custody key |
 * | a successor with everything respelled but one of `readerKey`, `transition.sourceReaderKey`, `transition.targetReaderKey` | 'moved' | rejects in words: the custody key (each of the three alone) |
 * | the same | 'moved', every stored key respelled | opens at the stored position, recovers the last acceptance, publishes |
 * | a source with everything respelled but `key` inside one stored acceptance | 'moved' | opens; `accept` of that delivery rejects in words and accepts nothing; respelled, it is accepted |
 * | a checkpoint taken after the statement | 'moved' | rejects in words: not needed |
 * | a checkpoint of this release, or a new source | 'moved' | rejects in words |
 * | a checkpoint naming reader records of another version | any | rejects in words that say what this release reads |
 * | a checkpoint the door cannot read | any | unavailable, as before |
 * | no reader store, or one without a transaction method | any mode | rejects in words; a store then opens |
 * | a successor's receiver under an earlier name, another door's format, another version, or none | reopen-successor | rejects in words that list this door's format |
 */
import assert from 'node:assert/strict';
import { rank } from 'vizfootprint/calculations';
import { openDashboardJoin } from 'vizfootprint/session';

/** The fixture hands in its own definitions and openers, so this file imports nothing from it. */
export function earlierKeyPhases({def, extended, identity, next, unavailable, restore, successor}) {
// `assert.rejects` compares the whole message: each refusal below is the exact sentence.
const says=message=>({message});
const RESPELL='Respell every stored reader key as the table "Stored reader keys" in CHANGELOG.md of this package says, wherever the host wrote one: '+
  'the keys of the reader store, `key` inside each stored acceptance and each stored delivery, '+
  '`readerKey` in the custody record, and the two reader keys in the `transition` of a successor.';
const WAITING=says('The checkpoint given to this dashboard join was written before reader keys were spelled as this release spells them, '+
  'and the host has not said that its stored reader keys were respelled. '+
  'No release wrote such a checkpoint for a dashboard join: only a build made from unreleased source did. '+
  RESPELL+" Then open the join again with `earlierReaderRecords: 'moved'`. "+
  'Until then the join is not opened, and neither the store nor the custody record is read.');
const ONLY_MOVED=says("`earlierReaderRecords` at a dashboard join is 'moved', and another value was given. "+
  'This door takes no statement that the stored reader records were dropped. '+RESPELL+" Then say 'moved'. "+
  "Said while the reader store still has its earlier keys, 'moved' opens a source whose reader finds no position "+
  'and delivers every act again from the first one.');
const CUSTODY_KEY=says('The custody record of this stream names a reader key that is not spelled as this release spells reader keys, '+
  'so this release cannot match it to a stored reader. '+RESPELL);
const NOT_NEEDED=says('`earlierReaderRecords` was given, and this checkpoint already names its reader records as viz.acts version 1, the ones this release reads. '+
  'The statement belongs only to a checkpoint written before reader keys had this spelling. Restore this one without it.');
const moved={earlierReaderRecords:'moved'};
/** A refusal in words reads nothing: the store throws when called, custody reads are counted, and the state is equal after. */
async function refusedUnread(h, open, words) {
  const before=h.read();
  let custodyReads=0;
  const host={...h.api,store:{transaction(){throw Error('the store was called');}},
    readCustody(stream){custodyReads++;return h.api.readCustody(stream);}};
  await assert.rejects(open(host),words);
  assert.equal(custodyReads,0);
  assert.deepEqual(h.read(),before);
}
// A source whose durable state a build before the public-name change wrote: 21 acts delivered and applied.
// With `asIs` the file was written by such a build itself and is opened as it is.
async function earlierSource(h) {
  if (!h.writtenBefore()) h.asWrittenBefore();
  const before=h.read();
  assert.ok(h.writtenBefore());
  assert.equal(before.keys[before.selected.readerKey].position,21);
  assert.equal(h.namesReaderRecords(),undefined);
  const checkpoint=before.selected.checkpoint;
  const open=(host,extra)=>openDashboardJoin({mode:'reopen-source',definition:def(),identity,host,checkpoint,...extra});
  // No statement: the words, and nothing read.
  await refusedUnread(h,host=>open(host),WAITING);
  // The wait is in the checkpoint's body: a copy of the checkpoint waits as the checkpoint does.
  for (const copy of [{...checkpoint},JSON.parse(JSON.stringify(checkpoint)),Object.freeze({body:checkpoint.body,sha256:checkpoint.sha256})]) {
    await refusedUnread(h,host=>open(host,{checkpoint:copy}),WAITING);
  }
  // This door takes only 'moved'.
  for (const earlierReaderRecords of ['dropped','kept',true]) await refusedUnread(h,host=>open(host,{earlierReaderRecords}),ONLY_MOVED);
  // 'moved' said before anything was respelled, then with the store respelled and the custody record not: the reason, in words.
  await assert.rejects(open(h.api,moved),CUSTODY_KEY);
  assert.deepEqual(h.read(),before);
  h.respellStoredKeys({custody:false});
  const halfway=h.read();
  await assert.rejects(open(h.api,moved),CUSTODY_KEY);
  assert.deepEqual(h.read(),halfway);
  // Following the advice to its end: the custody record's key respelled as well, then 'moved'. The reader continues where it was.
  h.respellStoredKeys();
  const respelled=h.read();
  assert.equal(respelled.keys[respelled.selected.readerKey].position,21);
  const reopened=await open(h.api,moved);
  assert.equal(reopened.status,'source');
  const last=Object.values(respelled.inbox).at(-1);
  // One place left out of the respelling, the key inside a stored acceptance: the reader says so, and accepts nothing.
  h.acceptanceKey(last.id,before.selected.readerKey);
  const left=h.read();
  await assert.rejects(reopened.owner.accept(last.id),says('The stored acceptance of this delivery names a reader key that is not spelled as this release spells reader keys, '+
    'so it cannot be matched to this reader, and nothing was accepted. Respell `key` inside each stored acceptance as the table "Stored reader keys" in CHANGELOG.md of this package says.'));
  assert.deepEqual(h.read(),left);
  h.acceptanceKey(last.id,respelled.selected.readerKey);
  assert.equal(await reopened.owner.accept(last.id),'accepted');
  assert.deepEqual(h.read(),respelled);
  // The join publishes from it, and the successor's checkpoint names its reader records.
  const ticket=await reopened.owner.stage({definition:extended(),dataRevision:next.dataRevision},'target');
  assert.notDeepEqual(ticket,unavailable);
  assert.deepEqual(await reopened.owner.publish(ticket),{status:'published'});
  const state=h.read();
  assert.equal(state.selected.kind,'successor');
  assert.equal(state.keys[state.selected.readerKey].position,21);
  assert.deepEqual(h.namesReaderRecords(),{name:'viz.acts',version:1});
  await assert.rejects(openDashboardJoin({mode:'reopen-successor',definition:extended(),identity:next,host:h.api,
    checkpoint:state.selected.checkpoint,receiver:h.receiver(),...moved}),NOT_NEEDED);
  return {position:21};
}
// The same for a published successor: its custody names the value-omission reader key and the transition's two keys.
async function earlierSuccessor(h) {
  if (!h.writtenBefore()) h.asWrittenBefore();
  const before=h.read();
  assert.equal(before.selected.kind,'successor');
  assert.ok(h.writtenBefore());
  assert.equal(before.selected.transition.targetReaderKey,before.selected.readerKey);
  assert.notEqual(before.selected.transition.sourceReaderKey,before.selected.readerKey);
  const open=(host,extra)=>openDashboardJoin({mode:'reopen-successor',definition:extended(),identity:next,host,
    checkpoint:h.read().selected.checkpoint,receiver:h.receiver(),...extra});
  await refusedUnread(h,host=>open(host),WAITING);
  await refusedUnread(h,host=>open(host,{earlierReaderRecords:'dropped'}),ONLY_MOVED);
  await assert.rejects(open(h.api,moved),CUSTODY_KEY);
  assert.deepEqual(h.read(),before);
  // Following the advice. The successor opens, and its next checkpoint needs no statement.
  h.respellStoredKeys();
  const respelled=h.read();
  // Each of the three keys a successor's custody names is checked on its own: one left in its earlier spelling is refused in words.
  for (const field of ['readerKey','sourceReaderKey','targetReaderKey']) {
    const named=state=>field==='readerKey'?state.selected.readerKey:state.selected.transition[field];
    assert.ok(h.spelledBefore(named(before)));
    assert.ok(!h.spelledBefore(named(respelled)));
    h.custodyKey(field,named(before));
    const left=h.read();
    await assert.rejects(open(h.api,moved),CUSTODY_KEY);
    assert.deepEqual(h.read(),left);
    h.custodyKey(field,named(respelled));
    assert.deepEqual(h.read(),respelled);
  }
  const admitted=await open(h.api,moved);
  assert.equal(admitted.status,'successor');
  assert.deepEqual(h.read(),respelled);
  h.checkpoint(await admitted.owner.checkpoint());
  assert.deepEqual(h.namesReaderRecords(),{name:'viz.acts',version:1});
  assert.equal((await successor(h)).status,'successor');
  await assert.rejects(open(h.api,moved),NOT_NEEDED);
  return {position:respelled.keys[respelled.selected.readerKey].position};
}
// What this door says in words whatever the custody holds. Each refusal reads nothing.
async function refuseInWords(h) {
  const checkpoint=h.read().selected.checkpoint;
  const reopen={mode:'reopen-source',definition:def(),identity,checkpoint};
  const NO_STORE=says("This door was given no reader store. A reader keeps its position in the host's store. Give it an object with a `transaction(key, apply)` method.");
  const before=h.read();
  for (const host of [undefined,{...h.api,store:undefined},{...h.api,store:{}}]) {
    await assert.rejects(openDashboardJoin({...reopen,host}),NO_STORE);
    await assert.rejects(openDashboardJoin({mode:'create-source',definition:def(),identity,host,inboxId:'other'}),NO_STORE);
  }
  // The table it adds is grouped by a calculation, and the host brings that one with it.
  const NO_GROUPS=says('A dashboard join groups the table it adds, and its host did not bring that calculation. Import { groupBy } from "vizfootprint/calculations" and name it on the host: { analyses: [groupBy] }.');
  for (const [analyses,words] of [[undefined,NO_GROUPS],[[],NO_GROUPS],[[rank],NO_GROUPS],[['groupBy'],/^Error: This dashboard join cannot use what its host brings: options\.analyses\[0\] is not a calculation of the library/]]) {
    const host={...h.api,analyses};
    await assert.rejects(openDashboardJoin({...reopen,host}),words);
    await assert.rejects(openDashboardJoin({mode:'create-source',definition:def(),identity,host,inboxId:'other'}),words);
  }
  // Following the advice opens.
  assert.equal((await restore(h)).status,'source');
  // A statement nothing needs: a checkpoint of this release, and a new source.
  await refusedUnread(h,host=>openDashboardJoin({...reopen,host,...moved}),NOT_NEEDED);
  await refusedUnread(h,host=>openDashboardJoin({mode:'create-source',definition:def(),identity,host,inboxId:'other',...moved}),
    says('`earlierReaderRecords` was given for a new history, and a new history has no earlier reader records. Open it without the option.'));
  // A checkpoint that names reader records this release does not read.
  const capsule=JSON.parse(checkpoint.body);
  const later=JSON.stringify({...JSON.parse(capsule.original.body),readerRecords:{name:'viz.acts',version:2}});
  await refusedUnread(h,host=>openDashboardJoin({...reopen,host,checkpoint:{...checkpoint,body:JSON.stringify({...capsule,original:{...capsule.original,body:later}})}}),
    says('This checkpoint names reader records that this release does not read. This release reads viz.acts version 1.'));
  // A checkpoint this door cannot read says nothing in words: it is unavailable, as it was.
  for (const body of ['not json',JSON.stringify({original:{body:'null'}}),JSON.stringify({original:{body:'7'}})]) {
    assert.deepEqual(await openDashboardJoin({...reopen,host:h.api,checkpoint:{...checkpoint,body}}),unavailable);
    assert.deepEqual(await openDashboardJoin({...reopen,host:h.api,checkpoint:{...checkpoint,body},...moved}),unavailable);
  }
  assert.deepEqual(await openDashboardJoin({...reopen,host:h.api,checkpoint:undefined}),unavailable);
  // A successor's receiver under its earlier format name, another door's format, or another version.
  const receiver=format=>({consumer:{format,version:1}});
  const successorDoor={mode:'reopen-successor',definition:extended(),identity:next,checkpoint};
  const LISTS=says("This door does not write the receiver's format. It writes: value-omission version 1. Name a format from this list in `format`, and its version in `version`.");
  for (const format of [h.earlierFormat('value-omission'),'native-match',undefined]) {
    await refusedUnread(h,host=>openDashboardJoin({...successorDoor,host,receiver:receiver(format)}),LISTS);
  }
  await refusedUnread(h,host=>openDashboardJoin({...successorDoor,host,receiver:undefined}),LISTS);
  await refusedUnread(h,host=>openDashboardJoin({...successorDoor,host,receiver:{consumer:{format:'value-omission',version:2}}}),
    says('This door writes value-omission version 1, and the receiver was opened with another version or none. Open it with `version: 1` when the receiving consumer decodes value-omission version 1.'));
  assert.deepEqual(h.read(),before);
}
return {earlierSource,earlierSuccessor,refuseInWords};
}
