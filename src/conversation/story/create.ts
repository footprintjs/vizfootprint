import { read, record } from '../input.js';
import { admit } from './admit.js';
import { measure, shown } from './measure.js';
import { comparison, trajectory, contextSection } from './write.js';
import type { DataStory, StoryInput } from './types.js';

/** Build a portable article from one authorized annual result. No HTML or model text is accepted. */
export function createStory(input: StoryInput): DataStory {
  const data = admit(input);
  const { from, to, mode, series, scope, order } = data;
  const rates = mode === 'rates';
  const measures = series.filter(s => !rates || s.rate).map(s => measure(s, data, rates));
  const compare = measures.length > 1 && from !== to;
  const complete = measures.every(m => m.bar.value !== null);
  const low = order === 'lowest';
  if (compare && complete) measures.sort((a, b) => (low ? 1 : -1) * (a.bar.value! - b.bar.value!));
  const first = measures[0]!;
  const leader = compare && complete && shown(first.bar.value!) !== shown(measures[1]!.bar.value!) ? first.item.id : null;
  const basis = rates ? 'adjusted figures' : 'annual totals';
  const window = from === to ? 'in ' + to : 'from ' + from + ' to ' + to;
  const title = !compare
    ? (measures.length > 1 ? scope + ' in numbers' : first.item.title + (rates ? ' on a common scale' : '')) + ' ' + window
    : !complete ? 'Why the comparison is incomplete'
    : !leader ? 'A tie in the ' + basis
    : first.item.title + (rates ? ' on the adjusted scale' : '') +
      (!low && first.bar.value! > 0 ? ' grew fastest' : low && first.bar.value! < 0 ? ' fell furthest' :
        ' had the ' + (low ? 'lowest' : 'highest') + ' percentage change');
  const dek = (compare ? 'Comparing ' + basis + ' ' : 'Annual figures ') + 'for ' + scope + ' ' + window + '. ' +
    (compare && !complete ? 'Some changes are unknown. No overall ranking is possible.'
      : 'Follow the underlined figures to the observations behind them.');
  const sections = measures.map(m => trajectory(m, data));
  if (compare) {
    const rank = comparison(measures, data, leader);
    // Give the reader context before the ranking when a starting year changes the picture.
    sections.splice(first.prior && complete ? 1 : 0, 0, rank);
  }
  // Where the host supplied a denominator, compare the raw and adjusted readings.
  if (!rates && from !== to) {
    const baseline = measures.find(m => m.bar.value !== null && measures.some(n => n.item.rate?.base === m.item.id));
    if (baseline) {
      const distance = (m: typeof baseline) => Math.abs(m.bar.value! - baseline.bar.value!);
      const closest = measures.filter(m => m.item.rate && m.bar.value !== null)
        .sort((a, b) => distance(a) - distance(b))[0];
      const context = closest && contextSection(closest, baseline, data);
      if (context) sections.push(context);
    }
  }
  return { ref: data.ref, title, dek, leader, sections, sources: series.map(s => ({ id: s.id, ...s.source })) };
}

// Bound recursion to the fresh tree. Never invoke a supplied getter or toJSON.
function matches(current: unknown, supplied: unknown): boolean {
  if (current === null || typeof current !== 'object') return current === supplied;
  if (Array.isArray(current)) {
    return Array.isArray(supplied) && Object.getPrototypeOf(supplied) === Array.prototype &&
      current.length === supplied.length &&
      Reflect.ownKeys(supplied).length === current.length + 1 &&
      current.every((part, i) => matches(part, read(supplied, i)));
  }
  record(supplied);
  return Reflect.ownKeys(supplied).length === Object.keys(current).length &&
    Object.entries(current).every(([k, v]) => matches(v, read(supplied, k)));
}

/** Recompute from the host's current result before showing any imported story. */
export function validateStory(candidate: unknown, input: StoryInput): candidate is DataStory {
  try { return matches(createStory(input), candidate); } catch { return false; }
}
