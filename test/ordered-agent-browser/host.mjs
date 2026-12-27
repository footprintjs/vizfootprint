// Single-window, single-writer fixture. The private application's storage and policy are host-owned.
import { allCalculations } from 'vizfootprint/calculations';
import { buildDashboard } from 'vizfootprint/def';
import { vizAsTools, applySurfaceDelta } from 'vizfootprint/agent';
import { openOrderedHistory, restoreOrderedHistory, openHistoryReader } from 'vizfootprint/session';

const identity = {stream:'dresses', generation:'local-demo', dataRevision:'40-fixed-rows'};
const actions = {
  brush: {verb:'filter', viewId:'scatter', field:'price', range:[60,120]},
  clear: {verb:'filter', viewId:'scatter', field:'price', range:null},
  pick: {verb:'select', viewId:'bar', field:'category', value:'Casual'},
  reencode: {verb:'reencode', viewId:'scatter', channel:'x', field:'rating'},
  agent: {verb:'select', viewId:'bar', field:'category', value:'Formal'},
};
const snapshotKey = 'viz.fixture.checkpoint';

export async function openFixture(makeDashboardDef, storage) {
  const create = () => buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
  const checkpoint = JSON.parse(storage.getItem(snapshotKey));
  const history = checkpoint
    ? await restoreOrderedHistory(create, identity, checkpoint.body, checkpoint.sha256)
    : openOrderedHistory(create(), identity);
  const {session} = history;
  const grant = Object.freeze({session, reader:'local-analyst', revision:'dresses-projection-1',
    allows: row => (row.viewId === 'scatter' && row.field === 'price') ||
      (row.viewId === 'bar' && row.field === 'category') ||
      (row.viewId === 'encoding:scatter' && row.field === 'x')});
  let readerKey;
  const store = {transaction(key, change) {
    readerKey = key;
    const slot = JSON.parse(storage.getItem(key)) ?? {receipts:{}};
    const result = change({
      read: () => slot.state,
      write: state => {slot.state = state;},
      accepted: id => slot.receipts[id],
      rememberAcceptance: (id, receipt) => {slot.receipts[id] = receipt;},
    });
    storage.setItem(key, JSON.stringify(slot));
    return result;
  }};
  const reader = openHistoryReader(history, store, () => grant);
  const port = vizAsTools(session, {acts:reader});
  const user = vizAsTools(session, {as:'user'});
  const agent = vizAsTools(session, {as:'agent'});
  const plain = vizAsTools(session);
  const full = () => port.call('viz.whats_here');
  let previous = await full();
  const menu = JSON.stringify(port.tools());
  if (menu !== JSON.stringify(plain.tools())) throw Error('Default tool descriptors changed');

  return {
    menu,
    restored: Boolean(checkpoint),
    position: () => readerKey ? JSON.parse(storage.getItem(readerKey))?.state?.position ?? 0 : 0,
    length: () => history.length,
    async perform(action) {
      const actorPort = action === 'agent' ? agent : user;
      const result = await actorPort.call('viz.dispatch', actions[action]);
      if (!result.ok) throw Error('Fixture action refused: ' + JSON.stringify(result));
      const current = await full();
      if (JSON.stringify(current) !== JSON.stringify(await plain.call('viz.whats_here'))) throw Error('Default state changed');
      const delta = await port.call('viz.whats_here', {since:previous.asOf});
      const rebuilt = applySurfaceDelta(previous, delta);
      if (!rebuilt.ok || JSON.stringify(rebuilt.answer) !== JSON.stringify(current)) throw Error('State delta mismatch');
      previous = current;
      storage.setItem(snapshotKey, JSON.stringify(await history.checkpoint()));
      return result.commit.id;
    },
    offer() {
      if (reader.qualify() !== 'ready') throw Error('Small fixture window did not qualify');
      const id = reader.issue();
      if (!id) throw Error('Fixture delivery unavailable');
      return id;
    },
    async read(command, issued) {
      // Browser enforces the relay contract independently of the server. No mutation is routed here.
      if (command.name !== 'viz.whats_here' || JSON.stringify(command.args) !== '{"of":["acts"]}' ||
          command.context?.historyDeliveryId !== issued) return JSON.stringify({status:'unavailable'},null,1);
      return JSON.stringify(await port.call(command.name, command.args, command.context), null, 1);
    },
    acknowledge: id => reader.accept(id),
    dispose: () => reader.dispose(),
  };
}
