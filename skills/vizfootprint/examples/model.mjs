// Deterministic test double. Only supports the questions in the demo.
// The model receives a description. Actual measurements come from the tool.
export const show = 'Show me that bar.';
export const change = 'Which bar did I choose?';
export const start = 'Which queue has the longer wait?';

export function scripted({ question, results, history }) {
  if (!results.length) return { id: 'read', name: 'chart_context', args: {} };
  const read = results[0].result;
  if (!read.ok) return { answer: 'I could not read the current picture.' };
  const selected = read.marks.filter(m => m.outline === 'selected');
  const first = read.charts.find(c => c.title === 'Wait by queue');
  const queue = read.marks.filter(m => m.chart === first?.chart);
  if (question === start && queue.length === 2 && !first.omitted && queue[0].measure !== queue[1].measure) {
    const [high, low] = queue.toSorted((a, b) => b.measure - a.measure);
    return { answer: high.label + ' takes ' + high.measure + ' ms. ' + low.label + ' takes ' + low.measure + ' ms.' };
  }
  if (selected.length !== 1) return { answer: 'Select a single bar first.' };
  const mark = selected[0];
  const chart = read.charts.find(c => c.chart === mark.chart);
  const value = mark.label + ' at ' + mark.measure + ' ' + chart.unit;
  if (question === change) return { answer: 'You chose ' + value + '.' };
  if (question === show && history.length) {
    if (!results[1]) return { id: 'point', name: 'point_at_mark', args: { snapshot: read.snapshot, mark: mark.mark } };
    const point = results[1].result;
    return { answer: point.ok && point.display === 'shown' ? 'I pointed to ' + value + '.' : 'I could not show that bar.' };
  }
  return { answer: 'Choose a question from this example.' };
}
