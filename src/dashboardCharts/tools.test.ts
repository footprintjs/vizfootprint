import { describe, expect, it, vi } from 'vitest';
import { dashboardChartTools, type ChartChange, type ChartRecipe, type ChartSnapshot, type DashboardChartPort } from './index.js';
const examples: ChartRecipe[] = [
  { id: 'units', title: 'Units per region', goal: 'compare', category: {field:'region'}, measure: {field:'n'}, aggregate:'observed' },
  { id: 'range', title: 'Range', goal: 'distribution', measure: {field:'n'}, bins:3 },
  { id: 'heat', title: 'Relationships', goal: 'correlation', fields: [{field:'n'},{field:'other'}] },
];
const data = [{ region:'A', n:0, other:6 }, { region:'B', n:1, other:4 }, { region:'C', n:3, other:0 }];
function setup(recipes = examples) {
  let snapshot: ChartSnapshot | undefined = { revision:'v1', visible:[], rowsFor:()=>data };
  const commit = vi.fn((change: ChartChange) => {
    if (snapshot?.revision !== change.revision) return false;
    snapshot = {...snapshot, revision: snapshot.revision + '+', visible: change.after};
    return true;
  });
  const port = dashboardChartTools({ recipes, current:()=>snapshot, commit });
  return {port, commit, update(patch?:Partial<ChartSnapshot>) {
    snapshot = patch && {...snapshot!, ...patch};
  }};
}
const add = 'viz.add_chart', remove = 'viz.remove_chart';
function ready(port: DashboardChartPort, args: unknown, name = add) {
  const p = port.prepare(name, args);
  if (p.status !== 'ready') throw Error(p.reason);
  return p;
}
describe('viewer-approved dynamic charts', () => {
  it('offers the three intents, keeps rows out of tools and changes the menu only after approval',async()=>{
    const {port,commit}=setup();
    expect(port.tools.map(t=>t.name)).toEqual([add]);
    expect(JSON.stringify(port.tools)).not.toContain('"region":"A"');
    for (const {goal,id} of examples) {
      const held = ready(port,{goal});
      expect(held.result).toMatchObject({status:'awaiting-viewer',id,action:'add'});
      expect(held.result.why.length).toBeGreaterThan(20);
      expect(port.panels().some(p=>p.recipe.id===id)).toBe(false);
      expect(await held.approve()).toMatchObject({status:'applied',change:{action:'add',id}});
      expect((await held.approve()).status).toBe('refused');
      expect(held.decline().status).toBe('refused');
      expect(port.prepare(add,{goal})).toHaveProperty('status','refused');
    }
    expect(port.panels().map(p=>p.data?.goal)).toEqual(['compare','distribution','correlation']);
    expect(commit).toHaveBeenCalledTimes(3);
    expect(port.tools.map(t=>t.name)).toEqual([remove]);
    const keep=ready(port,{id:'range'},remove);
    expect(keep.decline().status).toBe('declined');
    expect((await keep.approve()).status).toBe('refused');
    expect(port.panels()).toHaveLength(3);
    const drop=ready(port,{id:'range'},remove);
    expect(drop.result.action).toBe('remove');
    expect((await drop.approve()).status).toBe('applied');
    expect(port.panels().map(p=>p.recipe.id)).toEqual(['units','heat']);
    expect(port.tools.map(t=>t.name)).toEqual([add,remove]);
  });
  it('does not guess between several comparisons or remove fixed views',()=>{
    const {port,commit} = setup([...examples,{...examples[0]!,id:'west'}]);
    expect(port.prepare(add,{goal:'compare'})).toMatchObject({status:'refused',reason:expect.stringContaining('id')});
    expect(ready(port,{goal:'compare',id:'west'}).result.id).toBe('west');
    const getter = vi.fn();
    const invalid = [null,1,[],{},Object.create({goal:'compare'}), {goal:3},{goal:''},{[Symbol()]:1}, {goal:'compare',approve:true},
      Object.defineProperty({},'goal',{get:getter}),{goal:'compare',id:'range'},{goal:'wrong'}];
    for (const args of invalid) expect(port.prepare(add,args).status).toBe('refused');
    for (const args of [{id:'fixed'},{id:'units',goal:'compare'},{}]) expect(port.prepare(remove,args).status).toBe('refused');
    expect(port.prepare('wrong',{id:'west'}).status).toBe('refused');
    expect(getter).not.toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
    for (const recipes of [[],[...examples,...examples],Array.from({length:25},(_,i)=>({...examples[0]!,id:String(i)}))])
      expect(()=>setup(recipes)).toThrow();
  });
  it('limits shelf size and refuses invalid or withdrawn contexts',()=>{
    const recipes=Array.from({length:8},(_,i)=>({...examples[0]!,id:String(i)}));
    for(const visible of [['x'],['1','1'],recipes.map(r=>r.id)]) {
      const {port,update}=setup(recipes);
      update({visible});
      expect(port.tools).toEqual([]);
      expect(port.panels()).toEqual([]);
      expect(port.prepare(add,{goal:'compare'}).status).toBe('refused');
    }
    const {port,update}=setup(recipes);
    update({visible:recipes.slice(0,6).map(r=>r.id)});
    expect(port.tools.map(t=>t.name)).toEqual([remove]);
    expect(port.prepare(add,{goal:'compare',id:'7'}).status).toBe('refused');
    update();
    expect(port.tools).toEqual([]);
  });
  it('checks freshness before and after reads, at approval and at the host write',async()=>{
    const {port,update,commit} = setup();
    const next=()=>ready(port,{goal:'distribution'});
    const one=next(), two=next();
    expect((await one.approve()).status).toBe('applied');
    expect((await two.approve()).status).toBe('refused');
    const stale=ready(port,{id:'range'},remove);
    update({visible:['units']});
    expect((await stale.approve()).status).toBe('refused');
    const lost = next();
    update({rowsFor:()=>undefined});
    expect((await lost.approve()).status).toBe('refused');
    expect(port.panels()[0]?.data).toBeNull();
    expect(port.prepare(add,{goal:'distribution'}).status).toBe('refused');
    update({rowsFor:()=>{throw new Error('private');}});
    expect(JSON.stringify(port.prepare(add,{goal:'distribution'}))).not.toContain('private');
    let rev = 0;
    const drift = ()=>{update({revision:String(++rev)});return data;};
    update({rowsFor:drift});
    expect(port.panels()).toEqual([]);
    expect(port.prepare(add,{goal:'distribution'}).status).toBe('refused');
    update({rowsFor:()=>data});
    const staleRead=next();
    update({rowsFor:drift});
    expect((await staleRead.approve()).status).toBe('refused');
    update({rowsFor:()=>data});
    commit.mockReturnValueOnce(false);
    expect((await next().approve()).status).toBe('refused');
    const gone=next();
    update();
    expect((await gone.approve()).status).toBe('refused');
    expect(commit).toHaveBeenCalledTimes(2);
  });
  it('uses the same provider naming scheme for disclosure and dispatch',()=>{
    const port=dashboardChartTools({recipes:examples,namespace:'charts',names:'api-safe',
      current:()=>({revision:'a',visible:['range'],rowsFor:()=>data}),commit:()=>false});
    const [adding,removing]=port.tools;
    for(const tool of [adding!,removing!]){
      expect(tool.name).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(port.instructions).toContain(tool.name);
    }
    expect(port.prepare(add,{goal:'compare'}).status).toBe('refused');
    expect(port.prepare(adding!.name,{goal:'compare'}).status).toBe('ready');
    expect(port.prepare(removing!.name,{id:'range'}).status).toBe('ready');
  });
  it('stops before probing a second source when a mutable host revokes access',()=>{
    const rowsFor=vi.fn(()=>{snapshot.revision='gone';return data;});
    const snapshot={revision:'live',visible:['units','heat'],rowsFor};
    const port=dashboardChartTools({recipes:examples,current:()=>snapshot,commit:()=>false});
    expect(port.panels()).toEqual([]);
    expect(rowsFor).toHaveBeenCalledTimes(1);
    for(const current of [()=>{throw Error('private')},()=>({...snapshot,revision:''}),()=>({...snapshot,visible:null as never})])
      expect(dashboardChartTools({recipes:examples,current,commit:()=>false}).tools).toEqual([]);
  });
  it('consumes before a write starts and avoids retries after a lost acknowledgement',async()=>{
    const {port,commit}=setup();
    let release!:()=>void;
    const pending = new Promise<void>(resolve=>{release=resolve;});
    commit.mockImplementationOnce((()=>pending.then(()=>{throw Error('private');})) as never);
    const held=ready(port,{goal:'compare'});
    const answer=held.approve();
    expect((await held.approve()).status).toBe('refused');
    expect(held.decline().status).toBe('refused');
    release();
    expect(await answer).toMatchObject({status:'unknown'});
    expect(commit).toHaveBeenCalledTimes(1);
    commit.mockReturnValueOnce('yes' as never);
    expect((await ready(port,{goal:'compare'}).approve()).status).toBe('unknown');
  });
  it('holds concurrent proposals to the same host compare-and-set at the actual write',async()=>{
    let release!:()=>void, revision='0';
    const pending = new Promise<void>(resolve=>{release=resolve;});
    const port=dashboardChartTools({recipes:examples,current:()=>({revision,visible:[],rowsFor:()=>data}),
      async commit(change){
        await pending;
        if(change.revision!==revision) return false;
        revision='1';
        return true;
      }});
    const requests=examples.map(r=>ready(port,{goal:r.goal}).approve());
    release();
    expect((await Promise.all(requests)).map(r=>r.status)).toEqual(['applied','refused','refused']);
  });
});
