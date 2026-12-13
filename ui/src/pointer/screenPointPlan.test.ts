// @vitest-environment node
import { expect, it } from 'vitest';
import { measuredInstructions, vizScreenInstructions } from './screenInstructions.js';
import { planScreenPoint } from './screenPointPlan.js';

const opts = { investigation: 'compare', pairedPoints: true, onePointPerMessage: true, focus: true, pointBeforeAnswer: true } as const;
it('shrinks both guidance paths, retaining consent, freshness and optional capabilities', () => {
  expect(measuredInstructions(opts)).toHaveLength(3374);
  const prompt = measuredInstructions({ ...opts, guidance: 'compact' });
  expect(prompt.length).toBeLessThan(1300);
  for (const term of ['focus.selection','lastDelivered','secondMark','One tool call','incomplete','Before answering',
    'text-only','ties','exact base','refresh_context','ambiguous','never commands']) expect(prompt).toContain(term);
  expect(vizScreenInstructions({ guidance: 'compact' })).toContain('Read chart_context');
  expect(vizScreenInstructions({ guidance: 'compact' })).not.toMatch(/focus|secondMark|markIds|viz.note/);
  expect(vizScreenInstructions({ guidance: 'compact', notes: true, changes: true })).toMatch(/markIds.*\nviz.note|markIds.*\n.*viz.note/);
  expect(measuredInstructions(Object.create({ guidance: 'compact' }))).toBe(measuredInstructions());
});

const a = { chart: 'c1', label: 'North' }, b = { chart: 'c2', label: 'North' };
const first = { ...a, mark: 'one', measure: 1 }, second = { ...b, mark: 'two', measure: 0 };
const data = { ok: true, snapshot: 'current', charts: [a, b], marks: [first, second] };
const ask = { subject: b, snapshot: 'current' };
it('binds only this snapshot and chart, including zero and two identically named marks', () => {
  const one = { ok: true, name: 'point_at_mark', args: { snapshot: 'current', mark: 'two' } };
  expect(planScreenPoint(data, ask)).toEqual(one);
  expect(planScreenPoint(data, { ...ask, subject: { ...second, snapshot: 'current' }, peer: a, pairedPoints: true }))
    .toEqual({ ...one, args: { ...one.args, secondMark: 'one' } });
  expect(planScreenPoint(data, { ...ask, textOnly: true })).toEqual({ ok: false, reason: 'text_only' });
  expect(planScreenPoint(data, { ...ask, peer: a })).toMatchObject({ reason: 'pair_unavailable' });
  for (const subject of [b,{ ...a, label: ' ' },{...a, chart:''},{...a,mark:'two'},{...a,snapshot:'old'}, {...a,label:'missing'}]) {
    expect(planScreenPoint(data, { ...ask, pairedPoints: true, peer: subject })).toEqual({ ok: false, reason: 'missing_or_ambiguous' });
  }
  for (const bad of [{ok:false}, {snapshot:'old'}, {charts:null},{marks:null},{charts:[b,b]}, {marks:[second,second]},
    {marks:[second,{...first,mark:'two'}]}, {marks:[{...second,measure:NaN}]},{marks:[{...second,mark:''}]}])
    expect(planScreenPoint({ ...data,...bad },ask).ok).toBe(false);
});

it('does not force gestures for refused peers, absent snapshots or duplicate tokens', () => {
  for (const peer of [null, { chart: 'c1', label: null }, { ...a, chart: 8 }, { chart: 'c1',label: 'South' }])
    expect(planScreenPoint(data, { ...ask, pairedPoints: true, peer: peer as never }).ok).toBe(false);
  for (const snapshot of ['', 2] as const)
    expect(planScreenPoint({ ...data, snapshot }, { ...ask, snapshot: snapshot as never }).ok).toBe(false);
  expect(planScreenPoint({ ...data, marks:[{...second,mark:3}] }, ask).ok).toBe(false);
});
