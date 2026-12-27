import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools } from '../../agent/index.js';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import { sliceHasLimits } from '../../why/resolvers.js';
import { sliceLimits } from './limits.js';

const clean = {
  keysReadKind: 'execution-tree',
  readsCoverage: { steps: 2, stepsWithReads: 2 },
  nodes: { 'write#1': {} },
};
const legacy = {
  truncated: null,
  readsKind: 'execution-tree',
  readsCoverage: { steps: 2, stepsWithReads: 2 },
  untracked: [],
  preRun: [],
  uncertainEdges: 0,
  notes: [],
};

describe('outside-input evidence in kernel limitations', () => {
  it.each([
    ['declared input', { outsideInputs: { declared: ['request'] } },
      { outsideInputs: [{ commitId: 'write#1', declared: ['request'] }] }],
    ['started call with no named targets', { outsideInputs: { call: { targets: [] } } },
      { outsideInputs: [{ commitId: 'write#1', call: { targets: [] } }] }],
    ['named call', { outsideInputs: { call: { targets: ['store.read'] } } },
      { outsideInputs: [{ commitId: 'write#1', call: { targets: ['store.read'] } }] }],
    ['incomplete call evidence', { outsideInputs: { call: { targets: [], incomplete: true as const } } },
      { outsideInputs: [{ commitId: 'write#1', call: { targets: [], incomplete: true as const } }] }],
    ['unreadable evidence', { outsideInputGap: 'invalid-data' as const },
      { outsideInputGaps: [{ commitId: 'write#1', reason: 'invalid-data' }] }],
    ['bounded evidence refusal', { outsideInputGap: 'node-limit' as const },
      { outsideInputGaps: [{ commitId: 'write#1', reason: 'node-limit' }] }],
    ['admitted input and a separate gap', { outsideInputs: { declared: ['request'], call: { targets: [], incomplete: true as const } }, outsideInputGap: 'node-limit' as const },
      { outsideInputs: [{ commitId: 'write#1', declared: ['request'], call: { targets: [], incomplete: true as const } }], outsideInputGaps: [{ commitId: 'write#1', reason: 'node-limit' }] }],
  ])('%s retains the exact commit and reports a limitation', (_label, node, expected) => {
    const limits = sliceLimits({ ...clean, nodes: { 'write#1': node } });
    expect(limits).toEqual({ ...legacy, ...expected });
    expect(sliceHasLimits(limits)).toBe(true);
    const description = vizAsTools(buildDashboard(makeDashboardDef()).createSession())
      .tools().find(tool => tool.name === 'viz.why')!.description;
    expect(description).toContain('reported outside inputs or calls');
    expect(description).toContain('unavailable outside-input evidence');
    expect(description).toContain('started call counts even with no named targets');
    expect(description).toContain('false is NOT proof the chain is complete');
    expect(description).not.toContain('outside calls leave no mark');
  });

  it.each([undefined, {}, { declared: [] }])('no observed outside input preserves legacy bytes (%j)', (outsideInputs) => {
    const node = outsideInputs === undefined ? {} : { outsideInputs };
    const limits = sliceLimits({ ...clean, nodes: { 'write#1': node } });
    expect(JSON.stringify(limits)).toBe(JSON.stringify(legacy));
    expect(sliceHasLimits(limits)).toBe(false);
  });

  it('keeps commit ownership, optional empties and verbatim notes without aliases', () => {
    const declared = ['request'];
    const targets = ['cache.lookup'];
    const notes = [{ code: 'native-note', detail: 'original reason, unchanged' }];
    const input = { ...clean, notes, nodes: {
      'one#1': { outsideInputs: { declared, call: { targets, incomplete: true as const } } },
      'two#2': { outsideInputs: { declared: [], call: { targets: [] } }, outsideInputGap: 'invalid-data' as const },
    } };
    const limits = sliceLimits(input);
    expect(limits).toEqual({ ...legacy, notes,
      outsideInputs: [
        { commitId: 'one#1', declared: ['request'], call: { targets: ['cache.lookup'], incomplete: true as const } },
        { commitId: 'two#2', declared: [], call: { targets: [] } },
      ],
      outsideInputGaps: [{ commitId: 'two#2', reason: 'invalid-data' }],
    });
    declared.push('later');
    targets.push('later');
    notes[0]!.detail = 'later';
    expect(limits).toEqual({ ...legacy, notes: [{ code: 'native-note', detail: 'original reason, unchanged' }],
      outsideInputs: [
        { commitId: 'one#1', declared: ['request'], call: { targets: ['cache.lookup'], incomplete: true as const } },
        { commitId: 'two#2', declared: [], call: { targets: [] } },
      ],
      outsideInputGaps: [{ commitId: 'two#2', reason: 'invalid-data' }],
    });
  });
});
