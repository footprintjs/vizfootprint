// Rebuild first. The simulated host grants each read independently.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { addResult, createConversationDashboard, inspectPanel, prepareConversationResult } from 'vizfootprint/conversation';
import { record } from '../source.mjs';

const input = {
  conversation: 'bench', resultId: 'queue', revision: 1, title: 'Queue length and wait',
  intent: 'relationship', grain: 'observation', statistic: 'Observed', fields: ['length', 'wait'],
  scope: 'All desks', subject: 'Wait', window: 'One day', xUnit: 'people', unit: 'min',
  rows: Array.from({ length: 100_000 }, (_, i) => ({ length: i % 31, wait: i % 41 })),
};
for (const mode of ['plain', 'prepared']) {
  const start = performance.now();
  const result = mode === 'prepared' ? prepareConversationResult(input) : input;
  const state = addResult(createConversationDashboard('bench'), result);
  const coldMs = performance.now() - start;
  const [pin] = state.panels;
  let grants = 0;
  const read = () => inspectPanel(state, pin, () => ++grants <= 10 ? result : 'denied');
  const ms = [];
  for (let i = 0; i < 10; i++) {
    const before = performance.now();
    const outcome = read();
    ms.push(performance.now() - before);
    assert.equal(outcome.status, 'current');
    assert.equal(outcome.view.rows.length, input.rows.length);
  }
  assert.equal(read().status, 'denied');
  assert.equal(grants, 11);
  record({ mode, node: process.version, rows: input.rows.length, coldMs, ms, grants });
}
