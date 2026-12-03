// @vitest-environment jsdom
/**
 * THE LOOP TABLE, HELD BY A TEST. The promise: a person's gesture is recorded, an agent can read
 * it, an agent can make the same act through a tool, and the agent's act shows on the screen.
 * `table.ts` says for which gestures each of the four holds today; this file performs every row
 * for real and fails when the table is no longer true. It measures and pins. It fixes nothing.
 *
 * CASE TABLE
 *
 * | # | case                                                        | the test fails when                                              |
 * |---|-------------------------------------------------------------|------------------------------------------------------------------|
 * | 0 | every registry is read whole                                | the prop reader meets a component whose props it cannot read     |
 * |   |                                                             | (named with its file); `registries.test.ts` holds each form it reads |
 * | 1 | every member of every registry has one home                  | the code gains a verb, a door, a tool, an enum value, an act kind |
 * |   |                                                             | or a handler prop that `doors.ts` does not place by its full name |
 * | 2 | no home names a member the code does not have               | the code loses one that `doors.ts` still places, or `doors.ts`   |
 * |   |                                                             | names members with a wildcard                                    |
 * | 3 | no member has two homes                                     | a name is under two rows, or under a row and set aside           |
 * | 4 | the table, the homes and the performances name the same rows | a row has no performance, or a performance or a home has no row  |
 * | 5 | a `yes` cell measures yes, with the evidence written down   | a `yes` breaks                                                   |
 * | 6 | a `no` cell measures no, with the evidence written down     | a gap is closed and the table still calls it a gap               |
 * | 7 | a `not applicable` cell measures no, with its evidence      | the thing it called not applicable starts to happen              |
 * | 8 | a row emits the selection kinds and journals the act kinds   | a row is filed under a kind its gesture does not produce         |
 * |   | its homes file under it                                     |                                                                  |
 * | 9 | `README.md` prints the table                                | the README and `table.ts` differ                                 |
 *
 * Every cell is measured by running the real thing (`measure.ts` states the four rules): a real
 * session, the person's screen store, real components mounted in jsdom, the agent's own port.
 * Rows 5 to 7 are one loop over the table, one test per row.
 *
 * To print the README again after a change to the table: UPDATE_LOOP_TABLE=1 npx vitest run test/loop-table
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { ACTS } from './acts.js';
import { DOORS, NOT_ACTS, NOT_MEASURED } from './doors.js';
import { measure, type MeasuredRow } from './measure.js';
import { END, START, covered, printedPart, renderTable } from './readme.js';
import { readRegistries, type Registry } from './registries.js';
import { COLUMNS, QUESTIONS, TABLE, type Cell } from './table.js';
import { openWorld } from './world.js';

const README = join(dirname(fileURLToPath(import.meta.url)), 'README.md');

let registries: Readonly<Record<string, Registry>>;
let members: readonly string[];
beforeAll(async () => {
  registries = readRegistries((await openWorld()).journal);
  members = Object.values(registries).flatMap((registry) => registry.members);
  // Reading the registries type-checks `ui/src` once (seconds alone, longer inside the whole suite under coverage),
  // so the hook gets two minutes, not the 10 s a hook gets by default (one hosted run timed out there).
}, 120_000);

const underRows = (): string[] => Object.values(DOORS).flat();
const asideNames = (): string[] => [...NOT_ACTS, ...NOT_MEASURED].flatMap((aside) => aside.members);
const underAsides = (): string[] => [...NOT_ACTS, ...NOT_MEASURED].flatMap((aside) => covered(aside, members));

describe('the rows cannot go stale: the registries in the code decide what the table must hold', () => {
  it('0 · reads every registry whole, and none is empty', () => {
    for (const [name, registry] of Object.entries(registries)) expect(registry.members.length, `the registry "${name}" (${registry.where}) reads as empty`).toBeGreaterThan(0);
    const unread = Object.values(registries).flatMap((registry) => registry.unreadable);
    expect(unread, 'the reader met these and cannot read them, so their members would drop out of the table: write each in a form registries.ts reads, or teach registries.ts the form (and add one to fixtures/ with its case in registries.test.ts)').toEqual([]);
    expect(new Set(members).size, 'two registries use one name').toBe(members.length);
  });

  it('1 · every member of every registry has a home: a row, or a stated reason', () => {
    const placed = new Set([...underRows(), ...underAsides()]);
    const homeless = members.filter((member) => !placed.has(member));
    expect(homeless, 'the code has these and doors.ts does not place them: put each under the row of doors.ts that measures it (a new row also goes in table.ts and acts.ts), or state in doors.ts why it has none').toEqual([]);
  });

  it('2 · no home names a member the code does not have', () => {
    const known = new Set(members);
    const wild = [...underRows(), ...asideNames()].filter((name) => name.includes('*'));
    expect(wild, 'doors.ts names these with a wildcard, which would place a member added to the code later without anyone looking at it: name each member in full').toEqual([]);
    const gone = [...underRows(), ...asideNames()].filter((name) => !known.has(name));
    expect(gone, 'doors.ts places these and the code no longer has them: take them out, and the row with them if nothing else is left of it').toEqual([]);
  });

  it('3 · no member is both under a row and set aside, or under two rows', () => {
    const under = underRows();
    expect(under.filter((member, at) => under.indexOf(member) !== at), 'under two rows: a member has one home, the row that measures it').toEqual([]);
    const rows = new Set(under);
    expect(underAsides().filter((member) => rows.has(member))).toEqual([]);
    const asides = underAsides();
    expect(asides.filter((member, at) => asides.indexOf(member) !== at), 'set aside twice').toEqual([]);
  });

  it('4 · the table, the homes and the performances name the same rows, each once', () => {
    const ids = TABLE.map((row) => row.id);
    expect(ids.filter((id, at) => ids.indexOf(id) !== at), 'a row is in the table twice').toEqual([]);
    expect(Object.keys(ACTS).sort(), 'acts.ts and table.ts name different rows').toEqual([...ids].sort());
    expect(Object.keys(DOORS).filter((id) => !ids.includes(id)), 'doors.ts files members under a row the table does not have').toEqual([]);
  });
});

const measured = new Map<string, MeasuredRow>();

/** What one cell has to measure, and the sentence to read when it does not. */
function verdict(rowId: string, question: string, cell: Cell, got: MeasuredRow[keyof Pick<MeasuredRow, 'recorded' | 'reaches' | 'agentCan' | 'onScreen'>]): string | undefined {
  const where = `${rowId} · ${question}`;
  if (cell.is === 'yes' && got.is === 'no') return `${where}: the table says yes and it now measures no (${got.evidence}). Something broke.`;
  if (cell.is === 'no' && got.is === 'yes') return `${where}: the table keeps this as a gap (${cell.gap}) and it now measures yes (${got.evidence}). The gap is closed: make the cell yes(...) and print the README again.`;
  if (cell.is === 'not applicable' && got.is === 'yes') return `${where}: the table says not applicable and it now measures yes (${got.evidence}). Give the cell its real answer.`;
  if (cell.evidence !== got.evidence) return `${where}: the answer stands and the evidence moved.\n   table:    ${cell.evidence}\n   measured: ${got.evidence}\nWrite the measured line into table.ts.`;
  return undefined;
}

