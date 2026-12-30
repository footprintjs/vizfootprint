import type { StoryMark, StoryPhrase, StorySection, StoryInput } from './types.js';
import { change, shown, measure, type Measure } from './measure.js';

const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const words = (text: string): StoryPhrase => ({ text });
function link(text: string, ...marks: StoryMark[]): StoryPhrase {
  return { text, keys: marks.map(m => m.key) };
}
const pretty = (n: number) => n !== 0 && Math.abs(n) < 0.005 ? n.toExponential(2) : format.format(shown(n));
function movement(n: number): string {
  return pretty(Math.abs(n)) + '% ' + (n < 0 ? 'lower' : 'higher');
}
function mention(m: StoryMark, unit: string): StoryPhrase {
  const amount = m.value !== null && m.value >= 1e6
    ? pretty(m.value / 1e6) + ' million' : m.value === null ? '' : pretty(m.value);
  return m.value === null ? words('an unknown value for ' + m.year)
    : link(amount + ' ' + unit + ' in ' + m.year, m);
}

/** The first and last points have distinct jobs. An extra point never alters the requested interval. */
export function trajectory(m: Measure, input: StoryInput): StorySection {
  const { first, last, prior, bar, unit, item, marks, useRate } = m;
  const periods = first.year !== last.year;
  const paragraphs: StoryPhrase[][] = [];
  const gap = marks.filter(r => r.value === null).map(r => r.year);
  if (!periods) {
    paragraphs.push(first.value === null ? [words('No figure is available for this year.')]
      : [words('The figure for ' + input.scope + ' was '), mention(first, unit), words('.')]);
  } else {
    const trend = bar.value === null ? 'The comparison runs' :
      bar.value > 0 ? 'The figure rose' : bar.value < 0 ? 'The figure fell' : 'The figure held steady';
    paragraphs.push([words(trend + ' from '), mention(first, unit), words(' to '), mention(last, unit), words('. '),
      ...(bar.value === null
        ? [words(first.value === 0 ? 'With a starting value of zero, a percentage change is undefined.'
          : 'The percentage change is unknown.')]
        : [words('That represents '), link(bar.value === 0 ? 'no change' :
          (bar.value > 0 ? 'an increase of ' : 'a decrease of ') + pretty(Math.abs(bar.value)) + '%', first, last), words('.')])]);
  }
  if (prior && last.value !== null) {
    const earlier = change(prior, last);
    if (earlier !== null) paragraphs.push([
      words('Move the starting line back one year, to '), mention(prior, unit),
      words('. Against that starting point, the final figure '), link(earlier === 0 ? 'was unchanged' : 'was ' + movement(earlier), prior, last),
      words('. The earlier year is shown for context only.'),
    ]);
  }
  if (periods && !gap.length && marks.length > 2) {
    const changes = marks.slice(1).map((b, i) => ({ a: marks[i]!, b, delta: change(marks[i]!, b) }));
    if (changes.every(c => c.delta !== null)) {
      changes.sort((a, b) => Math.abs(b.delta!) - Math.abs(a.delta!));
      const { a, b, delta } = changes[0]!;
      if (shown(Math.abs(delta!)) > shown(Math.abs(changes[1]!.delta!))) paragraphs.push([
        words('The largest percentage swing came between '), link(String(a.year), a),
        words(' and '), link(String(b.year), b), words(', when the figure was '),
        link(movement(delta!), a, b), words(' than a year earlier.'),
      ]);
    }
  }
  if (gap.length) paragraphs.push([words('Unknown for ' + gap.join(', ') + '. No estimate fills the gap.')]);
  const denominator = input.series.find(s => s.id === item.rate?.base);
  return {
    id: m.key, title: item.title,
    paragraphs, chart: { kind: 'line', title: item.title, unit, marks: prior ? [prior, ...marks] : marks },
    note: useRate ? 'Each year uses its own ' + denominator!.title.toLowerCase() + ' figure. A missing or zero denominator leaves a gap.'
      : item.source.title,
  };
}

