/** Every snippet on the site is a file that runs. The pages show the part between `show` and `end`. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inspect } from 'node:util';
import { snippet } from './support/page.mjs';

const { createElement } = await import('react');
const { renderToStaticMarkup } = await import('react-dom/server');
const { vizAsTools } = await import('vizfootprint');
const { session } = await snippet('connect.ts');
const { step } = await snippet('hook.ts');

const steps = () => session.commits('path').filter(({ kind }) => kind === 'point').length;

test('the agent’s call lands as a step', () => {
  assert.equal(step.ok, true);
  assert.equal(step.commit.value, 'Phoenix');
});

test('the path prints as the page says', async () => {
  const { lines } = await snippet('retrace.ts');
  assert.deepEqual(lines, ['s1 agent where America West flies most']);
});

test('the bookmark becomes a section with its step', async () => {
  const { story } = await snippet('tell.ts');
  assert.equal(story.meta.title, 'Which airline is late less often?');
  assert.deepEqual(story.sections.map(({ heading }) => heading), ['Where America West flies']);
  assert.equal(story.bookmarks[0].steps.length, 1);
});

test('a chart a person can press draws its bars', async () => {
  const { NumberOfFlights } = await snippet('adjust.tsx');
  const page = renderToStaticMarkup(createElement(NumberOfFlights));
  for (const words of ['Phoenix', 'Seattle', 'Alaska', 'America West']) assert.match(page, new RegExp(words));
});

test('the first dashboard draws two charts and its history', async () => {
  const { default: Dashboard } = await snippet('start.tsx');
  const page = renderToStaticMarkup(createElement(Dashboard));
  for (const words of ['North', 'South', 'East', 'Tea', 'Coffee']) assert.match(page, new RegExp(words));
});

test('a later look says what has not changed', async () => {
  const { changes } = await snippet('look.ts');
  assert.equal(changes.ok, true);
  assert.ok(changes.omitted.some(({ reason }) => reason === 'unchanged-since'));
});

test('a model gets nine tools with names every provider accepts', async () => {
  const { definitions, runTool } = await snippet('model.ts');
  assert.equal(definitions.length, 9);
  for (const tool of definitions) {
    assert.deepEqual(Object.keys(tool), ['name', 'description', 'inputSchema']);
    assert.match(tool.name, /^[a-zA-Z0-9_-]{1,64}$/);
  }
  assert.equal(JSON.parse(await runTool('whats_here', {})).ok, true);
});

test('the server has the same nine tools, and tells how to work with them', async () => {
  const [{ server }, { Client }, { InMemoryTransport }] = await Promise.all([snippet('mcp.ts'), import('@modelcontextprotocol/sdk/client/index.js'), import('@modelcontextprotocol/sdk/inMemory.js')]);
  const [here, there] = InMemoryTransport.createLinkedPair();
  await server.connect(there);
  const client = new Client({ name: 'a-client', version: '0.0.0' });
  await client.connect(here);
  assert.equal(client.getServerVersion().name, 'flight-delays');
  assert.match(client.getInstructions(), /Call viz\.whats_here first/);
  assert.equal((await client.listTools()).tools.length, 9);
  const { content } = await client.callTool({ name: 'viz.whats_here', arguments: {} });
  assert.equal(JSON.parse(content[0].text).ok, true);
  await client.close();
});

test('a call that names no chart is refused, with the closest real one', async () => {
  const before = steps();
  const { answer } = await snippet('refused.ts');
  assert.equal(answer.ok, false);
  assert.equal(answer.gap.detail, 'no declared view "flow"');
  assert.deepEqual(answer.gap.nearest, [{ viewId: 'flown', label: 'Number of flights' }]);
  assert.equal(steps(), before);
});

test('a column that is not there is refused, and a value no row holds is not', async () => {
  const agent = vizAsTools(session, { as: 'agent' });
  const call = (args) => agent.call('viz.dispatch', { verb: 'select', intent: 'x', viewId: 'flown', field: 'airport', value: 'Phoenix', ...args });
  assert.equal((await call({ field: 'planet' })).ok, false);
  assert.equal((await call({ value: 'Atlantis' })).ok, true);
  assert.equal((await agent.call('viz.whats_here', {})).selectedRowCount, 0);
  await call({ value: null });
});

test('a note links its words to a step, and a missing step is refused', async () => {
  const { note } = await snippet('note.ts');
  assert.equal(note.ok, true);
  const agent = vizAsTools(session, { as: 'agent', notes: true });
  assert.equal((await agent.call('viz.note', { text: 'See [this](#s99).' })).ok, false);
});

test('a step waits for a yes, and a no changes nothing', async () => {
  const { tools, person } = await snippet('ask.ts');
  const call = (value) => tools.call('viz.dispatch', { verb: 'select', viewId: 'flown', field: 'airport', value, intent: 'try it' });
  assert.equal((await call('Seattle')).ok, true);
  const before = steps();
  person.says = false;
  assert.equal((await call('San Diego')).ok, false);
  assert.equal(steps(), before);
});

test('the charts stand in the one list of the page, and leave it again', async () => {
  const { charts, answer, list, trail } = await snippet('list.ts');
  assert.deepEqual([answer.ended, answer.say.ok], ['done', true]);
  const { session: here } = await snippet('connect.ts');
  await here.dispatch({ verb: 'select', viewId: 'flown', field: 'airport', value: 'Seattle', cause: { requestedBy: 'user', computedBy: 'user', intent: 'a click' } });
  const lines = trail.steps().filter(({ action, ended }) => action === 'viz.dispatch' && ended === 'done');
  assert.deepEqual(lines.map(({ by }) => by.kind), ['agent', 'user']);
  assert.doesNotMatch(JSON.stringify(trail.steps()), /Phoenix|Seattle/);
  charts.leave();
  assert.deepEqual(list.offers('agent').map(({ action }) => action), ['page.print']);
});

test('going back and stepping again keeps both paths', async () => {
  const { names, sides } = await snippet('paths.ts');
  assert.deepEqual(names, ['main', 'san-diego-instead']);
  assert.deepEqual([sides.a.rows, sides.b.rows], [2, 2]);
});

test('the way back from an answer has the pick and the column it stands on', async () => {
  const { steps } = await snippet('back.ts');
  assert.deepEqual(steps, ['who-is-late-less', 'start-with-phoenix', 'how-many-are-late']);
});

test('a ready-made calculation lands its column', async () => {
  const { session: calculated } = await snippet('calculate.ts');
  const { rows: late } = await calculated.viewQuery({ columns: ['flights', 'delayed', 'late'] });
  assert.ok(late.length > 0 && late.every((row) => row.late === row.delayed / row.flights));
});

test('a declared link dims rows instead of dropping them', async () => {
  const { session: linked } = await snippet('links.ts');
  await linked.dispatch({ verb: 'select', viewId: 'flown', field: 'airport', value: 'Phoenix', cause: { requestedBy: 'user', computedBy: 'user' } });
  assert.deepEqual(linked.clausesFor('share').map(({ response }) => response), ['highlight']);
});

test('a chart you draw yourself can say what it shows', async () => {
  const { packet, read } = await snippet('bind.ts');
  assert.ok(packet);
  assert.match(JSON.stringify(read()), /Orders by region/);
});

test('a chart’s places are looked up by its name', async () => {
  const { views } = await snippet('places.ts');
  assert.deepEqual(views('flown').shows, { x: 'airport' });
  assert.equal(views('nope'), undefined);
});

test('an answer printed beside a sample is the answer it gives', async () => {
  const { answer } = await snippet('refused.ts');
  const { names } = await snippet('paths.ts');
  const { lines } = await snippet('retrace.ts');
  const { steps: back } = await snippet('back.ts');
  const tight = (text) => text.replace(/\s+/g, '');
  const printed = [
    ['refused.ts', `answer.ok ${inspect(answer.ok)}`],
    ['refused.ts', `answer.gap.detail ${inspect(answer.gap.detail)}`],
    ['refused.ts', `answer.gap.nearest ${inspect(answer.gap.nearest)}`],
    ['paths.ts', inspect(names)],
    ['back.ts', inspect(back)],
    ['retrace.ts', lines[0]],
  ];
  for (const [file, text] of printed) {
    const source = readFileSync(new URL(`../src/snippets/${file}`, import.meta.url), 'utf8');
    assert.ok(source.split('\n').some((line) => tight(line) === tight(`// ${text}`)), `${file} does not print: ${text}`);
  }
});

test('a step keeps who asked, why and who said yes; the saved record opens again', async () => {
  const { step, later, store } = await snippet('account.ts');
  assert.deepEqual([step.value, step.cause.requestedBy, step.cause.intent, step.approval.by], ['Phoenix', 'agent', 'where America West flies most', 'user']);
  assert.deepEqual(later.commits('path').map(({ id, value, approval }) => [id, value, approval]), [[step.id, 'Phoenix', { by: 'user' }]]);
  // what the page says the record does not hold: a clock time and a person's name
  assert.equal(step.ts, 0);
  assert.ok(!store.get('case-42').log.includes(store.get('case-42').who));
});

test('the second look is less than half as long as the first', async () => {
  const size = (answer) => JSON.stringify(answer).length;
  const { session: flights } = await snippet('connect.ts');
  const reader = vizAsTools(flights, { as: 'agent' });
  const first = await reader.call('viz.whats_here', {});
  await reader.call('viz.dispatch', { verb: 'select', viewId: 'flown', field: 'airport', value: 'Seattle', intent: 'a second pick' });
  assert.ok(size(await reader.call('viz.whats_here', { since: first.asOf })) < size(first) / 2);
});

test('a chart of your own tells the agent what it drew', async () => {
  const { turn } = await snippet('screen.ts');
  assert.match(JSON.stringify(turn), /Orders by region/);
});

test('the framework samples run against the real packages', async () => {
  const names = vizAsTools(session, { as: 'agent', names: 'api-safe' }).tools().map(({ name }) => name);
  const [langchain, strands, mistral] = await Promise.all(['langchain.ts', 'strands.ts', 'mistral.ts'].map(snippet));
  assert.deepEqual(langchain.tools.map(({ name }) => name), names);
  assert.deepEqual(strands.tools.map(({ name }) => name), names);
  assert.deepEqual(mistral.tools.map(({ type, function: f }) => [type, f.name]), names.map((name) => ['function', name]));
  const reads = (text) => JSON.parse(text).ok;
  const look = (tools) => tools.find(({ name }) => name === 'whats_here');
  assert.equal(reads(await look(langchain.tools).invoke({})), true);
  assert.equal(reads(await look(strands.tools).invoke({})), true);
  assert.equal(reads(await mistral.run({ name: 'whats_here', arguments: '{}' })), true);
});
