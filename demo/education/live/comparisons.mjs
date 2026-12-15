export function selectionLabels(selection) {
  if (selection == null) return [];
  return Array.isArray(selection) ? selection : [selection];
}

// Do not give the model an unsigned percentage detached from its denominator.
const percent = value => (Math.round(value * 100) / 100).toFixed(2);
const requested = q => /%|percent|proportion|share|rate|relative|نسب|٪/iu.test(q);
export function comparisons(context, question) {
  const differences = [], rates = [];
  const { bars, total, selection } = context;
  const focus = new Set(selectionLabels(selection));
  const unit = context.unit.toLowerCase();
  for (const [i, a] of bars.entries()) {
    if (total) rates.push(a.bar + ' accounts for ' + percent(100 * a.count / total) + '% of all ' + total + ' ' + unit + '.');
    for (const b of bars.slice(i + 1)) {
      if (context.mapped && !focus.has(a.bar) && !focus.has(b.bar) && i !== 0 &&
        ![a.bar,b.bar].some(name => question.toLowerCase().includes(name.toLowerCase()))) continue;
      const diff = b.count - a.count;
      const [high, low] = diff > 0 ? [b, a] : [a, b];
      differences.push(high.bar + ' minus ' + low.bar + ' = ' + Math.abs(diff));
      if (!diff) continue;
      if (low.count) rates.push(high.bar + ' has ' + percent(100 * Math.abs(diff) / low.count) + '% more ' + unit + ' than ' + low.bar + '.');
      if (high.count) rates.push(low.bar + ' has ' + percent(100 * Math.abs(diff) / high.count) + '% fewer ' + unit + ' than ' + high.bar + '.');
    }
  }
  // Chronological adjacency is not rank. Group ties instead of selecting
  // whichever label happened to be drawn first.
  const byCount = Map.groupBy(bars, row => row.count);
  const descending = [...byCount].sort(([a], [b]) => b - a)
    .map(([count, rows]) => ({ count, labels: rows.map(row => row.bar) }));
  return { descending, differences, percentFacts: requested(question) ? rates : [] };
}

// Preserve a unique subject across measure changes. History supplies a key,
// never the value, screen handle, session token or authority to display it.
export function focusFor(context, question, previous) {
  const keys = previous?.indicatedBars;
  if (keys?.length !== 1 || previous.dimension !== context.dimension) return;
  const q = question.toLowerCase();
  const refers = /\b(that|the same|that same) (year|one|sector|emirate|bar)\b|\b(show|point to|highlight) (me )?(it|that)\b/i.test(q);
  if (!refers || /\b(selected|selection|current|focus)\b/i.test(q)) return;
  const bar = context.bars.find(row => row.bar === keys[0]);
  if (!bar || context.bars.some(row => row !== bar && q.includes((row.area ?? row.bar).toLowerCase()))) return;
  return bar;
}

export function grounded(text, percentFacts, subject, descending = []) {
  // Treat an unverified percent as a reason to request a fresh answer.
  let copy = text.toLowerCase();
  // Catch a runner-up year inferred from time order instead of the chart.
  for (const hit of copy.matchAll(/\b(?:followed by|second[ -](?:highest|largest|most)(?: (?:was|in))?) (?:in )?((?:19|20)\d\d)\b/g)) {
    if (descending.length && !descending[1]?.labels.includes(hit[1])) return false;
  }
  for (const fact of percentFacts) copy = copy.replaceAll(fact.toLowerCase(), '');
  // A multiplier is also a relative claim. We only validate count gaps and
  // the exact supplied percentage sentences, never free-form multipliers.
  if (/\b(?:doub(?:le[sd]?|ling)|tripl(?:e[sd]?|ing)|twice|half|[0-9.]+[ -]?fold)\b|\d\s*(?:×|x\b|times\b)/i.test(copy)) return false;
  if (/%|٪|\d\s*percent\b/i.test(copy)) return false;
  if (subject && /^20\d\d$/.test(subject.bar)) {
    const numbers = text.match(/(?<![\p{L}\p{N}])\d+(?:,\d{3})*(?:\.\d+)?(?![\p{L}\p{N}])/gu) ?? [];
    if (!numbers.includes(subject.bar) || !numbers.some(n => n.replaceAll(',', '') === String(subject.count))) return false;
  }
  return true;
}
