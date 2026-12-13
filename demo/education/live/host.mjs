import { fields } from '../graduates.mjs';
import { groupGaps } from './presentation.mjs';
import { confirmDirectory } from './directory.mjs';
import { randomUUID } from 'node:crypto';
import { extraChartPort } from '../additions/catalog.mjs';
import { receiveScreen } from './screen.mjs';
import { verify } from './evidence.mjs';
import { runTurn } from './agent.mjs';

export function chatHost(native, { now = Date.now, run = runTurn, db, grant = () => 'public-demo' } = {}) {
  const memory = new Map();
  let active = 0, recent = [];
  return async function reply(input, signal) {
    const { previous, question } = input ?? {};
    if (typeof question !== 'string' || !question.trim() || question.length > 600 ||
        !(previous === null || typeof previous === 'string')) return [400];
    const time = now();
    for (const [key, record] of memory) if (time - record.time > 30 * 60 * 1000) memory.delete(key);
    const record = memory.get(previous);
    const audience = grant();
    const current = () => !!audience && grant() === audience;
    if (!audience || (previous !== null && record?.audience !== audience)) return [409];
    // The browser can confirm only the entire pointer issued with this answer.
    // A missed or stale cue still leaves the dialogue available for follow-ups.
    const prior = record && {
      checkpoint: record.checkpoint, screen: record.screen,
      view: { ...record.view, indicatedBars: record.pointer && input.shown === record.pointer.id ? record.pointer.labels : [] },
    };
    if (input.dashboard?.kind === 'delta' && !prior?.screen) return [428];
    let context, charts, screen;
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
      screen = receiveScreen(input, prior, context);
    } catch { return [422]; }
    recent = recent.filter(t => t > time - 60000);
    if (recent.length >= 14 || active >= 2) return [429];
    signal.throwIfAborted();
    active++;
    recent.push(time);
    try {
      if (context.mapped) await confirmDirectory(db, context, signal);
      if (!current()) return [409];
      const { text, targets, calls, checkpoint, view, count, proposal } = await run({
        native, db, context, charts, question, prior, signal, screen, current,
      });
      if (!current()) return [409];
      signal.throwIfAborted();
      const next = randomUUID();
      // Use an immutable continuation token per response. Only a displayed turn's
      // token comes back from the browser. A late, abandoned response cannot win.
      // Keep the description chain inside the four-turn dialogue window.
      const retained = screen?.chain.length >= 4 ? null : screen;
      const pointer = targets.length ? { id: randomUUID(), labels: targets.slice() } : undefined;
      memory.set(next, { checkpoint, view, pointer, audience, screen: retained, time: now() });
      while (memory.size > 32) memory.delete(memory.keys().next().value);
      return [200, { text, targets, calls, next, modelCalls: count,
        ...(pointer && { pointerReceipt: pointer.id }),
        ...(retained && { retained: retained.snapshot.revision }),
        ...(context.directoryEvidence && { directoryEvidence: context.directoryEvidence }), ...(proposal && { proposal }) }];
    } catch (error) {
      if (!current()) return [409];
      throw error;
    } finally { active--; }
  };
}
