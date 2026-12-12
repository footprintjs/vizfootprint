import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { institutions } from '../../geo/institutions.mjs';
import { records } from '../../geo/records.mjs';
import { initial } from '../../measurements.mjs';
import { openDirectory } from '../../query/directory.mjs';
import { lookup } from '../directory.mjs';
import { chatHost } from '../host.mjs';

const signal = new AbortController().signal;
const counts = { Dubai: 51, 'Abu Dhabi': 22, Sharjah: 11, RAK: 4, Ajman: 3, UAQ: 1, Fujairah: 1, Unlisted: 3 };
const input = {
  state: { ...initial('map'), selected: 'Not specified' },
  bars: Object.entries(counts).map(([label, measure]) => ({ label, measure, selected: label === 'Unlisted' })),
  question: 'Which listings have no emirate?', previous: null,
};
const listed = Object.entries(institutions).flatMap(([area, names]) => names.map(name => ({ name, area })));
const evidence = {
  engine: 'DuckDB-WASM', source: 'Ministry directory, October 2026',
  withEmirate: 93, withoutEmirate: 3, addressShown: 89, noAddressShown: 7, withBranchNotes: 10,
};
let db;
before(async () => { db = await openDirectory(); });
after(async () => { await db?.close(); });

test('each mapped turn reads all 96 listings before running, without sending the names by default', async () => {
  const events = [];
  const reply = chatHost(null, {
    db: { ...db, async details(...args) {
      const rows = await db.details(...args);
      assert.equal(rows.length, 96);
      assert.deepEqual(rows.map(({ name, area }) => ({ name, area })), listed);
      events.push('read');
      return rows;
    } },
    run({ context }) {
      events.push('run');
      assert.equal(context.selection, 'Unlisted');
      assert.equal(Object.hasOwn(context, 'selectedInstitutions'), false);
      assert.deepEqual(context.directoryEvidence, evidence);
      return { text: 'Three listings.', calls: ['chart_context'], targets: [], count: 0 };
    },
  });
  const [status, first] = await reply(input, signal);
  assert.equal(status, 200);
  assert.deepEqual(first.directoryEvidence, evidence);
  const [again] = await reply({ ...input, previous: first.next }, signal);
  assert.equal(again, 200);
  assert.deepEqual(events, ['read', 'run', 'read', 'run']);
});

test('wrong membership, incomplete rows and a stale bar stop before the runner', async () => {
  let calls = 0;
  const run = () => { calls++; };
  for (const change of [
    rows => { rows.at(-1).name = rows.at(-2).name; },
    rows => { [rows[0].area, rows.at(-1).area] = [rows.at(-1).area, rows[0].area]; },
    rows => { rows.pop(); },
  ]) {
    const altered = { ...db, async details() {
      const rows = await db.details();
      change(rows);
      return rows;
    } };
    await assert.rejects(chatHost(null, { run, db: altered })(input, signal), /disagree/);
  }
  const stale = structuredClone(input);
  stale.bars.at(-1).measure--;
  assert.deepEqual(await chatHost(null, { db, run })(stale, signal), [422]);
  assert.equal(calls, 0);
});

test('a map requires a live DuckDB directory, even when its chart data is otherwise correct', async t => {
  const memory = await openDirectory('memory');
  t.after(() => memory.close());
  let calls = 0;
  const run = () => { calls++; };
  for (const directory of [undefined, memory]) {
    await assert.rejects(chatHost(null, { db: directory, run })(input, signal), /engine unavailable/);
    await assert.rejects(lookup(directory, {}, signal), /engine unavailable/);
  }
  assert.equal(calls, 0);
});

test('a changed detail with all names, locations and counts intact fails both checks', async () => {
  let calls = 0;
  const run = () => { calls++; };
  for (const field of ['address', 'arabic', 'region', 'branches']) {
    const altered = { ...db, async details(area) {
      const rows = await db.details(area);
      const row = rows.find(item => item.area === 'Abu Dhabi' && item[field]);
      row[field] += ' changed';
      return rows;
    } };
    await assert.rejects(chatHost(null, { run, db: altered })(input, signal), /snapshot disagree/);
    await assert.rejects(lookup(altered, { area: 'Abu Dhabi', details: true }, signal), /snapshot disagree/);
  }
  assert.equal(calls, 0);
});

test('name search retains the Arabic spelling, address and branch note on the same listing', async () => {
  const expected = { count: 1, omitted: 0, listings: [{
    name: 'Abu Dhabi Polytechnic', area: 'Abu Dhabi', region: null, arabic: 'بوليتيكنيك أبوظبي',
    address: 'Mohamed Bin Zayed City - Z23 - Abu Dhabi', branches: 'Al Ain',
  }] };
  for (const search of ['وليتيك', '  POLYTECH  ']) {
    assert.deepEqual(await lookup(db, { search, area: 'Abu Dhabi', details: true }, signal), expected);
  }
  assert.deepEqual(await lookup(db, { search: 'وليتيك', area: 'Dubai' }, signal), { count: 0, omitted: 0, listings: [] });
});

test('plain results include all names, while detail pages retain source order and report omissions', async () => {
  assert.deepEqual(await lookup(db, {}, signal), { count: 96, omitted: 0, listings: listed });
  for (const area of [undefined, 'Dubai', 'Abu Dhabi', 'Sharjah']) {
    const rows = listed.filter(item => !area || item.area === area);
    const expected = rows.slice(0, 12).map(item => records.find(row => row.name === item.name));
    assert.deepEqual(await lookup(db, { area, details: true }, signal), {
      count: rows.length, omitted: rows.length - expected.length, listings: expected,
    });
  }
});

test('all three unlocated listings stay unlocated, including the college named for Dubai', async () => {
  const area = 'Not specified';
  const names = ['Batterjee Medical College - Dubai', 'Hamdan Bin Zayed College', 'Russian University'];
  assert.deepEqual(await lookup(db, { area, details: true }, signal), {
    count: 3, omitted: 0, listings: names.map(name => ({ name, area, region: null, arabic: null, address: null, branches: null })),
  });
  assert.deepEqual(await lookup(db, { area: 'Dubai', search: 'Batterjee' }, signal), { count: 0, omitted: 0, listings: [] });
  await assert.rejects(lookup(db, { area: 'Unlisted' }, signal), RangeError);
});
