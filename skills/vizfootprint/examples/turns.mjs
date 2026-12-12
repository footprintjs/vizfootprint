// One instance per conversation and authorization epoch. Serialize user turns.
// retained must mean the next prompt actually contains the entire chain.
export function conversation(dashboard) {
  let previous, pending;
  return {
    prepare(retained = false) {
      const ticket = pending = {};
      const base = retained ? previous : undefined;
      previous = undefined;
      const snapshot = dashboard.read();
      const packet = dashboard.forTurn(base);
      return { packet, acknowledge() {
        if (pending !== ticket) return;
        previous = snapshot;
        pending = undefined;
      } };
    },
    reset() { pending = previous = undefined; },
  };
}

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
