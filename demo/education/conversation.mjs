import { answer } from './guide.mjs';
import { location, unspecified } from './geo/picture.mjs';

// A 428 means only the description base was lost. Repeat the screen read
// once, before any model call, while this same picture is still current.
export async function askTurn({ dashboard, retained, valid, ...options }) {
  let packet = dashboard.forTurn(retained);
  try {
    return { ...await askChart({ ...options, packet, valid }), packet };
  } catch (error) {
    if (error.message !== '428' || packet.kind !== 'delta' || !valid()) throw error;
    packet = dashboard.forTurn();
    return { ...await askChart({ ...options, packet, valid }), packet };
  }
}

export async function askChart({ port, state, question, last, shown, signal, live, packet, valid, layout }) {
  if (packet?.omittedCharts) throw Error('unavailable');
  const read = await port.call('chart_context', {});
  signal.throwIfAborted();
  if (valid && !valid()) throw Error('422');
  if (!read.ok || ![1, 2].includes(read.charts.length) || read.charts.some(chart => chart.omitted)) {
    throw Error('unavailable');
  }
  // Keep the independent measurement read and offline arithmetic on the original comparison.
  // When the map is shared, bind each located bar to its own native mark
  // in this same snapshot. Equal counts alone never identify an emirate.
  const [comparison, map] = read.charts;
  const marks = read.marks.filter(mark => mark.chart === comparison.chart);
  const targets = new Map(marks.map(mark => [mark.label, mark]));
  if (!marks.length || targets.size !== marks.length) throw Error('unavailable');
  if (map) {
    const regions = read.marks.filter(mark => mark.chart === map.chart);
    if (state.tab !== 'map' || regions.length !== marks.length - 1) throw Error('unavailable');
    for (const bar of marks) {
      const name = location(bar.label);
      if (name === unspecified) continue;
      const region = regions.find(mark => mark.label === name);
      if (!region || region.measure !== bar.measure || region.outline !== bar.outline) throw Error('unavailable');
      targets.set(bar.label, region);
    }
  }
  const bars = marks.map(({ label, measure, outline }) => ({ label, measure, selected: outline === 'selected' }));
  let reply;
  if (live) {
    const request = await fetch('/education/chat', {
      method: 'POST', signal, credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, state, bars, layout, dashboard: packet, previous: last?.next ?? null, shown }),
    });
    if (!request.ok) throw Error(String(request.status));
    reply = await request.json();
  } else {
    const same = last?.cursor === state.cursor;
    const result = answer(question, { ...read, charts: [comparison], marks }, state.tab === 'schools', same ? last.reference : null);
    const labels = result.pair?.map(mark => mark.label) ?? (result.mark ? [result.mark.label] : []);
    const point = labels.length && !/text only/i.test(question);
    reply = { text: result.text, reference: result.mark?.label, targets: point ? labels : [],
      calls: point ? ['chart_context', 'point_at_mark'] : ['chart_context'] };
  }
  if (!Array.isArray(reply.targets) || reply.targets.length > 2 || !reply.text?.trim()) throw Error('response');
  // Resolve only within the original screen read. Snapshot and mark IDs stay in this tab.
  const points = reply.targets.map(label => {
    const target = targets.get(label);
    if (!target) throw Error('response');
    return { snapshot: read.snapshot, mark: target.mark, region: target.chart === map?.chart ? target.label : undefined };
  });
  return { ...reply, points, bars };
}

const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
export async function point({ points, port, valid, landed }) {
  // Rendering/scrolling the conversation after a cue would retire its overlay.
  await frame();
  await frame();
  for (const [i, { region, ...args }] of points.entries()) {
    if (i) await new Promise(resolve => setTimeout(resolve, 1520));
    if (!valid()) return false;
    const result = await port.call('point_at_mark', args);
    if (!valid() || result?.ok !== true || result.display !== 'shown') return false;
    landed?.(i, region);
  }
  return true;
}
