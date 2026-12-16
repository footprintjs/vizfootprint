/**
 * The guide is a script, not a model. It makes the tool calls a model would make and writes
 * each sentence from the numbers it has just read on the screen, never from the data file.
 */
import type { SplitBy } from './bars.ts';
import type { Desk, Mark } from './desk.ts';
import { FLOWN, SHARE, type ChartId } from './names.ts';

export type QuestionId = 'total' | 'each' | 'why' | 'without';

export interface Question {
  readonly id: QuestionId;
  readonly ask: string;
  /** What a person can press to get the same step without asking. */
  readonly or?: string;
}

export const QUESTIONS: readonly Question[] = [
  { id: 'total', ask: 'Which airline is late less often?' },
  { id: 'each', ask: 'Is that true at every airport?', or: 'or press “By airport” yourself' },
  { id: 'why', ask: 'Then why does the total say the opposite?' },
  { id: 'without', ask: 'What if we leave Phoenix out?' },
];

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five'];
const pct = (n: number) => `${n}%`;
/** "Phoenix · Alaska" is how the library names one bar of a group. */
const parts = ({ label }: Mark) => label.split(' · ') as [airport: string, airline: string];
const lowest = (marks: readonly Mark[]) => marks.reduce((a, b) => (b.measure < a.measure ? b : a));
const highest = (marks: readonly Mark[]) => marks.reduce((a, b) => (b.measure > a.measure ? b : a));
const byName = (marks: readonly Mark[], at: 0 | 1) => {
  const groups = new Map<string, Mark[]>();
  for (const mark of marks) {
    const name = parts(mark)[at];
    groups.set(name, [...(groups.get(name) ?? []), mark]);
  }
  return groups;
};

/** A step that did not land, or a chart that could not be read: the answer stops there and says so. */
class Stopped extends Error {}
const need = <T>(value: T | undefined): T => {
  if (value === undefined) throw new Stopped();
  return value;
};

const pick = async (desk: Desk, viewId: ChartId, what: Record<string, unknown>, intent: string) => need(await desk.act({ verb: 'select', viewId, ...what, intent }));

/** Clears what is picked, so an answer about the total is about all of it. */
async function letGo(desk: Desk, ...charts: readonly ChartId[]) {
  for (const chart of charts) {
    const own = desk.view.getState().selections.find(({ viewId }) => viewId === chart);
    if (own) await pick(desk, chart, { field: own.field, value: null }, 'look at all of them');
  }
}

/** The step that split the chart this way: a new one, or the one already in view. */
async function splitBy(desk: Desk, field: SplitBy, intent: string): Promise<string> {
  if (desk.splitBy() !== field) return need(await desk.act({ verb: 'reencode', viewId: SHARE, channel: 'x', field, intent }));
  return need(desk.lastSplit());
}

/** Which airline is ahead in the total now on screen. */
async function total(desk: Desk) {
  await letGo(desk, SHARE, FLOWN);
  if (desk.splitBy() !== 'airline') await splitBy(desk, 'airline', 'look at the total');
  const { marks } = need(await desk.read(SHARE));
  const low = lowest(marks);
  const high = highest(marks);
  const step = await pick(desk, SHARE, { field: 'airline', value: low.label }, 'late less often in total');
  await desk.keep('In total', `In total, [${low.label}](#${step}) is late less often: ${pct(low.measure)} of its flights, against ${pct(high.measure)} for ${high.label}.`);
}

/** The same question asked of each airport on screen. */
async function each(desk: Desk) {
  const before = desk.splitBy() === 'airline' ? need(await desk.read(SHARE)).marks : [];
  await letGo(desk, SHARE, FLOWN);
  const step = await splitBy(desk, 'airport', 'ask each airport');
  const seen = need(await desk.read(SHARE));
  const winners = [...byName(seen.marks, 0).values()].map(lowest);
  const names = new Set(winners.map((mark) => parts(mark)[1]));
  await desk.pointAt(seen.snapshot, winners);
  const [name] = names;
  const n = NUMBERS[winners.length] ?? String(winners.length);
  const opposite = before.length === 2 && lowest(before).label !== name;
  await desk.keep(
    'At each airport',
    names.size === 1
      ? `${opposite ? 'No. ' : ''}${name} is late less often [at all ${n} airports](#${step}).${opposite ? ' The total said the opposite.' : ''}`
      : `It depends on [the airport](#${step}).`,
  );
}

/** Where each airline flies, and why that bends the total. */
async function why(desk: Desk) {
  await letGo(desk, SHARE, FLOWN);
  await splitBy(desk, 'airport', 'ask each airport');
  const rates = need(await desk.read(SHARE)).marks;
  const flown = need(await desk.read(FLOWN)).marks;
  // The airport where each airline is late least often: the same one, or there is nothing to explain.
  const calm = new Set([...byName(rates, 1).values()].map((marks) => parts(lowest(marks))[0]));
  const [airport] = calm;
  if (calm.size !== 1 || !airport) throw new Stopped();
  const share = (marks: readonly Mark[]) => {
    const all = marks.reduce((sum, { measure }) => sum + measure, 0);
    return Math.round((100 * (marks.find((mark) => parts(mark)[0] === airport)?.measure ?? 0)) / all);
  };
  const [most, least] = [...byName(flown, 1)].map(([name, marks]) => ({ name, part: share(marks) })).sort((a, b) => b.part - a.part);
  const step = await pick(desk, FLOWN, { field: 'airport', value: airport }, `where ${need(most).name} flies most`);
  await desk.keep(
    'Why they differ',
    `[${need(most).part}% of ${need(most).name}’s flights](#${step}) used ${airport}, where both airlines are late least often. Only ${need(least).part}% of ${need(least).name}’s did.`,
  );
}

/** The total again, with the airport that bent it left out. */
async function without(desk: Desk) {
  await letGo(desk, SHARE);
  const flown = need(await desk.read(FLOWN));
  await desk.pointAt(flown.snapshot, flown.marks.filter((mark) => parts(mark)[0] === 'Phoenix').slice(-1));
  const out = await pick(desk, FLOWN, { field: 'airport', values: ['Phoenix'], exclude: true }, 'leave Phoenix out');
  const step = desk.splitBy() === 'airline' ? out : await splitBy(desk, 'airline', 'look at the total again');
  const seen = need(await desk.read(SHARE));
  const low = lowest(seen.marks);
  const high = highest(seen.marks);
  await desk.pointAt(seen.snapshot, [low]);
  await desk.keep('Without Phoenix', `Leave Phoenix out and [${low.label}](#${step}) is ahead in the total too: ${pct(low.measure)}, against ${pct(high.measure)} for ${high.label}.`);
}

const ANSWERS: Readonly<Record<QuestionId, (desk: Desk) => Promise<void>>> = { total, each, why, without };

/** Answers one question on the charts. False when a step was refused or a chart could not be read. */
export async function ask(desk: Desk, id: QuestionId): Promise<boolean> {
  try {
    await ANSWERS[id](desk);
    return true;
  } catch (error) {
    if (error instanceof Stopped) return false;
    throw error;
  }
}
