import { describe, expect, it } from 'vitest';
import type { AnalysisDeclarer } from '../../session/index.js';
import { runsWhatOthersMade } from './runs.js';

const declared = (by: AnalysisDeclarer | undefined) => ({ analysisDeclaredBy: (id: string) => (id === 'sum' ? by : undefined) });

describe('a call that runs what others made', () => {
  it.each<[boolean, string, AnalysisDeclarer | undefined]>([
    [false, 'an assistant', { by: 'act', actor: 'agent', commitId: 's1' }],
    [true, 'a person', { by: 'act', actor: 'user', commitId: 's1' }],
    [true, 'the dashboard', { by: 'definition' }],
    [true, 'the page', { by: 'host' }],
    [true, 'an act that has not landed', { by: 'unlanded', actor: 'agent', ended: false }],
    [false, 'nobody: the session says so', undefined],
  ])('%s for a calculation that was declared by %s', (others, _who, by) => {
    expect(runsWhatOthersMade(declared(by), { verb: 'analyze', analysisId: 'sum' })).toBe(others);
  });

  it('is one that adopts a path, as its steps are made again', () => {
    expect(runsWhatOthersMade(declared(undefined), { action: 'adopt', name: 'side' })).toBe(true);
    expect(runsWhatOthersMade(declared(undefined), { action: 'switch', name: 'side' })).toBe(false);
  });

  it('is none where the call brings the calculation with it, names none, or is no call', () => {
    const page = declared({ by: 'definition' });
    for (const call of [{ analysisId: 'sum', def: { builtin: 'formula' } }, { target: { analysisId: 'sum' } }, { analysisId: 7 }, undefined, null, 'sum']) expect(runsWhatOthersMade(page, call)).toBe(false);
  });
});
