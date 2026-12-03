import { describe, it, expect, onTestFinished } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { receiverTransport } from './receiverTransport.fixture.mjs';
import { openHistoryReader, openOrderedHistory } from 'vizfootprint/session';
import { buildDashboard } from 'vizfootprint/def';
import { makeDashboardDef } from '../dashboard.fixture.js';

const digest = body => createHash('sha256').update(body).digest('hex');
async function host() {
  // One reader, one policy and one unchanged partition for the entire case.
  const dir = mkdtempSync(join(tmpdir(),'viz-accept-'));
  onTestFinished(()=>rmSync(dir,{recursive:true,force:true}));
  function access(fn) {
    const db = new DatabaseSync(join(dir,'reader.db'));
    try { return fn(db); } finally { db.close(); }
  }
  access(db=>db.exec(`
    CREATE TABLE route (generation INTEGER);
    INSERT INTO route VALUES (1);
    CREATE TABLE slot (revision INTEGER, state TEXT);
    INSERT INTO slot VALUES (0, NULL);
    CREATE TABLE acceptance (id TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE application (id TEXT PRIMARY KEY, digest TEXT, act TEXT);
  `));
  const history = openOrderedHistory(buildDashboard(makeDashboardDef()).createSession(),
    {stream:'fixture',generation:'one',dataRevision:'rows'});
  const grant = {session:history.session,reader:'one',revision:'v1',allows:()=>true};
  const selection = await history.session.dispatch({verb:'select',viewId:'bar',field:'category',
    values:['Formal','Work'],exclude:true,cause:{requestedBy:'user',computedBy:'user'}});
  expect(selection.ok).toBe(true);
  const hooks = {};
  function boundary(name) {
    const fn = hooks[name];
    delete hooks[name];
    fn?.();
  }
  const current = () => access(db=>db.prepare('SELECT generation FROM route').get().generation);
  const replace = () => access(db=>db.exec('UPDATE route SET generation=generation+1'));
  function open({match=true,wrongStore=false}={}) {
    const generation = current(), receiver = {};
    const boundStore = {holds:{name:'viz.acts',version:1},transaction(_key,apply) {
      // Stage from a durable snapshot. The state revision prevents conflicting snapshots from both winning.
      const original = access(db=>db.prepare('SELECT * FROM slot').get());
      let state = JSON.parse(original.state), receipt;
      const result = apply({
        read:()=>state ?? undefined, write:value=>{state=value;},
        accepted:id=>access(db=>JSON.parse(db.prepare('SELECT value FROM acceptance WHERE id=?').get(id)?.value ?? 'null')),
        rememberAcceptance:(id,value)=>{receipt={id,value};},
      });
      boundary('staged');
      access(db=>{
        db.exec('BEGIN IMMEDIATE');
        try {
          const cas=db.prepare('UPDATE slot SET revision=revision+1,state=? WHERE revision=? AND (SELECT generation FROM route)=?');
          if (cas.run(JSON.stringify(state),original.revision,generation).changes !== 1) throw Error('superseded transaction');
          if (receipt) db.prepare('INSERT INTO acceptance VALUES (?,?)').run(receipt.id,JSON.stringify(receipt.value));
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
      });
      boundary('committed');
      return result;
    }};
    const capability = {
      format:'native-match',version:1, receiver,
      currentReceiver:()=>match && current()===generation ? receiver : undefined,
      openPartition:(_legacy,_match,supplied)=>supplied===boundStore,
      hasApplied:(id,body)=>access(db=>db.prepare('SELECT digest FROM application WHERE id=?').get(id)?.digest===digest(body)),
    };
    return openHistoryReader(history,wrongStore ? {...boundStore} : boundStore,()=>grant,undefined,capability);
  }
  // Storing the observed act is this consumer's application. Its ID, digest and act are one durable row.
  function apply(id,body) {
    const page=JSON.parse(body);
    expect(page.delivery).toBe(id);
    expect(page.acts).toMatchObject([{id:selection.commit.id,value:{values:['Formal','Work'],exclude:true}}]);
    return access(db=>db.prepare('INSERT OR IGNORE INTO application VALUES (?,?,?)')
      .run(id,digest(body),JSON.stringify(page.acts[0])).changes);
  }
  const snapshot=()=>access(db=>{
    const state=JSON.parse(db.prepare('SELECT state FROM slot').get().state);
    return {position:state.position, pending:state.window?.pending?.id,
      receipts:db.prepare('SELECT count(*) AS n FROM acceptance').get().n,
      applications:db.prepare('SELECT count(*) AS n FROM application').get().n};
  });
  return {open,replace,current,hooks,apply,snapshot,access};
}
function issue(reader) {
  expect(reader.qualify()).toBe('ready');
  return reader.issue();
}
describe('durable acceptance under receiver replacement in the same partition',()=>{
  it.each(['staged','committed','queued'])('serializes replacement when acknowledgement is %s',async phase=>{
    const h=await host();
    expect(()=>h.open({wrongStore:true})).toThrow('partition unavailable');
    const reader=h.open(), id=issue(reader), body=reader.page(id);
    const originalGeneration=h.current();
    const transport=receiverTransport(h.current);
    const original=transport.connect(originalGeneration);
    expect(transport.send(originalGeneration,original.port,body)).toBe(true);
    const incoming=original.take();
    expect(incoming).toEqual({message:body});
    expect(h.apply(id,incoming.message)).toBe(1);
    expect(reader.accept(randomUUID())).toBe('unavailable');
    expect(h.snapshot()).toEqual({position:0,pending:id,receipts:0,applications:1});
    if (phase!=='queued') h.hooks[phase]=h.replace;
    if (phase==='staged') {
      let failure;
      try { reader.accept(id); } catch (error) { failure=error; }
      expect(h.snapshot()).toEqual({position:0,pending:id,receipts:0,applications:1});
      expect(failure?.message).toBe('superseded transaction');
    } else {
      const outcome=reader.accept(id);
      if (phase==='queued') {
        expect(outcome).toBe('accepted');
        h.replace();
      } else {
        expect(outcome).toBe('unavailable');
      }
      expect(transport.send(originalGeneration,original.port,outcome)).toBe(false);
      expect(h.snapshot()).toEqual({position:1,pending:undefined,receipts:1,applications:1});
    }
    expect(original.take()).toBeUndefined();
    expect(()=>h.open({match:false})).toThrow('partition unavailable');
    h.replace();
    const nextGeneration=h.current();
    const successor=transport.connect(nextGeneration);
    const recovered=h.open();
    if (phase==='staged') {
      expect(issue(recovered)).toBe(id);
      const page=recovered.page(id);
      expect(page).toBe(body);
      expect(transport.send(nextGeneration,original.port,page)).toBe(false);
      expect(transport.send(nextGeneration,successor.port,page)).toBe(true);
      expect(original.take()).toBeUndefined();
      const redelivered=successor.take();
      expect(redelivered).toEqual({message:body});
      expect(h.apply(id,redelivered.message)).toBe(0);
    }
    const acceptance=recovered.accept(id);
    expect(acceptance).toBe('accepted');
    expect(transport.send(nextGeneration,original.port,acceptance)).toBe(false);
    expect(transport.send(nextGeneration,successor.port,acceptance)).toBe(true);
    expect(original.take()).toBeUndefined();
    expect(successor.take()).toEqual({message:acceptance});
    expect(successor.take()).toBeUndefined();
    expect(recovered.accept(id)).toBe('accepted');
    expect(h.snapshot()).toEqual({position:1,pending:undefined,receipts:1,applications:1});
  });
  it('refuses an application receipt with a different digest',async()=>{
    const h=await host(), reader=h.open(), id=issue(reader), body=reader.page(id);
    expect(h.apply(id,body)).toBe(1);
    // The application is present but its saved digest disagrees with the exact delivery.
    h.access(db=>db.prepare('UPDATE application SET digest=? WHERE id=?').run(digest(body+' '),id));
    expect(reader.accept(id)).toBe('unavailable');
    expect(h.snapshot()).toEqual({position:0,pending:id,receipts:0,applications:1});
  });
});
