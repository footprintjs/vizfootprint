import { answer } from './guide.mjs';

export async function askChart({ port, state, question, last, signal, live }) {
  const read = await port.call('chart_context', {});
  signal.throwIfAborted();
  if (!read.ok || read.charts.length !== 1 || read.charts[0].omitted || !read.marks.length) {
    throw Error('unavailable');
  }
  const bars = read.marks.map(({ label, measure, outline }) => ({ label, measure, selected: outline === 'selected' }));
  let reply;
  if (live) {
    const request = await fetch('/education/chat', {
      method: 'POST', signal, credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, state, bars, previous: last?.next ?? null }),
    });
    if (!request.ok) throw Error(String(request.status));
    reply = await request.json();
  } else {
    const same = last?.cursor === state.cursor;
    const result = answer(question, read, state.tab === 'schools', same ? last.reference : null);
    const point = result.mark && !/text only/i.test(question);
    reply = { text: result.text, reference: result.mark?.label, targets: point ? [result.mark.label] : [],
      calls: point ? ['chart_context', 'point_at_mark'] : ['chart_context'] };
  }
  if (!Array.isArray(reply.targets) || reply.targets.length > 2 || !reply.text?.trim()) throw Error('response');
  // Resolve only within the original screen read. Snapshot and mark IDs stay in this tab.
  const points = reply.targets.map(label => {
    const matches = read.marks.filter(m => m.label === label);
    if (matches.length !== 1) throw Error('response');
    return { snapshot: read.snapshot, mark: matches[0].mark };
  });
  return { ...reply, points, bars };
}

const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
export async function point({ points, port, valid, landed }) {
  // Rendering/scrolling the conversation after a cue would retire its overlay.
  await frame();
  await frame();
  for (const [i, args] of points.entries()) {
    if (i) await new Promise(resolve => setTimeout(resolve, 1520));
    if (!valid()) return false;
    const result = await port.call('point_at_mark', args);
    if (!valid() || !result.ok || result.display !== 'shown') return false;
    landed?.(i);
  }
  return true;
}
