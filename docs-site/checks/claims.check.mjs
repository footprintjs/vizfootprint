/** What the pages say about the library and the flights is asked of the library and the flights. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ENTRIES } from '../src/docs/entries.ts';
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

const PACKAGES = [json('package.json'), json('ui/package.json'), json('studio/package.json'), json('bridges/vega-lite/package.json')];
const doors = new Set(PACKAGES.flatMap(({ name, exports }) => [name, ...Object.keys(exports).map((at) => name + at.slice(1))]));
/** The packages a page can import by their own name. The studio is opened by its parts only. */
const INSTALLED = PACKAGES.filter(({ exports }) => '.' in exports).map(({ name }) => ({ from: name }));
/** Spelled like a package, and something else: the demos' repository, and where the page keeps your view. */
const NOT_A_PACKAGE = ['vizfootprint-demos', 'vizfootprint-view'];

test('every import a page names is one the packages have', () => {
  const named = new Set();
  for (const path of [...docs, ...files('src/home'), ...files('src/docs'), ...files('src/snippets')]) {
    for (const [, name] of read(path).matchAll(/['"`](vizfootprint(?:-[a-z]+)*(?:\/[a-z0-9./-]+)?)['"`]/g)) named.add(name);
  }
  for (const name of NOT_A_PACKAGE) named.delete(name);
  assert.ok(named.size > 15);
  assert.deepEqual([...named].filter((name) => !doors.has(name)), []);
});

test('every import the packages page lists opens', async () => {
  for (const { from } of [...INSTALLED, ...ENTRIES]) assert.ok(Object.keys(await import(from)).length > 0, from);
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

test('the README still has the list the limits page points to', () => {
  assert.match(read(join(repo, 'README.md')), /^## Not yet$/m);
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

test('the globe knows its daylight: even at the equator, none or all of it near the poles', async () => {
  const { daylight } = await import('../src/gallery/daylight.ts');
  for (let month = 0; month < 12; month++) assert.equal(daylight(0, month), 12);
  assert.deepEqual([daylight(80, 11), daylight(80, 5), daylight(-80, 11)], [0, 24, 24]);
  assert.ok(Math.abs(daylight(51.5, 5) - 16.4) < 0.3, String(daylight(51.5, 5))); // London in June, without the bending of light
  assert.ok(Math.abs(daylight(51.5, 2) - 12) < 0.2);
});

test('the numbers in the film are the orders the components count', async () => {
  const { countBy } = await import('../src/gallery/cafe.ts');
  const film = [...read(join(site, 'src/pages/how-it-works.astro')).matchAll(/drink: '(\w+)'.*?n: (\d+)/g)].map(([, drink, n]) => [drink, Number(n)]);
  assert.equal(film.length, 4);
  assert.deepEqual(film, countBy('drink').map(Object.values).map(([drink, n]) => [drink, n]));
});

test('the road goes past every feature once, and nobody jumps on the way', async () => {
  const { FEATURES } = await import('../src/home/features.ts');
  const { GAP, LAST, MEET, STOPS, cardAt, coming, high, shaking, spotAt } = await import('../src/home/road/script.ts');
  assert.deepEqual(STOPS.map(({ id }) => id).filter((id) => !['start', 'meet', 'end'].includes(id)), FEATURES.map(({ id }) => id));
  assert.equal(STOPS[MEET].id, 'meet');
  assert.equal(STOPS[MEET + 1].id, 'context-binding'); // the agent is there before it is needed
  for (let i = 0; i <= LAST; i++) {
    assert.deepEqual([spotAt(i).x, spotAt(i).going, high(i * GAP), cardAt(i)], [i * GAP, 0, 0, i]);
  }
  for (let p = 0; p < LAST; p += 0.005) {
    const step = spotAt(p + 0.005).x - spotAt(p).x;
    assert.ok(step >= 0 && step < 0.25, `a jump at ${p}`);
    assert.ok(Math.abs(high(spotAt(p + 0.005).x) - high(spotAt(p).x)) < 0.12, `a cliff at ${p}`);
  }
  assert.deepEqual([shaking(MEET), coming(MEET), shaking(MEET + 0.3), shaking(MEET - 0.4)], [1, 0, 0, 0]);
});
