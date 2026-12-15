import { format, percent } from './measurements.mjs';

// A small, deterministic guide. All answers refer to the active, freshly read plot.
export function answer(question, picture, school, previous) {
  if (!picture.ok || picture.charts.length !== 1 || picture.charts[0].omitted || !picture.marks.length) {
    return { text: 'I could not verify the whole chart. Please try again.' };
  }
  const { marks, charts: [chart] } = picture;
  const word = chart.unit.toLowerCase();
  const [high, low] = [Math.max, Math.min].map(fn => marks.find(m => m.measure === fn(...marks.map(n => n.measure))));
  const focus = marks.filter(m => m.outline === 'selected');
  const selected = focus.length === 1 ? focus[0] : undefined;
  const q = question.toLowerCase();
  const map = word === 'institutions';
  if (map && /trend|earlier|year|history|growth|since|from|increase|decrease|\b(?:19|20)\d{2}\b/.test(q)) {
    return { text: 'The directory is a snapshot from October 2026. It does not show changes over time.' };
  }
  if (school && /trend|earlier|year|history|growth|since|\b(?:19|20)\d{2}\b/.test(q)) {
    return { text: 'The source gives a single school snapshot. A trend needs comparable dated observations.' };
  }
  const needed = q.match(/\b(students?|teachers?|schools?|graduates?)\b/)?.[1];
  const gender = q.match(/\b(male|female|men|women)\b/)?.[1]?.replace(/^women$/, 'female').replace(/^men$/, 'male');
  if ((needed && !word.includes(needed.replace(/s$/, ''))) || (gender && !word.split(' ').includes(gender))) {
    return { text: 'This chart shows ' + word + '. Select the matching measure first.' };
  }
  const named = marks.filter(m => q.includes(m.label.toLowerCase()));
  if (!school && (q.match(/\b(?:19|20)\d{2}\b/g) ?? []).some(year => !marks.some(m => m.label === year))) {
    return { text: 'The published series shown here covers 2020–2024 only.' };
  }
  const explicit = named.length === 1 ? named[0] : undefined;
  const since = !school && named.length === 1 && /since|from|increase|decrease/.test(q);
  const gap = since || /change|growth|increase|decrease|difference|gap|compare|versus|\bvs\b/.test(q);
  if (since && named[0] === marks.at(-1)) return { text: 'There is no later year in this series.' };
  if (since) named.push(marks.at(-1));
  if (map && !named.length && focus.length > 1) {
    if (gap && focus.length === 2) named.push(...focus);
    else if (!gap && /select/.test(q)) {
      const list = focus.map(mark => mark.label + ' · ' + format(mark.measure)).join(', ');
      const total = focus.reduce((sum, mark) => sum + mark.measure, 0);
      return { text: list + '. Total · ' + format(total) + ' ' + word + '.', pair: focus.length === 2 ? focus : undefined };
    }
  }
  if (gap && (named.length === 1 || named.length > 2)) return { text: 'Please name two bars to compare.' };
  if (gap) {
    if (map && named.length !== 2) return { text: 'Name two groups to compare their listings.' };
    const pair = named.length === 2 ? named : marks;
    const a = pair[0], b = pair.at(-1), change = b.measure - a.measure;
    const trend = school ? 'Private minus public' : map ? b.label + ' minus ' + a.label : a.label + ' to ' + b.label;
    return { text: trend + ' is ' + (change > 0 ? '+' : '') + format(change) + ' ' + word + '.', mark: b, pair: map ? pair : undefined };
  }
  if (named.length > 1) return { text: 'Choose one bar to show or ask to compare two.' };
  const target = explicit ?? (/lowest|fewest|smallest/.test(q) ? low :
    /highest|most|largest|more/.test(q) ? high : /select/.test(q) ? selected :
    /that|this|it\b/.test(q) ? marks.find(m => m.label === previous) ?? selected : null);
  if (!target) return { text: 'I can compare the visible bars, show the highest or lowest, or read a selected bar.' };
  const share = school ? ' (' + percent(target.measure, marks.reduce((sum, m) => sum + m.measure, 0)) + ' of the total)' : '';
  return { text: target.label + ' · ' + format(target.measure) + ' ' + word + share + '.', mark: target };
}

export async function inspect(port, question, school, previous) {
  const read = await port.call('chart_context', {});
  const reply = answer(question, read, school, previous);
  const calls = ['chart_context'];
  let shown = false;
  if (reply.mark && /\b(point|show|highlight)\b/i.test(question)) {
    calls.push('point_at_mark');
    const cue = await port.call('point_at_mark', { snapshot: read.snapshot, mark: reply.mark.mark });
    shown = cue.ok && cue.display === 'shown';
    if (!shown) reply.text += ' The bar could not be shown.';
  }
  return { text: reply.text, target: reply.mark?.label, calls, shown };
}
