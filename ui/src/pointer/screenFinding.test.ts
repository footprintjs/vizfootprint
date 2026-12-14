// @vitest-environment node
import { expect, it } from 'vitest';
import { checkFindingArgs } from '../screen/index.js';
import { resolveFinding } from './screenFinding.js';
import { screenFindingInstructions, screenFindingTool } from './screenMenu.js';

function picture(...values: number[]) {
  return {
    ok: true as const, snapshot: 'now', charts: [{ chart: 'c1', title: 'Groups', unit: 'rows', omitted: 0 }],
    marks: values.map((measure,i) => ({
      chart: 'c1', label: 'ABC'[i]!, mark: 'm'+i, measure, outline: 'none' as const,
    })),
  };
}
const p = picture(53,261,1);
const focus = {
  selection: {viewId:'view',chart:'c1',label:'A',rowCount:53,mark:'m0'},
  lastDelivered: {viewId:'view',chart:'c1',label:'B',mark:'m1'},
};
const leaders = {subject:'leaders',chart:'c1'};
it('rejects the same conflicting fields in server preflight and on a page with focus', () => {
  for (const [key, input] of [
    ['subject', {}], ['subject', Object.create({ subject: 'selection' })], ['subject', { subject: 'other' }],
    ['unknown', { subject: 'selection', secret: 'private' }],
    ['chart', { subject: 'selection', chart: 'c1' }], ['chart', { subject: 'leaders' }],
    ['chart', { subject: 'mark', chart: 'c2', mark: 'm1' }],
    ['mark', { subject: 'mark' }], ['mark', { ...leaders, mark: 'm1' }],
    ['against', { ...leaders, against: 'leader' }], ['against', { subject: 'previous', against: 'other' }],
    ['peerLabel', { ...leaders, peerLabel: 'A' }],
    ['peerLabel', { subject: 'selection', against: 'leader', peerLabel: 'B' }],
  ] as const) {
    const refusal = { ok: false, reason: 'bad_arguments', key };
    expect(checkFindingArgs(input)).toEqual(refusal);
    expect(resolveFinding(p, focus, input)).toEqual(refusal);
  }
});
it('reserves live missing, ambiguous and unclear focus decisions for the page', () => {
  for (const input of [{ subject: 'mark', mark: 'expired' }, { subject: 'selection', peerLabel: 'unknown' }]) {
    expect(checkFindingArgs(input)).toEqual({ ok: true });
    expect(resolveFinding(p, focus, input)).toEqual({ ok: false, reason: 'missing_or_ambiguous' });
  }
  const choice = { subject: 'selection', against: 'invalid' };
  expect(resolveFinding(p, undefined, choice)).toEqual({ ok: false, reason: 'missing_or_ambiguous' });
  expect(resolveFinding(p, { ...focus, selection: null }, choice)).toEqual({ ok: false, reason: 'clarify' });
  for (const subject of ['text_only', 'clarify']) {
    expect(resolveFinding(p, focus, { subject, chart: 'c1' })).toEqual({ ok: false, reason: subject });
  }
});
it('keeps the choice menu opt-in, with explicit ways to decline', () => {
  const tool = screenFindingTool();
  expect(tool.name).toBe('screen_finding');
  expect(tool.inputSchema.properties.subject.enum).toEqual(['selection','previous','leaders','mark','text_only','clarify']);
  expect(screenFindingInstructions).toContain('peerLabel');
});
it('derives differences from measurements in question order, including reverse display order', () => {
  expect(resolveFinding(p,focus,{subject:'selection',against:'leader'})).toMatchObject({
    ok:true,request:{subject:{mark:'m0'},peer:{mark:'m1'}},facts:{unit:'rows',firstMinusSecond:-208},
  });
  expect(resolveFinding(p,focus,{subject:'previous',peerLabel:'A'})).toMatchObject({
    ok:true,request:{subject:{mark:'m1'},peer:{mark:'m0'}},facts:{firstMinusSecond:208},
  });
  expect(resolveFinding(p,focus,{subject:'mark',mark:'m1'})).toMatchObject({
    ok:true,facts:{values:[{label:'B',measure:261}]},
  });
  expect(resolveFinding(p,focus,{subject:'previous',against:'leader'})).toMatchObject({
    ok:true,facts:{values:[{label:'B',measure:261}]},
  });
});
it('does not invent an exact integer difference when either value or the result is unsafe', () => {
  for (const data of [picture(0.2,1),picture(1,1.5),picture(-Number.MAX_SAFE_INTEGER,1)]) {
    const answer=resolveFinding(data,focus,{subject:'selection',peerLabel:'B'});
    expect(answer.ok).toBe(true);
    if(answer.ok) expect(answer.facts).not.toHaveProperty('firstMinusSecond');
  }
});
it('retains all equal highest values or abstains when two targets cannot cover them', () => {
  expect(resolveFinding(picture(3,3,0),undefined,leaders)).toMatchObject({ok:true,facts:{firstMinusSecond:0}});
  expect(resolveFinding(picture(3,3,3),undefined,leaders)).toEqual({ok:false,reason:'too_many_targets'});
  expect(resolveFinding({...p,charts:[{...p.charts[0]!,omitted:2}]},undefined,leaders)).toEqual({ok:false,reason:'incomplete'});
});
it('never reads accessors or guesses a substitute for a missing mark, focus or comparison', () => {
  for (const args of [[],null,0,'mark',{}, { extra: 'x' },{ subject: 1 },{ subject:'' },
      {get subject(){throw Error('not data');}},{subject:'selection',mark:'m1'}, {subject:'mark'}, {subject:'wut'},
      {subject:'leaders'}, {subject:'selection',chart:'c1'}, {...leaders,against:'leader'}, {...leaders,peerLabel:'B'},
      {subject:'selection',against:'other'}, {subject:'selection',against:'leader',peerLabel:'B'},
      {subject:'selection',peerLabel:'A'}, {subject:'selection',peerLabel:'unknown'}, {subject:'mark',mark:'old'}])
    expect(resolveFinding(p,focus,args).ok).toBe(false);
  for (const subject of ['selection','previous']) {
    for(const f of [undefined,{selection:null,lastDelivered:null}])
      expect(resolveFinding(p,f,{subject})).toEqual({ok:false,reason:f?'clarify':'missing_or_ambiguous'});
  }
});
