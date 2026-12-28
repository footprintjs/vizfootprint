/** What the pages say about the library and the flights is asked of the library and the flights. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ENTRIES, LAYERS } from '../src/docs/entries.ts';
import { snippet } from './support/page.mjs';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(site, '..');
const files = (folder) =>
  readdirSync(join(site, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
const docs = files('src/content/docs');
const read = (path) => readFileSync(path, 'utf8');
const json = (path) => JSON.parse(read(join(repo, path)));

const library = json('package.json');
const doors = new Set(Object.keys(library.exports).map((at) => library.name + at.slice(1)));
/** Spelled like a package, and something else: the demos' repository, and where the page keeps your view. */
const NOT_A_PACKAGE = ['vizfootprint-demos', 'vizfootprint-view'];

test('every import a page names is exported by the one package', () => {
  const named = new Set();
  for (const path of [...docs, ...files('src/home'), ...files('src/gallery'), ...files('src/pipes'), ...files('src/docs'), ...files('src/snippets')]) {
    for (const [, name] of read(path).matchAll(/['"`](vizfootprint(?:-[a-z]+)*(?:\/[a-z0-9./-]+)?)['"`]/g)) named.add(name);
  }
  for (const name of NOT_A_PACKAGE) named.delete(name);
  assert.ok(named.size > 15);
  assert.deepEqual([...named].filter((name) => !doors.has(name)), []);
});

test('every entry listed on the install page opens', async () => {
  for (const { from } of [...LAYERS, ...ENTRIES]) assert.ok(Object.keys(await import(from)).length > 0, from);
});

test('a name in code on a page is still the library’s name for it', () => {
  const words = new Set(
    ['dist', 'ui/types']
      .flatMap((folder) => readdirSync(join(repo, folder), { recursive: true }).filter((name) => name.endsWith('.d.ts')).map((name) => read(join(repo, folder, name))))
      .flatMap((types) => types.match(/\w+/g) ?? []),
  );
  const named = docs.flatMap((path) => [...read(path).matchAll(/`([^`\n]+)`/g)].flatMap(([, code]) => code.match(/[A-Za-z]+[a-z][A-Z]\w*/g) ?? []));
  assert.ok(named.length >= 10);
  assert.deepEqual([...new Set(named)].filter((name) => !words.has(name)), []);
});

test('every link from a docs page leads somewhere', () => {
  const own = readdirSync(join(site, 'src/pages'), { withFileTypes: true }).map(({ name }) => name.replace(/\.astro$/, ''));
  const pages = new Set([...docs.map((path) => path.replace(/^.*\/(.+)\.mdx?$/, '$1')), ...own]);
  const lost = [];
  for (const path of docs) {
    for (const [, to] of read(path).matchAll(/\]\(([^)\s]+)\)/g)) {
      const here = to.match(/^\.\.\/([a-z-]+)\/(#.*)?$/);
      const source = to.match(/^https:\/\/github\.com\/footprintjs\/vizfootprint\/blob\/main\/([^#]+)/);
      if (here ? !pages.has(here[1]) : source ? !existsSync(join(repo, source[1])) : !to.startsWith('https://')) lost.push(`${path}: ${to}`);
    }
  }
  assert.deepEqual(lost, []);
});

test('the guide still has the list the limits page points to', () => {
  assert.match(read(join(repo, 'docs/guide/limits.md')), /^# Not yet$/m);
});

test('the tools in the docs are the tools the library gives', async () => {
  const { vizAsTools } = await import('vizfootprint');
  const { session } = await snippet('connect.ts');
  const given = vizAsTools(session, { as: 'agent' }).tools().map(({ name }) => name);
  const page = read(join(site, 'src/content/docs/agent.mdx'));
  assert.deepEqual([...page.matchAll(/^\| `(viz\.[a-z_]+)` \|/gm)].map(([, name]) => name), given);
  const { LAYERS } = await import('../src/home/copy.ts');
  assert.match(LAYERS.find(({ name }) => name === 'Agent').does.technical, /^Nine tools/);
  assert.equal(given.length, 9);
});

test('the flights say what the page says they do', async () => {
  const { AIRPORTS, at, count, overall, percent, weight, without } = await import('../src/home/flights.ts');
  const [alaska, west] = [overall('Alaska'), overall('America West')];
  assert.deepEqual([count(alaska.flights), count(alaska.delayed), percent(alaska.rate)], ['3,775', '501', '13.3%']);
  assert.deepEqual([count(west.flights), count(west.delayed), percent(west.rate)], ['7,225', '787', '10.9%']);
  for (const airport of AIRPORTS) assert.ok(at('Alaska', airport).rate < at('America West', airport).rate, airport);
  assert.ok(without('Alaska', 'Phoenix').rate < without('America West', 'Phoenix').rate);
  assert.equal(percent(weight('America West', 'Phoenix'), 0), '73%');
  assert.equal(percent(weight('Alaska', 'Phoenix'), 0), '6%');
});

test('every feature has a page, something to see, and a demo to press', async () => {
  const { FEATURES, TRUST } = await import('../src/home/features.ts');
  const pages = docs.map((path) => path.replace(/^.*\/(.+)\.mdx?$/, '$1'));
  assert.equal(FEATURES.length, 10); // the page says ten
  assert.deepEqual([...FEATURES, ...TRUST].filter(({ page }) => !pages.includes(page)), []);
  const { GROUPS, PIECES } = await import('../src/gallery/list.ts');
  const here = ['#try', ...GROUPS.map(({ id }) => `/components/#${id}`), ...PIECES.map(({ id }) => `/components/${id}/`)];
  for (const { shows } of FEATURES) assert.ok('piece' in shows ? PIECES.some(({ id }) => id === shows.piece) : existsSync(new URL(`../public/demos/${shows.picture}.webp`, import.meta.url)));
  for (const { demo } of FEATURES) assert.ok(here.includes(demo.at) || demo.at.startsWith('https://footprintjs.github.io/vizfootprint-demos/'), demo.at);
});

test('every demo is named once, says what to press, and has its picture', async () => {
  const { ABILITIES, ALSO, SUBJECTS } = await import('../src/home/demos.ts');
  const shown = [...SUBJECTS, ...ABILITIES.flatMap(({ items }) => items)];
  assert.equal(new Set(shown.map(({ id }) => id)).size, shown.length);
  for (const { id, press, at, sample, picture } of shown) {
    assert.ok(existsSync(join(site, `public/demos/${picture.file}.webp`)), id);
    assert.ok(press.endsWith('.') && picture.alt.length > 20, id);
    assert.equal(sample === true, at.startsWith('recipes/'), `${id}: the recipes run on made-up data, the rest on published data`);
  }
  const everywhere = [...shown.map(({ at }) => at), ...ALSO.map(([, at]) => at)];
  assert.ok(everywhere.every((at) => !at.startsWith('http') && !at.startsWith('/')));
});

test('every component on the list has its example, and every example is on the list', async () => {
  const { PIECES } = await import('../src/gallery/list.ts');
  const files = readdirSync(join(site, 'src/gallery/examples')).map((name) => name.replace(/\.tsx$/, ''));
  assert.deepEqual(PIECES.map(({ id }) => id).sort(), files.sort());
});

test('what the network examples say of the kitchen is in its rows', async () => {
  const { asksOf } = await import('../src/gallery/asks.ts');
  const { countBy } = await import('../src/gallery/cafe.ts');
  const { careBy, jobs, steps, things } = await import('../src/gallery/kitchen.ts');
  const { follow } = await import('./support/kitchen.mjs');
  const named = (keep) => things.filter(keep).map(({ thing }) => thing).sort();
  const menu = named(({ area }) => area === 'Menu');
  assert.deepEqual(menu, countBy('drink').map(({ category }) => category).sort(), 'it makes the drinks the café sells');
  for (const name of [...steps.flatMap(({ from, to }) => [from, to]), ...jobs.map(({ thing }) => thing)]) assert.ok(named(() => true).includes(name), name);

  // a state has one sign, whatever thing it is said of
  const signs = Object.fromEntries(things.map(({ state, health }) => [state, health]));
  assert.deepEqual(signs, { running: 'good', 'in stock': 'good', works: 'good', 'on sale': 'good', low: 'warning', 'waits for milk': 'warning', 'none left': 'bad', stopped: 'bad' });
  for (const { state, health } of things) assert.equal(signs[state], health);

  // the milk is gone, and exactly what it reaches is at a stand
  const reached = follow('Milk');
  assert.deepEqual(named(({ state }) => state === 'stopped' || state === 'waits for milk'), reached);
  assert.deepEqual(asksOf('reach').map(({ reads }) => reads), [`what Milk reaches: ${reached.length} things`, `what leads to Mocha: ${follow('Mocha', 'back').length} things`]);

  // the reasons the agent gives
  const why = (id) => asksOf(id).map(({ intent }) => intent);
  const row = (name) => things.find(({ thing }) => thing === name);
  assert.deepEqual([why('boxes'), row('Milk').left, row('Syrup').left], [['none is left', 'one kilo is left'], '0 l', '1 kg']);
  assert.equal(why('drawn')[1], 'the one drink still on sale');
  assert.deepEqual(menu.filter((name) => row(name).state === 'on sale'), ['Tea']);
  assert.equal(why('kinds')[1], 'see what comes from the tap and the fridge');
  assert.deepEqual([...new Set(steps.filter(({ how }) => how === 'cold').map(({ from }) => row(from).what))], ['from the tap', 'in the fridge']);
  const minutes = (names) => careBy(({ thing }) => names.includes(thing)).reduce((sum, { count }) => sum + count, 0);
  const [all, bar, machines] = [() => true, ({ area }) => area === 'Bar', ({ corner }) => corner === 'Machines'].map(named);
  assert.deepEqual(why('inside'), ['more than half of the care goes there', 'and nearly all of that to two machines']);
  assert.ok(minutes(bar) > minutes(all) / 2 && minutes(machines) > minutes(bar) * 0.9);
  assert.equal(machines.length, 2);
});

test('the strip says what is picked as the record holds it', async () => {
  const { told } = await import('../src/gallery/reads.ts');
  const strip = (chart, ...selections) => Object.fromEntries(
    told({ read: () => ({ charts: [{ viewId: 'v', kind: 'network', channels: {}, ...chart }] }) }, { selections, commits: [], cursor: null })
      .flatMap(({ lines }) => lines.map(({ key, says }) => [key, says])),
  );
  // not every drawing of a network counts what is picked. Then the names are there
  const outline = { values: ['North'] };
  assert.equal(strip({ details: { nodes: 4, edges: 3 }, outline }).picked, 'North');
  assert.equal(strip({ details: { nodes: 4, edges: 3 }, outline: { ...outline, exclude: true } }).picked, 'all but North');
  assert.equal(strip({ details: { nodes: 4, edges: 3, nodesSelected: 1, edgesSelected: 2 }, outline }).picked, '1 node, 2 edges');
  assert.equal(strip({ details: { nodes: 4, edges: 3, edgesSelected: 1 } }).picked, '1 edge');
  assert.equal(strip({ kind: 'bar', outline }).picked, 'North');
  // a line that was lifted to a box is an edge too, and what stands beside an open box is not in it
  const map = { openMap: 'Bar', boxes: 1, nodes: 1, edges: 2, lines: 3, nodesSelected: 0, edgesSelected: 0 };
  const { open, marks, beside, picked } = strip({ details: { ...map, beside: 3 } });
  assert.deepEqual([open, marks, beside, picked], ['Bar', '1 box, 1 node, 5 edges', '3 from outside', 'none']);
  assert.equal(strip({ details: { ...map, beside: 0 } }).beside, 'none');
  assert.equal(strip({ details: { nodes: 11, edges: 12, edgesPerKind: 'Hot 6, Cold 3' } }).kinds, 'Hot 6, Cold 3');

  const filter = (kind, value) => strip({}, { kind, field: 'step', value }).filters;
  assert.equal(filter('point', 4), 'step = 4');
  assert.equal(filter('interval', [2, 5]), 'step = 2 to 5');
  assert.equal(filter('match', { values: [1, 10] }), 'step = 1 or 10');
  assert.equal(filter('match', { values: [1, 10], exclude: true }), 'step = all but 1 and 10');
  assert.equal(filter('match', { values: [1, 2, 3, 4, 5] }), 'step = 5 values');
  assert.equal(filter('cell', [[7, 9], 'North']), 'step = 7 to 9, North');
  assert.equal(filter('cell', ['Mocha', 'North']), 'step = Mocha, North');
  const walk = (derivation) => filter('neighbourhood', { seed: 'Milk', derivation, ids: ['Milk', 'Steamer', 'Cocoa'] });
  assert.deepEqual(['downstream', 'upstream', 'ego', 'path'].map(walk), ['what Milk reaches: 2 things', 'what leads to Milk: 2 things', 'around Milk: 2 things', 'path from Milk: 2 things']);
});

test('the globe knows its daylight: even at the equator, none or all of it near the poles', async () => {
  const { daylight } = await import('../src/gallery/daylight.ts');
  for (let month = 0; month < 12; month++) assert.equal(daylight(0, month), 12);
  assert.deepEqual([daylight(80, 11), daylight(80, 5), daylight(-80, 11)], [0, 24, 24]);
  assert.ok(Math.abs(daylight(51.5, 5) - 16.4) < 0.3, String(daylight(51.5, 5))); // London in June, without the bending of light
  assert.ok(Math.abs(daylight(51.5, 2) - 12) < 0.2);
});

test('the drinks of How it works are the café’s: its orders, and its average waits', async () => {
  const { orders } = await import('../src/gallery/cafe.ts');
  const { DRINKS, LINES, SHOPS } = await import('../src/home/floor/script.ts');
  const waits = DRINKS.map(([drink]) => orders.filter((order) => order.drink === drink)).map((some) => [some.length, Number((some.reduce((sum, { wait }) => sum + wait, 0) / some.length).toFixed(1))]);
  assert.deepEqual(DRINKS.map(([, count, wait]) => [count, wait]), waits);
  const count = (shop, drink) => orders.filter((order) => order.shop === shop && (!drink || order.drink === drink)).length;
  for (const [shop, all, of] of SHOPS) assert.deepEqual([all, of.Tea, of.Mocha], [count(shop), count(shop, 'Tea'), count(shop, 'Mocha')]);
  assert.equal(LINES.find(({ name }) => name === 'charts').says[0][1], `2, with ${DRINKS.length + SHOPS.length} bars`);
  assert.equal(LINES.find(({ name }) => name === 'wait').says[0][1], `0 to ${Math.max(...waits.map(([, wait]) => wait))} min`);
});

test('on the floor, a pipe is used only once it is plugged in, and its carrier is there to plug it', async () => {
  const { AT, BEATS, LINES, PICKS, PIPES, X, agentAt, personAt } = await import('../src/home/floor/script.ts');
  for (const { by, carried: [taken, plugged], runs, from, to } of PIPES) {
    for (const [a, b] of runs) assert.ok(a < b && a >= plugged);
    if (!by) continue;
    const at = by === 'agent' ? agentAt : personAt;
    assert.ok(Math.abs(at(taken) - from[0]) < 1.6 && Math.abs(at(plugged) - to[0]) < 1.8, `${by} is not at the plug`);
  }
  // the context changes only after something came through its pipe, and is complete when its stop is reached
  for (const { name, pipe, says } of LINES) {
    const { runs } = PIPES.find(({ id }) => id === pipe);
    for (const [when] of says) assert.ok(runs.some(([, b]) => b > when - 0.2 && b < when), `nothing came through ${pipe} for “${name}” before ${when}`);
  }
  assert.equal(new Set(Object.values(AT)).size, BEATS.length - 2);
  // a press and a change of the rows go both ways: to the screen, and straight to the context, which waits for the drawing
  const [data, context, direct] = ['data', 'context', 'direct'].map((id) => PIPES.find((pipe) => pipe.id === id).runs);
  const before = (some, stop) => some.filter(([a, b]) => a > stop - 1 && b < stop);
  for (const stop of [AT.press, AT.data, AT.acts]) {
    const [drawn] = before(data, stop).filter(([, , back]) => !back);
    const [[told]] = [before(direct, stop)];
    const [written] = before(context, stop);
    assert.equal(told[0], drawn[0], 'both ways start together');
    assert.ok(written[0] >= drawn[1] && told[1] >= written[1], 'the context is complete once the screen has drawn');
  }
  // the context is joined to the data first, and then to the screen
  assert.ok(direct[0][1] < PIPES.find(({ id }) => id === 'context').carried[0]);
  // the straight pipe comes from the data, over the screen, to the context
  const straight = PIPES.find(({ id }) => id === 'direct');
  assert.ok(Math.abs(straight.from[0] - X.data) < 2.5 && Math.abs(straight.to[0] - X.context) < 2.75 && straight.over > 5.65);
  // what the picks say of a step, the context says too
  // the context holds the version, the step and what the charts drew; who took a step and why stay on the picks, for a tool
  assert.deepEqual(LINES.map(({ name }) => name).sort(), ['charts', 'data', 'picked', 'step', 'wait']);
  for (const [name, same] of [['picked', 'picked']]) assert.deepEqual(PICKS.find((line) => line.name === name).says.map(([, text]) => text), LINES.find((line) => line.name === same).says.map(([, text]) => text));
});

test('How it works names four layers, bottom to top, each a picture of the floor, by night and by day, at its stated size', async () => {
  const { STILLS } = await import('../src/home/stills.ts');
  assert.deepEqual(STILLS.map(({ id }) => id), ['data', 'visual', 'context', 'tools']);
  const size = (bytes) => {
    const kind = bytes.toString('ascii', 12, 16);
    if (kind === 'VP8 ') return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
    if (kind === 'VP8X') return [1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)];
    if (kind === 'VP8L') { const b = bytes.readUInt32LE(21); return [1 + (b & 0x3fff), 1 + ((b >> 14) & 0x3fff)]; }
    throw new Error(`not a webp: ${kind}`);
  };
  for (const { id, picture: { w, h, alt } } of STILLS) {
    for (const name of [id, `${id}-day`]) {
      const file = join(site, `public/how-it-works/${name}.webp`);
      assert.ok(existsSync(file), name);
      assert.deepEqual(size(readFileSync(file)), [w, h], name);
    }
    assert.ok(alt.length > 40, `${id} has words for a reader who cannot see it`);
  }
});

test('every page outside the docs has a description a search engine shows whole', async () => {
  const pages = join(site, 'src/pages');
  const said = readdirSync(pages, { recursive: true }).filter((name) => String(name).endsWith('.astro')).flatMap((name) => {
    const text = readFileSync(join(pages, String(name)), 'utf8');
    return [...text.matchAll(/description(?:=| = )(?:"([^"{}]+)"|'([^'{}]+)')/g)].map(([, double, single]) => [String(name), double ?? single]);
  });
  assert.ok(said.length >= 5, 'the pages were found');
  const { PIECES, describe } = await import('../src/gallery/list.ts');
  for (const piece of PIECES) said.push([`components/${piece.id}`, describe(piece)]);
  for (const [name, words] of said) assert.ok(words.length <= 160, `${name}: ${words.length} characters`);
});

test('the menu reads from the idea to the reference: how it works, features, components, demos, docs', () => {
  const menu = [...read(join(site, 'src/home/Header.astro')).matchAll(/<a (?:class="wide" )?href=[^>]+>([^<]+)<\/a>/g)].map(([, name]) => name);
  assert.deepEqual(menu, ['Try it', 'How it works', 'Features', 'Components', 'Demos', 'Docs', 'GitHub']);
});

test('every feature has its clay model from the road, as a picture with a clear background, of the size the page says', async () => {
  const { FEATURES } = await import('../src/home/features.ts');
  for (const { id } of FEATURES) {
    const bytes = readFileSync(join(site, `public/features/${id}.webp`));
    assert.equal(bytes.toString('ascii', 12, 16), 'VP8X', `${id} is an extended webp`);
    assert.ok(bytes[20] & 0x10, `${id} says it has an alpha channel`);
    assert.ok(bytes.includes(Buffer.from('ALPH')) || bytes.includes(Buffer.from('VP8L')), `${id} carries it`);
    assert.deepEqual([1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)], [960, 640], id);
  }
});
