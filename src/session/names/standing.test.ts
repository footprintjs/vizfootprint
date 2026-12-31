/**
 * WHAT STANDS UNDER AN ID, AND WHOSE EACH STEP IS, read off a log.
 *
 * Each row is a log of one analysis, step by step, on a session that has something under its id
 * or nothing. It says whose each step is, and the step whose record stands there in the end.
 */
import { describe, expect, it } from 'vitest';
import type { BuiltinAnalysisDecl } from '../../def/builtinAnalyses.js';
import { wordFor } from './declarer.js';
import { Standings, type StepSaid } from './standing.js';
import type { NameDeclarer } from './rule.js';

const A = { builtin: 'formula', name: 'a', expression: 'x' } as unknown as BuiltinAnalysisDecl;
const B = { builtin: 'formula', name: 'b', expression: 'x' } as unknown as BuiltinAnalysisDecl;
const CODE = undefined;

type Own = { record: BuiltinAnalysisDecl | undefined; declarer: NameDeclarer } | undefined;
const NOTHING: Own = undefined;
const defines = (record: BuiltinAnalysisDecl | undefined): Own => ({ record, declarer: { by: 'definition' } });
const registers = (record: BuiltinAnalysisDecl | undefined): Own => ({ record, declarer: { by: 'host' } });

type Says = Partial<Omit<StepSaid, 'commitId' | 'analysisId' | 'actor' | 'record'>>;
type Step = readonly [StepSaid['actor'], StepSaid['record'], Says?];

function read(own: Own, steps: readonly Step[]) {
  const standings = new Standings(own === undefined ? [] : [{ id: 'k', ...own }]);
  const all = steps.map(([actor, record, says], at) => standings.read({ commitId: `s${at + 1}`, analysisId: 'k', actor, record, declaredBy: undefined, carried: false, declares: true, adopts: false, ...says }));
  return { steps: all, stands: [...standings.fromLog()].map(({ commitId }) => commitId) };
}
/** Whose each step is, in the words of a commit; an act's with the step that has its declaration. */
const whose = (own: Own, steps: readonly Step[]) => {
  const { steps: all, stands } = read(own, steps);
  return [all.map(({ declarer }) => (declarer === undefined ? 'unknown' : declarer.by === 'act' ? `${declarer.actor} ${declarer.commitId}` : wordFor(declarer))), stands];
};