describe('5 6 7 · every row, performed for real, measures what the table says', () => {
  for (const row of TABLE) {
    it(`${row.id}: ${row.gesture}`, async () => {
      const how = ACTS[row.id];
      if (how === undefined) throw new Error(`no performance for the row ${row.id}`);
      const got = await measure(how);
      measured.set(row.id, got);
      const wrong = COLUMNS.map((column) => verdict(row.id, QUESTIONS[column], row[column], got[column])).filter((line) => line !== undefined);
      expect(wrong.join('\n'), wrong.join('\n')).toBe('');
    }, 60_000);
  }
});

describe('8 · a row is filed under the kinds its gesture really produces', () => {
  it('every selection kind and every journal kind filed under a row was seen while that row ran', () => {
    const unseen: string[] = [];
    for (const [rowId, names] of Object.entries(DOORS)) {
      const got = measured.get(rowId);
      if (got === undefined) continue;
      for (const name of names) {
        if (name.startsWith('emission.') && !got.emitted.includes(name.slice('emission.'.length))) unseen.push(`${rowId}: ${name} (it emitted ${got.emitted.join(', ') || 'nothing'})`);
        if (name.startsWith('act.') && !got.journalKinds.includes(name.slice('act.'.length))) unseen.push(`${rowId}: ${name} (the journal named ${got.journalKinds.join(', ') || 'nothing'})`);
      }
    }
    expect(unseen).toEqual([]);
    expect(measured.size, 'this case reads what the rows above measured: run the whole file').toBe(TABLE.length);
  });
});

describe('9 · the README beside this file prints the table', () => {
  it('the part between its two markers is what readme.ts prints from table.ts', () => {
    const printed = renderTable(registries);
    const readme = readFileSync(README, 'utf8');
    if (process.env['UPDATE_LOOP_TABLE'] === '1') {
      const from = readme.indexOf(START);
      const to = readme.indexOf(END);
      if (from < 0 || to < 0) throw new Error('README.md has lost its two markers');
      writeFileSync(README, readme.slice(0, from) + printed + readme.slice(to + END.length));
      return;
    }
    expect(printedPart(readme), 'README.md and table.ts differ: run UPDATE_LOOP_TABLE=1 npx vitest run test/loop-table').toBe(printed);
  });
});
