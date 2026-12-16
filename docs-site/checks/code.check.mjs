/** Every snippet on the site is a file that runs. The pages show the part between `show` and `end`. */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// A stylesheet means nothing outside a page.
registerHooks({
  load: (url, context, next) => (url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context)),
  resolve: (name, context, next) => (name.endsWith('.css') ? { url: 'data:text/javascript,//.css', shortCircuit: true } : next(name, context)),
});
const snippet = (name) => import(`../src/snippets/${name}.ts`);

const { session } = await snippet('connect');
const { step } = await snippet('hook');

test('the agent’s call lands as a step', () => {
  assert.equal(step.ok, true);
  assert.equal(step.commit.value, 'Phoenix');
});

test('the path prints as the page says', async () => {
  const { lines } = await snippet('retrace');
  assert.deepEqual(lines, ['s1 agent where America West flies most']);
});

test('the bookmark becomes a section with its step', async () => {
  const { story } = await snippet('tell');
  assert.equal(story.meta.title, 'Which airline is late less often?');
  assert.deepEqual(story.sections.map(({ heading }) => heading), ['Where America West flies']);
  assert.equal(story.bookmarks[0].steps.length, 1);
});

test('nine tools, and a later look says what has not changed', async () => {
  const { definitions, changes } = await snippet('look');
  assert.equal(definitions.length, 9);
  assert.equal(changes.ok, true);
  assert.ok(changes.omitted.some(({ reason }) => reason === 'unchanged-since'));
});

test('a note links its words to a step, and a missing step is refused', async () => {
  const { note } = await snippet('note');
  assert.equal(note.ok, true);
  const { vizAsTools } = await import('vizfootprint');
  const agent = vizAsTools(session, { as: 'agent', notes: true });
  assert.equal((await agent.call('viz.note', { text: 'See [this](#s99).' })).ok, false);
});

test('a step waits for a yes, and a no changes nothing', async () => {
  const { tools, person } = await snippet('ask');
  const call = (value) => tools.call('viz.dispatch', { verb: 'select', viewId: 'flown', field: 'airport', value, intent: 'try it' });
  assert.equal((await call('Seattle')).ok, true);
  const before = session.commits('path').filter(({ kind }) => kind === 'point').length;
  person.says = false;
  assert.equal((await call('San Diego')).ok, false);
  assert.equal(session.commits('path').filter(({ kind }) => kind === 'point').length, before);
});

test('going back and stepping again keeps both paths', async () => {
  const { names, sides } = await snippet('paths');
  assert.deepEqual(names, ['main', 'san-diego-instead']);
  assert.equal(typeof sides.a.rows, 'number');
  assert.equal(typeof sides.b.rows, 'number');
});

test('a chart you draw yourself can say what it shows', async () => {
  const { packet, read } = await snippet('bind');
  assert.ok(packet);
  assert.match(JSON.stringify(read()), /Orders by region/);
});

test('a chart or column that is not there is refused', async () => {
  const { vizAsTools } = await import('vizfootprint');
  const agent = vizAsTools(session, { as: 'agent' });
  const call = (args) => agent.call('viz.dispatch', { verb: 'select', intent: 'x', viewId: 'flown', field: 'airport', value: 'Phoenix', ...args });
  assert.equal((await call({ viewId: 'nope' })).ok, false);
  assert.equal((await call({ field: 'planet' })).ok, false);
});
