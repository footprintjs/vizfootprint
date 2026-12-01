// Run once per evidence directory. The page owns a native Viz session; the Node receiver accepts projected pages.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, fsyncSync, mkdtempSync, openSync, readFileSync,
  renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { verifyPage } from './expected.mjs';

const [evidence, executablePath] = process.argv.slice(2);
assert.ok(evidence && executablePath, 'Pass the evidence directory and the owned fixture browser executable');
const file = name => join(evidence,name);
const sha = value => createHash('sha256').update(value).digest('hex');
const freeze = JSON.parse(readFileSync(file('PREFLIGHT.json')));
assert.equal(freeze.head,execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim());
assert.equal(execFileSync('git',['status','--porcelain','--untracked-files=normal'],{encoding:'utf8'}),'');
const bundle = readFileSync(file('fixture.bundle.js'));
assert.equal(sha(bundle),freeze.bundleSha256);
const receipt = {source:freeze.head, tree:freeze.tree, bundle:freeze.bundleSha256, started:new Date().toISOString(),
  controls:{}, deliveries:[], errors:[]};
writeFileSync(file('BROWSER.json'), JSON.stringify(receipt), {flag:'wx'});
const scratch = mkdtempSync(join(tmpdir(),'viz-ordered-consumer-'));
const inbox = join(scratch,'inbox.json');
const nonce = '/' + randomUUID();
const readName = 'viz.whats_here';
let issued, awaitingObservation, expectedMode = 'retain', origin, context, listening;
const actions = {brush:'Brush price 60–120', clear:'Clear price brush', pick:'Pick Casual',
  reencode:'Set scatter X to rating', agent:'Synthetic agent picks Formal', read:'Read ordered acts'};
