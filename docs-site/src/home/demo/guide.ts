/**
 * The guide is a script, not a model. It makes the tool calls a model would make and writes
 * each sentence from the numbers it has just read on the screen, never from the data file.
 * Every call it makes ends the answer when the person has taken over (`desk.ts`).
 */
import type { SplitBy } from './bars.ts';
import { Stopped, type Desk, type Mark } from './desk.ts';
import { FLOWN, SHARE, type ChartId } from './names.ts';

export type QuestionId = 'total' | 'each' | 'why' | 'without';

export interface Question {
  readonly id: QuestionId;
  readonly ask: string;
  /** The bookmark its answer keeps. A path that holds it has had this question answered. */
  readonly keeps: string;
  /** What a person can press to get the same step without asking. */
  readonly or?: string;
}

export const QUESTIONS: readonly Question[] = [
  { id: 'total', ask: 'Which airline is late less often?', keeps: 'In total' },
  { id: 'each', ask: 'Is that true at every airport?', keeps: 'At each airport', or: 'or press “By airport” yourself' },
  { id: 'why', ask: 'Then why does the total say the opposite?', keeps: 'Why they differ' },
  { id: 'without', ask: 'What if we leave Phoenix out?', keeps: 'Without Phoenix' },
];
const keeps = (id: QuestionId) => QUESTIONS.find((question) => question.id === id)!.keeps;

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

/** Something the answer rests on is not there: it stops, and says no sentence it cannot back. */
const need = <T>(value: T | undefined): T => {
  if (value === undefined) throw new Stopped();
  return value;
};

const pick = (desk: Desk, viewId: ChartId, what: Record<string, unknown>, intent: string) => desk.act({ verb: 'select', viewId, ...what, intent });

/** Clears what is picked, so an answer about the total is about all of it. */
async function letGo(desk: Desk, ...charts: readonly ChartId[]) {
  for (const chart of charts) {
    const own = desk.view.getState().selections.find(({ viewId }) => viewId === chart);
    if (own) await pick(desk, chart, { field: own.field, value: null }, 'look at all of them');
  }
}

/** The step that split the chart this way: a new one, or the one already in view. */
async function splitBy(desk: Desk, field: SplitBy, intent: string): Promise<string> {
  if (desk.splitBy() !== field) return desk.act({ verb: 'reencode', viewId: SHARE, channel: 'x', field, intent });
  return need(desk.lastSplit());
}

/** Which airline is ahead in the total now on screen. */
async function total(desk: Desk) {
  await letGo(desk, SHARE, FLOWN);
  if (desk.splitBy() !== 'airline') await splitBy(desk, 'airline', 'look at the total');
  const { marks } = await desk.read(SHARE);
  const low = lowest(marks);
  const high = highest(marks);
  const step = await pick(desk, SHARE, { field: 'airline', value: low.label }, 'late less often in total');
  await desk.keep(keeps('total'), `In total, [${low.label}](#${step}) is late less often: ${pct(low.measure)} of its flights, against ${pct(high.measure)} for ${high.label}.`);
}

/** The same question asked of each airport on screen. */
async function each(desk: Desk) {
  await letGo(desk, SHARE, FLOWN);
  const before = desk.splitBy() === 'airline' ? (await desk.read(SHARE)).marks : [];
  const step = await splitBy(desk, 'airport', 'ask each airport');
  const seen = await desk.read(SHARE);
  const winners = [...byName(seen.marks, 0).values()].map(lowest);
  const names = new Set(winners.map((mark) => parts(mark)[1]));
  await desk.pointAt(seen.snapshot, winners);
  const [name] = names;
  const n = NUMBERS[winners.length] ?? String(winners.length);
  const opposite = before.length === 2 && lowest(before).label !== name;
  await desk.keep(
    keeps('each'),
    names.size === 1
      ? `${opposite ? 'No. ' : ''}${name} is late less often [at all ${n} airports](#${step}).${opposite ? ' The total said the opposite.' : ''}`
      : `It depends on [the airport](#${step}).`,
  );
}

/** Where each airline flies, and why that bends the total. */
async function why(desk: Desk) {
  await letGo(desk, SHARE, FLOWN);
  await splitBy(desk, 'airport', 'ask each airport');
  const rates = (await desk.read(SHARE)).marks;
  const flown = (await desk.read(FLOWN)).marks;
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
    keeps('why'),
    `[${need(most).part}% of ${need(most).name}’s flights](#${step}) used ${airport}, where both airlines are late least often. Only ${need(least).part}% of ${need(least).name}’s did.`,
  );
}

/** The total again, with the airport that bent it left out. */
async function without(desk: Desk) {
  await letGo(desk, SHARE);
  const flown = await desk.read(FLOWN);
  await desk.pointAt(flown.snapshot, flown.marks.filter((mark) => parts(mark)[0] === 'Phoenix').slice(-1));
  const out = await pick(desk, FLOWN, { field: 'airport', values: ['Phoenix'], exclude: true }, 'leave Phoenix out');
  const step = desk.splitBy() === 'airline' ? out : await splitBy(desk, 'airline', 'look at the total again');
  const seen = await desk.read(SHARE);
  const low = lowest(seen.marks);
  const high = highest(seen.marks);
  await desk.pointAt(seen.snapshot, [low]);
  await desk.keep(keeps('without'), `Leave Phoenix out and [${low.label}](#${step}) is ahead in the total too: ${pct(low.measure)}, against ${pct(high.measure)} for ${high.label}.`);
}

const ANSWERS: Readonly<Record<QuestionId, (desk: Desk) => Promise<void>>> = { total, each, why, without };

/** Answers one question on the charts. False when it was stopped on the way: by the person, a refused step or an unread chart. */
export const ask = (desk: Desk, id: QuestionId): Promise<boolean> => desk.answer(() => ANSWERS[id](desk));
