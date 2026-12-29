import { describe, expect, it } from 'vitest';
import { asksForHidden } from './asked.js';
import { HiddenNames } from './names.js';

const hidden = new HiddenNames(['pay', 'pay-day', 'Größe', 'a.b']);
const deep = (inside: unknown): unknown => Array.from({ length: 100_000 }).reduce((around: unknown) => ({ part: [around] }), inside);

describe('whether a call names a hidden column', () => {
  it.each([
    ['as a field', { field: 'pay' }],
    ['in other letters', { field: 'GRÖSSE'.replace('SS', 'ß') }],
    ['in a list', { fields: ['cups', 'pay'] }],
    ['as a name of its own', { bindings: { pay: 'x' } }],
    ['in a formula', { def: { expression: '(2*pay)/7' } }],
    ['in a formula, with a dash', { def: { expression: '"pay-day" * 2' } }],
    ['in a formula, with letters of another language', { def: { expression: 'größe+1' } }],
    ['in a formula, with a dot', { def: { expression: '"a.b"' } }],
    ['as the column of a text on a chart', { spec: { encoding: { text: { field: 'pay' } } } }],
    ['on the channel for a text', { bindings: { text: 'pay' } }],
    ['on the channel for a text, in a chart of its own', { spec: { layer: [{ encoding: { text: 'max(pay)', x: { field: 'cups' } } }] } }],
    ['in the settings beside a value', { value: { field: 'pay' } }],
    ['very deep', deep({ field: 'pay' })],
  ])('yes: %s', (_how, call) => {
    expect(asksForHidden(call, hidden)).toBe(true);
  });

  it.each([
    ['another column', { field: 'cups' }],
    ['a longer word', { def: { expression: 'payday + xpay + pay_2 + übergröße + größen + épay + a_b' } }],
    ['a longer name that has it in it', { field: 'pay total', name: 'the pay', bindings: { text: 'pay total' } }],
    ['words for a person', { note: 'pay', label: 'pay', record: { text: 'The best pay.' }, spec: { title: 'pay by day' } }],
    ['a value', { field: 'cups', value: 'pay', values: ['pay', ['pay']] }],
    ['no call at all', undefined],
    ['nothing in it', { value: null, rows: 3 }],
    ['very deep', deep({ field: 'cups' })],
  ])('no: %s', (_how, call) => {
    expect(asksForHidden(call, hidden)).toBe(false);
  });

  it('finds an end in a call that holds itself, and reads a thing in each place where it stands', () => {
    const round: Record<string, unknown> = { field: 'cups' };
    round['again'] = [round];
    expect(asksForHidden(round, hidden)).toBe(false);
    const both = ['2 * pay'];
    expect(asksForHidden({ def: { from: both, text: both } }, hidden)).toBe(true);
    expect(asksForHidden({ def: { text: both, from: both } }, hidden)).toBe(true);
    const channels = { text: ['pay'] };
    for (const call of [{ at: channels, bindings: channels }, { bindings: channels, at: channels }]) expect(asksForHidden(call, hidden)).toBe(true);
  });
});
