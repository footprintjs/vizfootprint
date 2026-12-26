/** NO QUESTION OF A PAGE'S KIND CAN CHANGE WHAT IT IS HANDED: not the record, and not what the dashboard knows. */
import { describe, expect, it } from 'vitest';
import type { BuiltinAnalysisContext } from '../context.js';
import type { CalculationKind } from './contract.js';
import { readOnly } from './readOnly.js';

const WORDS = { text: String, list: String, receipt: () => '' };
/** How each question is asked, over a record and what the dashboard knows. */
const QUESTIONS: Readonly<Record<string, (kind: CalculationKind, record: never, context: BuiltinAnalysisContext) => unknown>> = {
  make: (kind, record, context) => kind.make(record, context),
  reads: (kind, record, context) => kind.reads(record, context),
  names: (kind, record) => kind.names!(record),
  columns: (kind, record, { relations }) => kind.columns!(record, relations!),
  cuts: (kind, record) => kind.cuts!(record),
  settled: (kind, record, context) => kind.settled!(record, context),
  tooLarge: (kind, record) => kind.tooLarge!(record, 1),
  madeOf: (kind, record) => kind.madeOf!(record, WORDS),
};
const TAKES = { required: {}, optional: {} };
/** A kind with one question that does this. */
const doing = (question: string, does: (...handed: any[]) => unknown) => readOnly({ builtin: 'own', lands: 'columns', takes: TAKES, [question]: does } as unknown as CalculationKind); // eslint-disable-line @typescript-eslint/no-explicit-any -- each question is handed something else
const record = () => ({ builtin: 'own', list: [3, 1, 2] });
const context = (): BuiltinAnalysisContext => ({ relations: Object.freeze([Object.freeze({ kind: 'many-to-one' as const, from: Object.freeze({ table: 'a', column: 'b' }), to: Object.freeze({ table: 'c', column: 'd' }) })]), keys: Object.freeze({ a: 'id' }) });

describe.each(Object.keys(QUESTIONS))('the question `%s`', (question) => {
  const asked = (does: (...handed: any[]) => unknown, given: object = record(), about = context()) => () => QUESTIONS[question]!(doing(question, does), given as never, about); // eslint-disable-line @typescript-eslint/no-explicit-any -- as above
  const cannot = `the kind "own" could not answer \`${question}\`: `;

  it.each([
    ['an option', (one: { list: unknown }) => { one.list = []; }],
    ['a list in it', (one: { list: number[] }) => { one.list.sort(); }],
    ['what options there are', (one: Record<string, unknown>) => { one['more'] = 1; }],
  ])('cannot change %s of the record', (_, does) => {
    const given = record();
    expect(asked(does, given)).toThrow(`${cannot}TypeError`);
    expect([given, Object.isFrozen(given), Object.isFrozen(given.list)]).toEqual([record(), false, false]);
  });

  it('says so where it throws, and where it answers later', () => {
    expect(asked(() => { throw new Error('no'); })).toThrow(`${cannot}Error: no`);
    expect(asked(async () => record())).toThrow(`${cannot}it answers later`);
  });

  it('is asked of the kind itself, which may have parts that only it knows', () => {
    const kind = { builtin: 'own', lands: 'columns', takes: TAKES, mine: 'calm', [question](this: { readonly mine: string }, one: object) { if (this.mine !== 'calm') throw new Error('who am I?'); return one; } };
    expect(() => QUESTIONS[question]!(readOnly(kind as unknown as CalculationKind), record() as never, context())).not.toThrow();
  });
});

it.each(['make', 'reads', 'settled'])('the question `%s` cannot change what the dashboard knows', (question) => {
  const about = context();
  for (const does of [(_: object, known: { keys: object }) => { known.keys = {}; }, (_: object, known: { relations: unknown[] }) => { known.relations.push(1); }]) {
    expect(() => QUESTIONS[question]!(doing(question, does), record() as never, about)).toThrow(`could not answer \`${question}\`: TypeError`);
  }
  expect(about).toEqual(context());
});

it('the question `columns` is handed a copy of relations that are still free', () => {
  const relations = [{ kind: 'many-to-one' as const, from: { table: 'a', column: 'b' }, to: { table: 'c', column: 'd' } }];
  expect(() => doing('columns', (_: object, handed: unknown[]) => handed.pop()).columns!(record(), relations)).toThrow('could not answer `columns`: TypeError');
  expect(relations).toHaveLength(1);
});

it('a question that a kind leaves out stays out, and the parts that are no question are its own', () => {
  const bare = readOnly({ builtin: 'own', lands: 'columns', takes: TAKES, ownTable: 'stops', keepsAbsence: true } as unknown as CalculationKind);
  expect(['names', 'columns', 'cuts', 'settled', 'tooLarge', 'madeOf'].map((part) => bare[part as 'names'])).toEqual(Array(6).fill(undefined));
  expect([bare.builtin, bare.lands, bare.takes, bare.ownTable, bare.keepsAbsence]).toEqual(['own', 'columns', TAKES, 'stops', true]);
});