describe('whose each step is, and which record stands in the end', () => {
  it.each<[string, Own, readonly Step[], readonly string[], readonly string[]]>([
    ['a record, run again by anyone', NOTHING, [['agent', A], ['user', A, { declaredBy: 'agent' }], ['agent', A]], ['agent s1', 'agent s1', 'agent s1'], ['s1']],
    ['a person’s record, run by an agent', NOTHING, [['user', A], ['agent', A, { declaredBy: 'user' }]], ['user s1', 'user s1'], ['s1']],
    ['an agent’s record that a person brings as their own', NOTHING, [['agent', A], ['user', A, { adopts: true }], ['agent', A, { declaredBy: 'user' }]], ['agent s1', 'user s2', 'user s2'], ['s2']],
    ['another record', NOTHING, [['agent', A], ['user', B]], ['agent s1', 'user s2'], ['s2']],
    ['a declaration that no commit had: the first that carries it says whose it is', NOTHING, [['agent', A], ['agent', B, { declaredBy: 'user' }]], ['agent s1', 'user s2'], ['s2']],
    ['code after a record, and nothing here', NOTHING, [['agent', A], ['user', CODE]], ['agent s1', 'user s2'], []],
    ['code after a record, and that code here', registers(CODE), [['agent', A], ['user', CODE]], ['agent s1', 'user s2'], []],
    ['the same record again after code', registers(CODE), [['agent', A], ['agent', CODE, { declaredBy: 'agent' }], ['user', A]], ['agent s1', 'agent s2', 'user s3'], ['s3']],
    ['the definition’s own record, run by an agent', defines(A), [['agent', A, { declaredBy: 'definition' }]], ['definition'], []],
    ['the same, where the definition is gone', NOTHING, [['agent', A, { declaredBy: 'definition' }]], ['definition'], ['s1']],
    ['the same, where the definition has another record now', defines(B), [['agent', A, { declaredBy: 'definition' }]], ['definition'], ['s1']],
    ['an agent’s record that the definition has now', defines(A), [['agent', A]], ['definition'], []],
    ['the same, where a person ran it', defines(A), [['agent', A], ['user', A, { declaredBy: 'agent' }]], ['definition', 'agent s2'], []],
    ['a record over the host’s code, and that code again', registers(CODE), [['user', CODE], ['user', A], ['user', CODE]], ['host', 'user s2', 'user s3'], []],
    ['a step that declares nothing, beside another record', NOTHING, [['agent', A], ['user', B, { carried: true, declares: false }], ['agent', A]], ['agent s1', 'user s2', 'agent s1'], ['s1']],
    ['a step that declares nothing, by itself', NOTHING, [['user', A, { carried: true, declares: false, declaredBy: 'agent' }]], ['agent s1'], ['s1']],
    ['a step of code that declares nothing, beside a record', NOTHING, [['agent', A], ['user', CODE, { carried: true, declares: false }]], ['agent s1', 'user s2'], ['s1']],
  ])('%s', (_what, own, steps, are, stands) => {
    expect(whose(own, steps)).toEqual([are, stands]);
  });

  it.each<[string, Own, readonly Step[], readonly string[], readonly string[]]>([
    ['an agent’s run of a person’s record is that person’s', NOTHING, [['user', A], ['agent', A]], ['user s1', 'user s1'], ['s1']],
    ['nobody can tell whose code an agent ran', NOTHING, [['agent', CODE]], ['unknown'], []],
    ['…but for code that this session has there', registers(CODE), [['agent', CODE]], ['host'], []],
    ['…also after a record', registers(CODE), [['user', A], ['agent', CODE]], ['user s1', 'host'], []],
    ['a person’s run of an agent’s record may have brought it', NOTHING, [['agent', A], ['user', A]], ['agent s1', 'user s2'], ['s2']],
    ['a step of code that was brought over leaves the record that stands there', NOTHING, [['agent', A], ['user', CODE, { carried: true }]], ['agent s1', 'user s2'], ['s1']],
    ['…and so does one that ran that very record', NOTHING, [['agent', A], ['user', A, { carried: true }]], ['agent s1', 'user s2'], ['s1']],
    ['…but one that ran another record puts it there', NOTHING, [['agent', A], ['user', B, { carried: true }]], ['agent s1', 'user s2'], ['s2']],
  ])('in a log of 14.0.0 or before, whose commits do not say it: %s', (_what, own, steps, are, stands) => {
    expect(whose(own, steps)).toEqual([are, stands]);
  });
});

/** Asked before a log is refused as one that contradicts itself: what it leaves open counts as yes. */
describe('may the step have run what an agent declared?', () => {
  const agents = { record: A, declarer: { by: 'act', commitId: 's0', actor: 'agent' } } as const;
  it.each<[string, Own, readonly Step[], boolean, boolean]>([
    ['it says so', NOTHING, [['user', A, { declaredBy: 'agent' }]], true, false],
    ['it says that a person declared it', NOTHING, [['agent', A, { declaredBy: 'user' }]], false, false],
    ['a person’s code', NOTHING, [['user', CODE]], true, false],
    ['a step that was brought over', NOTHING, [['user', A, { carried: true }]], true, false],
    ['a step that declares nothing', NOTHING, [['user', A, { declares: false }]], true, false],
    ['an agent’s record', NOTHING, [['agent', A]], true, false],
    ['an agent’s run of a person’s record', NOTHING, [['user', A], ['agent', A]], false, false],
    ['an agent’s run of an agent’s record', NOTHING, [['agent', A], ['agent', A]], true, true],
    ['an agent’s record that the definition has now', defines(A), [['agent', A]], true, false],
    ['…and a person who brings that one as their own', defines(A), [['agent', A], ['user', A, { adopts: true }]], false, true],
    ['a person’s record', NOTHING, [['user', A]], false, false],
    ['a person’s run of a person’s record', NOTHING, [['user', A], ['user', A]], false, false],
    ['a person’s run of an agent’s record', agents, [['user', A]], true, true],
    ['a person who brings an agent’s record as their own', agents, [['user', A, { adopts: true }]], false, true],
  ])('%s: %s; it ran the agent’s record that stood there: %s', (_what, own, steps, mayBeAgents, ranAgents) => {
    expect(read(own, steps).steps.at(-1)).toMatchObject({ mayBeAgents, ranAgents });
  });
});
