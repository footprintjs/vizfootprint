/** WHAT THE GUIDE SHOWS (`./README.md`), asked of the library: its program runs and prints what stands there, and what it says beside `why` is so. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formatSlice, keysReadFromMap, sliceForKey } from 'foottrace';
import { expect, it, vi } from 'vitest';
import type { Cause } from '../cause/index.js';
import { buildDashboard, type DashboardDef } from '../def/index.js';
import { sessionRecord } from './index.js';
import { allCalculations } from '../calculations/index.js';

const [ofTheProgram, ofRowsHandedIn] = [...readFileSync(new URL('./README.md', import.meta.url), 'utf8').matchAll(/```text\n([\s\S]*?)\n```/g)].map(([, text]) => text);

const ROWS = [12, 15, 21, 27, 30].map((heat, at) => ({ id: `d${at}`, heat, cups: 40 - heat }));
const DEF: DashboardDef = { data: { days: { key: 'id', rows: ROWS } }, defaultTable: 'days', actors: { bars: { actor: 'user', label: 'Bars' }, dots: { actor: 'user', label: 'Dots' } } };
const because = (intent: string): { readonly cause: Cause } => ({ cause: { requestedBy: 'user', computedBy: 'user', intent } });
const narrowed = async () => {
  const session = buildDashboard(DEF, { analyses: allCalculations }).createSession();
  await session.dispatch({ verb: 'filter', viewId: 'dots', field: 'cups', range: [11, 60], ...because('busy days') });
  return session;
};

it('the program checks its own answers, and prints the way back that the guide shows', async () => {
  const printed = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  try {
    await import(/* @vite-ignore */ fileURLToPath(new URL('../../examples/session-record.mjs', import.meta.url)));
    expect(printed.mock.calls).toEqual([[ofTheProgram]]);
  } finally {
    printed.mockRestore();
  }
});

it('a step over rows that the page handed in is marked on the way back, as the guide shows', async () => {
  const session = await narrowed();
  await session.declareAnalysis('twice', { def: { builtin: 'formula', table: 'days', name: 'twice', expression: 'heat * 2' }, ...because('double it') });
  await session.declareAnalysis('link', { def: { builtin: 'correlation', x: 'heat', y: 'cups' }, input: ROWS.map((row) => ({ ...row, heat: (row.heat * 7) % 10 })), ...because('do warm days earn less?') });
  const { record, reads } = sessionRecord({ def: DEF, log: session.log.records });
  expect(formatSlice(sliceForKey(record.commitLog, 'analysis:link', keysReadFromMap(reads)))).toBe(ofRowsHandedIn);
});

it('for words, `why` names every pick that was in force, and the record those that the words say they were written against', async () => {
  const session = await narrowed();
  const slotOf = (slot: 'title' | 'caption', basis?: object) => session.dispatch({ verb: 'describe', viewId: 'bars', slot, record: { text: 'Busy days', author: { kind: 'human', by: 'Kim' }, ...(basis === undefined ? {} : { basis }) } as never, ...because('say it') });
  await slotOf('title');
  await slotOf('caption', { filters: { dots: { kind: 'interval', field: 'cups', value: [11, 60] } } });
  const picks = (['title', 'caption'] as const).map((slot) => {
    const why = session.why({ kind: 'prose', viewId: 'bars', slot });
    return why.ok && why.commits.some(({ id }) => id === session.log.records[0]!.id);
  });
  expect(picks).toEqual([true, true]);
  const { reads } = sessionRecord({ def: DEF, log: session.log.records });
  expect([reads.get('describe#2'), reads.get('describe#3')]).toEqual([[], ['selection:dots']]);
});
