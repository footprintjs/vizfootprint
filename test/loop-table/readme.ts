/**
 * THE TABLE, PRINTED FOR PEOPLE. One function turns the table, the homes of the registry members
 * and the registries themselves into the part of `README.md` that sits between two markers.
 * `loopTable.test.tsx` compares that part with what this prints, so the README cannot say
 * anything the test does not run.
 */
import { DOORS, NOT_ACTS, NOT_MEASURED, type Aside } from './doors.js';
import type { Registry } from './registries.js';
import { COLUMNS, QUESTIONS, TABLE, type Cell, type Column, type Gap } from './table.js';

export const START = '<!-- loop-table:start (printed from table.ts by readme.ts: do not edit by hand) -->';
export const END = '<!-- loop-table:end -->';

const short = (cell: Cell): string => (cell.is === 'yes' ? 'yes' : cell.is === 'no' ? `**no** (${cell.gap})` : 'not applicable');
const long = (cell: Cell): string =>
  cell.is === 'yes' ? `yes. ${cell.evidence}` : cell.is === 'no' ? `**no**, gap ${cell.gap}. ${cell.evidence}` : `not applicable: ${cell.because}. Measured: ${cell.evidence}`;

export interface Counts {
  readonly rows: number;
  readonly byColumn: Readonly<Record<Column, Readonly<Record<Cell['is'], number>>>>;
  readonly byGap: Readonly<Record<Gap, number>>;
}

export function counts(): Counts {
  const byColumn = Object.fromEntries(COLUMNS.map((column) => [column, { 'yes': 0, 'no': 0, 'not applicable': 0 }])) as Record<Column, Record<Cell['is'], number>>;
  const byGap: Record<Gap, number> = { L2: 0, L3: 0, L4: 0, new: 0 };
  for (const row of TABLE) {
    for (const column of COLUMNS) {
      const cell = row[column];
      byColumn[column][cell.is] += 1;
      if (cell.is === 'no') byGap[cell.gap] += 1;
    }
  }
  return { rows: TABLE.length, byColumn, byGap };
}

/** Every member an aside covers: a name ending in `*` takes every member that starts with it. */
export function covered(aside: Aside, members: readonly string[]): string[] {
  return members.filter((member) => aside.members.some((name) => (name.endsWith('*') ? member.startsWith(name.slice(0, -1)) : member === name)));
}

function asides(title: string, list: readonly Aside[]): string[] {
  const out = [`### ${title}`, ''];
  for (const aside of list) out.push(`- ${aside.why}: ${aside.members.map((member) => `\`${member}\``).join(', ')}`);
  return [...out, ''];
}

export function renderTable(registries: Readonly<Record<string, Registry>>): string {
  const count = counts();
  const out: string[] = [START, ''];

  out.push(`## The table: ${String(count.rows)} rows`, '');
  out.push('| | yes | no | not applicable |', '|---|---|---|---|');
  for (const column of COLUMNS) out.push(`| ${QUESTIONS[column]} | ${String(count.byColumn[column].yes)} | ${String(count.byColumn[column].no)} | ${String(count.byColumn[column]['not applicable'])} |`);
  out.push('', `Gaps by card: L2 ${String(count.byGap.L2)}, L3 ${String(count.byGap.L3)}, L4 ${String(count.byGap.L4)}, new ${String(count.byGap.new)}.`, '');

  out.push(`| row | what a person does | ${COLUMNS.map((column) => QUESTIONS[column]).join(' | ')} |`, '|---|---|---|---|---|---|');
  for (const row of TABLE) out.push(`| \`${row.id}\` | ${row.gesture} | ${COLUMNS.map((column) => short(row[column])).join(' | ')} |`);
  out.push('');

  out.push('## The evidence, cell by cell', '');
  for (const row of TABLE) {
    out.push(`**\`${row.id}\`** ${row.gesture}`, '');
    for (const column of COLUMNS) out.push(`- ${QUESTIONS[column]}: ${long(row[column])}`);
    out.push('');
  }

  out.push('## Where the rows come from', '');
  out.push('| registry | where it is | members | in a row | not an act | not measured |', '|---|---|---|---|---|---|');
  const inRows = new Set(Object.values(DOORS).flat());
  for (const [name, registry] of Object.entries(registries)) {
    const notActs = new Set(NOT_ACTS.flatMap((aside) => covered(aside, registry.members)));
    const notMeasured = new Set(NOT_MEASURED.flatMap((aside) => covered(aside, registry.members)));
    const landed = registry.members.filter((member) => inRows.has(member)).length;
    out.push(`| ${name}: ${registry.what} | \`${registry.where}\` | ${String(registry.members.length)} | ${String(landed)} | ${String(notActs.size)} | ${String(notMeasured.size)} |`);
  }
  out.push('');
  const found = TABLE.filter((row) => (DOORS[row.id] ?? []).length === 0).map((row) => `\`${row.id}\``);
  out.push(`Rows with no registry member filed under them (see "Parts with no registry"): ${found.join(', ')}.`, '');
  out.push(...asides('Registry members that are not an act', NOT_ACTS));
  out.push(...asides('Registry members that are an act this table does not measure yet', NOT_MEASURED));
  out.push(END);
  return out.join('\n');
}

/** The printed part of a README, markers included, or nothing when the markers are not there. */
export function printedPart(readme: string): string | undefined {
  const from = readme.indexOf(START);
  const to = readme.indexOf(END);
  return from < 0 || to < 0 ? undefined : readme.slice(from, to + END.length);
}