function saveAcceptance(id, body) {
  const stored = existsSync(inbox) ? JSON.parse(readFileSync(inbox)) : {byId:{},outbox:{}};
  const page = JSON.parse(body);
  for (const row of page.acts) {
    if (Object.hasOwn(stored.byId,row.id)) assert.deepEqual(stored.byId[row.id],row);
    stored.byId[row.id] = row;
  }
  if (Object.hasOwn(stored.outbox,id)) assert.equal(stored.outbox[id],sha(body));
  stored.outbox[id] = sha(body);
  writeFileSync(inbox+'.next', JSON.stringify(stored),{flush:true});
  renameSync(inbox+'.next',inbox);
  const directory = openSync(scratch,'r');
  try {fsyncSync(directory);} finally {closeSync(directory);}
  assert.equal(JSON.parse(readFileSync(inbox)).outbox[id],sha(body));
}
function enqueue(name, args) {
  if (name !== readName || JSON.stringify(args) !== '{"of":["acts"]}') return undefined;
  return {name,args};
}
const server = createServer(async (req,res) => {
  try {
    if (!origin || req.headers.host !== new URL(origin).host) {res.writeHead(403).end(); return;}
    res.setHeader('Cache-Control','no-store');
    if (req.method === 'GET' && req.url === nonce) {
      res.setHeader('Content-Type','text/html; charset=utf-8');
      res.end('<!doctype html><meta charset=utf-8><title>Viz local consumer fixture</title><main><h1>Dresses dashboard fixture</h1>' +
        Object.entries(actions).map(([value,label]) => '<button value="'+value+'">'+label+'</button>').join(' ') +
        '<output></output></main><script type=module src="'+nonce+'/bundle.js"></script>');
      return;
    }
    if (req.method === 'GET' && req.url === nonce+'/bundle.js') {res.setHeader('Content-Type','text/javascript');res.end(bundle);return;}
    if (req.method !== 'POST' || req.headers.origin !== origin ||
        !['/offer','/page','/observed'].some(path=>req.url===nonce+path)) {res.writeHead(403).end();return;}
    let size=0;
    const buffers=[];
    for await (const buffer of req) {
      size+=buffer.length;
      if (size>20000) {res.writeHead(413).end();return;}
      buffers.push(buffer);
    }
    const message=JSON.parse(Buffer.concat(buffers).toString());
    const {id} = message;
    assert.match(id,/^[0-9a-f-]{36}$/);
    let answer;
    if (req.url === nonce+'/offer') {
      assert.equal(awaitingObservation,undefined);
      issued=id;
      const command=enqueue(readName,{of:['acts']});
      answer={...command,context:{toolCallId:randomUUID(),historyDeliveryId:id}};
    } else if (req.url === nonce+'/page') {
      assert.equal(id,issued);
      const {body}=message;
      assert.equal(typeof body,'string');
      const bytes=Buffer.byteLength(body);
      assert.ok(bytes<=8192);
      const page=JSON.parse(body);
      assert.equal(page.delivery,id);
      assert.equal(body,JSON.stringify(page,null,1));
      if (expectedMode==='empty') assert.deepEqual(page,{status:'ready',delivery:id,boundary:'done',acts:[]});
      else verifyPage(page);
      const event={id,bytes,sha256:sha(body),body,acceptancePersisted:false};
      receipt.deliveries.push(event);
      if (expectedMode==='accept') {
        saveAcceptance(id,body);
        event.acceptancePersisted=true;
      }
      awaitingObservation=id;
      answer={accepted:event.acceptancePersisted?id:null};
    } else {
      assert.equal(id,awaitingObservation);
      receipt.deliveries.at(-1).observed={before:message.before,after:message.after,boot:message.boot,count:message.count};
      awaitingObservation=undefined;
      issued=undefined;
      answer={ok:true};
    }
    res.setHeader('Content-Type','application/json');res.end(JSON.stringify(answer));
  } catch (error) {receipt.errors.push(error.message);res.writeHead(400).end();}
});
try {
  assert.equal(enqueue('viz.paths',{action:'rename'}),undefined);
  assert.equal(enqueue(readName,{of:['acts'],accept:'s5'}),undefined);
  receipt.controls.readOnlyAdmission=true;
  server.listen(0,'127.0.0.1');await once(server,'listening');listening=true;
  origin='http://127.0.0.1:'+server.address().port;
  context=await chromium.launchPersistentContext(join(scratch,'profile'),{executablePath,headless:true,timeout:15000,
    args:['--disable-background-networking','--disable-component-update'],serviceWorkers:'block'});
  const external=[];
  await context.route('**/*',route=>{
    if (new URL(route.request().url()).origin===origin) return route.continue();
    external.push(new URL(route.request().url()).origin);return route.abort();
  });
  const page=context.pages()[0];
  page.setDefaultTimeout(8000);
  page.on('pageerror',error=>receipt.errors.push(error.message));
  const main=page.locator('main[data-ready="true"]');
  async function boot() {
    await main.waitFor();
    const info=await main.evaluate(el=>({...el.dataset}));
    assert.equal(sha(info.menu),freeze.menuSha256);
    assert.equal(JSON.parse(info.menu).length,9);
    return {boot:info.boot,restored:info.restored,count:info.count};
  }
  async function press(action) {
    const turn=Number(await main.getAttribute('data-turn')||0);
    await page.getByRole('button',{name:actions[action],exact:true}).click();
    await page.waitForFunction(n=>{
      const state=document.querySelector('main').dataset;
      return state.error || Number(state.turn)===n+1;
    },turn);
    assert.equal(await main.getAttribute('data-error'),null);
  }
  await page.goto(origin+nonce,{waitUntil:'load'});
  const first=await boot();
  assert.equal(first.restored,'false');assert.equal(first.count,'0');
  for (const name of ['brush','clear','pick','reencode','agent']) await press(name);
  await press('read');
  const before=receipt.deliveries[0];
  assert.equal(before.observed.before,0);assert.equal(before.observed.after,0);
  assert.equal(existsSync(inbox),false);
  await page.reload({waitUntil:'load'});
  const second=await boot();
  assert.notEqual(first.boot,second.boot);assert.equal(second.restored,'true');assert.equal(second.count,'5');
  expectedMode='accept';await press('read');
  const repeated=receipt.deliveries[1];
  assert.equal(before.body,repeated.body);assert.equal(before.id,repeated.id);
  assert.equal(repeated.observed.before,0);assert.equal(repeated.observed.after,5);
  assert.equal(repeated.observed.boot,second.boot);
  receipt.accepted=JSON.parse(readFileSync(inbox));
  assert.deepEqual(Object.keys(receipt.accepted.byId),['s1','s2','s3','s4','s5']);
  expectedMode='empty';await press('read');
  const empty=receipt.deliveries[2];assert.notEqual(empty.id,before.id);
  assert.equal(empty.observed.before,5);assert.equal(empty.observed.after,5);
  receipt.browser=await page.evaluate(()=>navigator.userAgent);
  Object.assign(receipt.controls,{reloads:1,first,second,unchangedMenuSha256:freeze.menuSha256,
    fullDeltaMatches:5,unchangedReplayBytes:true,acceptedBeforeAcknowledgment:true,externalRequests:external});
  assert.deepEqual(external,[]);assert.deepEqual(receipt.errors,[]);
  receipt.passed=true;
} catch (error) {receipt.failure=error.stack;process.exitCode=1;}
finally {
  try {if (context) await context.close();} catch(error) {receipt.cleanupError=error.message;process.exitCode=1;}
  if (listening) {const closed=once(server,'close');server.close();server.closeAllConnections();await closed;}
  if (!receipt.cleanupError) rmSync(scratch,{recursive:true});
  else receipt.retainedScratch=scratch;
  receipt.cleaned=!existsSync(scratch);
  receipt.finished=new Date().toISOString();
  writeFileSync(file('BROWSER.json'), JSON.stringify(receipt,null,2)+'\n');
  console.log(JSON.stringify({passed:receipt.passed,bytes:receipt.deliveries.map(x=>x.bytes),failure:receipt.failure,cleaned:receipt.cleaned}));
}
