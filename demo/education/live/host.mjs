import { fields } from '../graduates.mjs';
import { groupGaps } from './presentation.mjs';
import { confirmDirectory } from './directory.mjs';
import { randomUUID } from 'node:crypto';
import { extraChartPort } from '../additions/catalog.mjs';
import { verify } from './evidence.mjs';
import { runTurn } from './agent.mjs';

export function chatHost(native, { now = Date.now, run = runTurn, db } = {}) {
  const memory = new Map();
  let active = 0, recent = [];
  return async function reply(input, signal) {
    const { previous, question } = input ?? {};
    if (typeof question !== 'string' || !question.trim() || question.length > 600 ||
        !(previous === null || typeof previous === 'string')) return [400];
    const time = now();
    for (const [key, record] of memory) if (time - record.time > 30 * 60 * 1000) memory.delete(key);
    const prior = memory.get(previous);
    if (previous !== null && !prior) return [409];
    let context, charts;
    try {
      context = verify(input);
      // The independent verifier knows all source columns. A live model sees
      // the current measure and approved comparisons, not hidden source series.
      delete context.yearValues;
      if (input.state.tab === 'graduates' && input.state.field !== 'all') {
        context.studyField = fields.find(row => row.id === input.state.field).short;
      }
      charts = extraChartPort(input.state);
      const panel = charts.panels()[0];
      if (panel) {
        if (!panel.data) return [422];
        context.comparison = { title: panel.data.title, unit: panel.data.measure.unit,
          bars: panel.data.bars.map(({ category, group, count }) => ({ category, group, count: Number(count.toFixed(2)) })) };
        context.comparison.gaps = groupGaps(context.comparison.bars);
        delete context.breakdownByField;
      }
    } catch { return [422]; }
    recent = recent.filter(t => t > time - 60000);
    if (recent.length >= 14 || active >= 2) return [429];
    signal.throwIfAborted();
    active++;
    recent.push(time);
    try {
      if (context.mapped) await confirmDirectory(db, context, signal);
      const { text, targets, calls, checkpoint, view, count, proposal } = await run({ native, db, context, charts, question, prior, signal });
      signal.throwIfAborted();
      const next = randomUUID();
      // Use an immutable continuation token per response. Only a displayed turn's
      // token comes back from the browser. A late, abandoned response cannot win.
      memory.set(next, { checkpoint, view, time: now() });
      while (memory.size > 32) memory.delete(memory.keys().next().value);
      return [200, { text, targets, calls, next, modelCalls: count, ...(context.directoryEvidence && { directoryEvidence: context.directoryEvidence }), ...(proposal && { proposal }) }];
    } finally { active--; }
  };
}
