/** `levels` and `boxRows` on a table: what the door takes, what it refuses, and that every way out it names works. */
import { describe, expect, it } from 'vitest';
import { vizAsTools, vizToolDescriptors } from '../agent/index.js';
import { buildDashboard, validateDashboardDef, type DashboardDef, type DataSourceDef } from './index.js';
import { allCalculations } from '../calculations/index.js';

const ROWS = [
  { place: 'oven', area: 'back', dept: 'bakery', size: 3 },
  { place: 'door', area: 'front', dept: null, size: 1 },
];
const COLUMNS: DataSourceDef['columns'] = { place: { role: 'identifier' }, area: { role: 'dimension' }, dept: { role: 'dimension' }, size: { role: 'measure' } };
const shop = (table: object): DashboardDef => ({ data: { places: { rows: ROWS, ...table } as DataSourceDef }, actors: { map: { actor: 'user' } } });
const problems = (table: object): string[] => validateDashboardDef(shop(table));
const LIST = 'data["places"].levels must be a list of at least one column name, outermost first, such as ["area", "dept"]; without levels, leave it out';
const ONLY_KEY = 'data["places"].levels names only the key "place", and a row is not inside itself; name the columns that say what a row is inside of, or leave out both levels and boxRows';

describe('levels at the door', () => {
  it('takes a list of columns beside a key, with and without a row for each box', () => {
    expect(problems({ key: 'place', levels: ['area', 'dept'], columns: COLUMNS })).toEqual([]);
    expect(problems({ key: 'place', levels: ['dept'], boxRows: true, columns: COLUMNS })).toEqual([]);
    expect(problems({ key: 'place', levels: ['area'], boxRows: false })).toEqual([]);
    expect(problems({ boxRows: false })).toEqual([]);
  });

  it.each<[string, object, string]>([
    ['an empty list', { key: 'place', levels: [] }, LIST],
    ['a list that is no list', { key: 'place', levels: 'area' }, LIST],
    ['a name that is no name', { key: 'place', levels: ['area', ''] }, LIST],
    ['a name that is no text', { key: 'place', levels: [1] }, LIST],
    ['no key', { levels: ['area'] }, 'data["places"].levels needs data["places"].key: levels say what each row is inside of, so name the column that identifies a row'],
    ['a column named twice', { key: 'place', levels: ['area', 'dept', 'area'], columns: COLUMNS }, 'data["places"].levels names "area" more than once; name each column once, outermost first'],
    ['a column named three times', { key: 'place', levels: ['area', 'area', 'dept', 'area'], columns: COLUMNS }, 'data["places"].levels names "area" more than once; name each column once, outermost first'],
    ['the key as the only level', { key: 'place', levels: ['place'], boxRows: true, columns: COLUMNS }, ONLY_KEY],
    ['the key as the only level, twice', { key: 'place', levels: ['place', 'place'] }, ONLY_KEY],
    ['the key itself', { key: 'place', levels: ['area', 'place'], columns: COLUMNS }, 'data["places"].levels names the key "place", and a row is not inside itself; take it out of levels, and set boxRows to true if the table has a row for each box'],
    ['a column that is not declared', { key: 'place', levels: ['area', 'toString'], columns: COLUMNS }, 'data["places"].levels "toString" is not a declared column; declare it under columns, or take it out of levels'],
    ['boxRows with no levels', { key: 'place', boxRows: true }, 'data["places"].boxRows needs data["places"].levels: a row can only stand for a box when the columns that make the boxes are named; name them, or leave boxRows out'],
    ['boxRows that is not a switch', { key: 'place', levels: ['area'], boxRows: 'yes' }, 'data["places"].boxRows must be true or false'],
  ])('refuses %s, once, with the way out', (_what, table, sentence) => {
    expect(problems(table)).toEqual([sentence]);
  });

  it('names a way out for the key that is taken at the first try', () => {
    expect(problems({ key: 'place', columns: COLUMNS })).toEqual([]); // both left out
    expect(problems({ key: 'place', levels: ['area'], boxRows: true, columns: COLUMNS })).toEqual([]); // the key taken out, the switch set
  });

  it('judges a table that an act fills by the columns it must declare', () => {
    const def = (levels: string[]) => ({ ...shop({}), data: { places: { rows: ROWS }, made: { filledBy: 'make', key: 'place', levels, columns: { place: {}, area: {} } } } });
    const said = (levels: string[]) => validateDashboardDef(def(levels)).filter((problem) => problem.includes('levels'));
    expect(said(['area'])).toEqual([]);
    expect(said(['dept'])).toEqual(['data["made"].levels "dept" is not a declared column; declare it under columns, or take it out of levels']);
  });

  it('judges a table with no declared columns against its rows, where its key is judged', async () => {
    const dashboard = buildDashboard(shop({ key: 'place', levels: ['area', 'team', 'dept', 'floor'] }), { analyses: allCalculations });
    expect(await dashboard.lintData()).toEqual([
      'data["places"].levels "team" names no column of the table — the columns are place, area, dept, size',
      'data["places"].levels "floor" names no column of the table — the columns are place, area, dept, size',
    ]);
    expect(await buildDashboard(shop({ key: 'place', levels: ['area', 'dept'] }), { analyses: allCalculations }).lintData()).toEqual([]);
  });
});

describe('levels where they are read', () => {
  const session = (table: object) => buildDashboard(shop(table), { analyses: allCalculations }).createSession();
  const placesOf = async (table: object) => (await session(table).overview()).tables[0]!;

  it('are listed beside the key, and only where they are declared', async () => {
    expect(await placesOf({ key: 'place', levels: ['area', 'dept'], boxRows: true })).toMatchObject({ key: 'place', levels: ['area', 'dept'], boxRows: true });
    const values = await placesOf({ key: 'place', levels: ['area'], boxRows: false });
    expect(values.levels).toEqual(['area']);
    expect(values).not.toHaveProperty('boxRows');
    const flat = await placesOf({ key: 'place' });
    expect(Object.keys(flat)).toEqual(['name', 'source', 'engine', 'key', 'declaredColumns']);
  });

  it('put one sentence at the end of what dispatch says, and nothing else in the menu', () => {
    const plain = vizToolDescriptors();
    expect(JSON.stringify(vizAsTools(session({ key: 'place' })).tools())).toBe(JSON.stringify(plain));
    const tools = vizAsTools(session({ key: 'place', levels: ['area'] })).tools();
    expect(JSON.stringify(vizToolDescriptors({ levels: true }))).toBe(JSON.stringify(tools));
    const moved = tools.filter((tool, at) => JSON.stringify(tool) !== JSON.stringify(plain[at]));
    expect(moved.map(({ name }) => name)).toEqual(['viz.dispatch']);
    const before = plain.find(({ name }) => name === 'viz.dispatch')!.description!;
    expect(moved[0]!.description!.startsWith(before)).toBe(true);
    const sentence = moved[0]!.description!.slice(before.length);
    expect(sentence).toContain('to open a box, select its value on its level column');
    expect(sentence).toContain('to go up, select the value of the box around it on the column before, or value: null');
    expect(sentence.match(/\./g)).toHaveLength(2); // the point in `whats_here.tables`, and the end
  });
});