export function comparison(order: Measure[], input: StoryInput, leader: string | null): StorySection {
  const top = order[0]!.bar, next = order[1]!.bar;
  const low = input.order === 'lowest';
  const lines: StoryPhrase[][] = [];
  const missing = order.filter(m => m.bar.value === null);
  if (missing.length) {
    lines.push([words('A complete ranking is unknown. No percentage change can be calculated for ' +
      missing.map(m => m.item.title).join(', ') + '. The available figures are shown in their original order.')]);
  } else if (!leader) {
    lines.push([words('The changes tie to two decimal places. '),
      ...order.filter(m => shown(m.bar.value!) === shown(top.value!)).flatMap((m, i) =>
        [words(i ? ', ' : ''), link(m.item.title, m.bar)]),
      words(' share the ' + (low ? 'lowest' : 'highest') + ' percentage change.')]);
  } else {
    const value = top.value!, second = next.value!;
    lines.push([link(top.label, top), words(' had the ' + (low ? 'lowest' : 'highest') +
      ' percentage change, '), link(pretty(value) + '%', top), words('. Next came '),
      link(next.label, next), words(' at '), link(pretty(second) + '%', next), words('.')]);
    // Percentage declines stop at -100 for nonnegative series, so this gap is finite.
    lines.push([words('The gap between them was '),
      link(pretty(Math.abs(value - second)) + ' percentage points', top, next),
      words('. This compares how quickly each measure changed, regardless of its original size.')]);
  }
  return { id: 'comparison', title: low ? 'Which change was lowest?' : 'Which change was highest?', paragraphs: lines,
    chart: { kind: 'bars', title: 'Percentage change, ' + input.from + '–' + input.to, unit: '%', marks: order.map(m => m.bar) },
    note: 'Each change uses its own starting value. A difference in growth does not explain why it happened.' };
}

/** Read totals and the reference group on a common percentage scale. */
export function contextSection(raw: Measure, denominator: Measure, data: StoryInput): StorySection | undefined {
  const rate = measure(raw.item, data, true);
  const endMarks = [raw, denominator, rate].map((m, i) => ({
    ...m.bar, label: i === 2 ? m.unit : m.item.title,
    trend: m.marks.map(point => {
      const value = point === m.first ? (m.first.value ? 0 : null) : change(m.first, point);
      return { year: point.year, value, ids: value === null ? [] : [...new Set([...m.first.ids, ...point.ids])] };
    }),
  }));
  const [total, base, adjusted] = endMarks as [StoryMark, StoryMark, StoryMark];
  if (total.value === null || base.value === null || adjusted.value === null) return undefined;
  const noun = denominator.item.title.toLowerCase();
  const diff = raw.last.value! - raw.first.value!;
  return {
    id: raw.key + '-context', title: 'What changes when we account for ' + noun + '?',
    paragraphs: [
      [words('By ' + data.to + ', the total was '), link(diff === 0 ? 'unchanged' :
        pretty(Math.abs(diff)) + (diff > 0 ? ' higher' : ' lower'), total),
        words((diff === 0 ? ' from ' : ' than in ') + data.from + '. Over the same period, the change in ' + noun + ' was '),
        link(pretty(base.value) + '%', base), words('.')],
      [words('Compare the change in the total, '), link(pretty(total.value) + '%', total),
        words(', with the change in ' + rate.unit + ', '), link(pretty(adjusted.value) + '%', adjusted),
        words('. Each year uses the figure for ' + noun + ' recorded in that same year.')],
    ],
    chart: { kind: 'paths', title: raw.item.title + ' and ' + noun, unit: '%', marks: endMarks },
    note: 'All three lines show change from ' + data.from + '. The adjusted measure uses ' + rate.unit + '.',
  };
}
