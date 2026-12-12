// The receiver uses this for DASHBOARD descriptions, not bar measurement IDs.
export function applyUpdate(prior, packet) {
  if (packet.kind === 'full') return packet;
  if (!prior || prior.revision !== packet.base) throw Error('Need a full snapshot');
  const charts = prior.charts.slice();
  for (const { index, chart } of packet.changed) {
    const old = charts[index];
    if (!old || old.viewId !== chart.viewId || old.kind !== chart.kind) throw Error('Need a full snapshot');
    charts[index] = chart;
  }
  return { ...prior, charts, cursor: packet.cursor, revision: packet.revision };
}
