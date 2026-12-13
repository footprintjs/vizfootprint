import { isDeepStrictEqual } from 'node:util';
import { applyDashboardUpdate } from 'vizfootprint-ui/screen';
import { screenVersion } from '../measurements.mjs';
import { unspecified } from '../geo/picture.mjs';

// Project only the visible, validated description. Re-read each measurement
// independently from the source, including on a same-revision question.
function visible(chart, state, context) {
  const { viewId, kind, title, marks, omitted, outline } = chart;
  const map = viewId === 'emirate-map' && context.mapped;
  const extra = viewId === 'extra' && context.comparison;
  const expected = map ? 'Higher education listings by emirate' : extra ? extra.title : context.title;
  const selected = map ? (state.selected === unspecified ? null : state.selected) : context.selection;
  const focus = { values: selected === null ? [] : [selected], exclude: false };
  if ((!map && !extra && viewId !== 'comparison') || kind !== (map ? 'map' : 'bar') ||
      title !== expected || omitted !== 0 || chart.unavailable || chart.partial ||
      marks !== (extra ? extra.bars.length : context.bars.length - (map ? 1 : 0)) ||
      !isDeepStrictEqual(outline, focus)) throw RangeError('Chart description mismatch');
  return { viewId, kind, title, marks, omitted, outline: focus };
}

// Layout comes from the host's panel and map controls, independently of
// the registry. A compact screen really can display just the primary bars.
function expectedViews(state, layout) {
  if (layout === 'extra' && state.extra) return ['comparison', 'extra'];
  if (layout === 'map' && state.tab === 'map') return ['comparison', 'emirate-map'];
  if (layout === 'compact' && (state.extra || state.tab === 'map')) return ['comparison'];
  if (state.tab !== 'map' && layout === (state.extra ? 'original' : 'base')) return ['comparison'];
  throw RangeError('Unexpected chart layout');
}

export function receiveScreen({ dashboard, state, question, layout = 'base' }, prior, context) {
  if (dashboard === undefined && prior?.screen === undefined) return; // measurements-only clients
  const snapshot = applyDashboardUpdate(prior?.screen?.snapshot, dashboard);
  if (!snapshot || snapshot.cursor !== state.cursor || snapshot.dataVersion !== screenVersion(state, layout)) {
    throw RangeError('Chart revision mismatch');
  }
  const charts = snapshot.charts.map(chart => visible(chart, state, context));
  if (!isDeepStrictEqual(charts.map(chart => chart.viewId), expectedViews(state, layout))) {
    throw RangeError('Unexpected chart set');
  }
  const { revision, cursor, dataVersion } = snapshot;
  const checked = { charts, omittedCharts: 0, revision, cursor, dataVersion };
  const delta = dashboard.kind === 'delta';
  const packet = delta ? { kind: 'delta', revision, cursor, base: dashboard.base,
    changed: dashboard.changed.map(({ index }) => ({ index, chart: charts[index] })) }
    : { kind: 'full', ...checked };
  const chain = delta ? prior.screen.chain.slice() : [];
  chain.push({ question, packet });
  // Equality witness only. No browser object, tool ID or old reading supplies a value.
  // A changed reading at fixed axes drops reuse until the next full picture.
  const bars = JSON.stringify(context.bars);
  const barBase = !delta || prior.screen.barBase === bars ? bars : undefined;
  return { snapshot: checked, chain, barBase };
}

// Place each packet alongside its own question. A stateless model needs to
// receive the retained base too. Never send a loose delta after compaction.
export function withHistory(history, screen) {
  if (!screen) return;
  const turns = history.filter(message => message.role === 'user');
  const prior = screen.chain.slice(0, -1);
  const offset = turns.length - prior.length;
  if (prior.some(({ question }, i) => turns[offset + i]?.content !== question)) {
    return { kind: 'full', ...screen.snapshot };
  }
  prior.forEach(({ question, packet }, i) => {
    turns[offset + i].content = JSON.stringify({ question, dashboard: packet });
  });
  return screen.chain.at(-1).packet;
}

// Stateless providers need the base in the very same request. Keep unchanged
// measurements with the retained full picture, and put selection, question-
// specific comparisons and newly authorized pointers only on the current turn.
export function promptScreen(history, screen, context) {
  const dashboard = withHistory(history, screen);
  const full = { dashboard, chart_context: context };
  if (dashboard?.kind !== 'delta' || !screen.barBase ||
      JSON.stringify(context.bars) !== screen.barBase) return full;

  const { bars, descending, ...rest } = context;
  const origin = screen.chain[0];
  const first = history.filter(m => m.role === 'user').at(1 - screen.chain.length);
  const columns = context.mapped ? ['bar', 'count', 'area'] : ['bar', 'count'];
  const measurements = {
    columns, rows: bars.map(bar => columns.map(field => bar[field])),
    descending: descending.map(group => group.labels),
  };
  const next = { dashboard, chart_context: { barsFromRevision: origin.packet.revision, ...rest } };
  const content = JSON.stringify({ question: origin.question, dashboard: origin.packet, measurements });
  const bytes = value => Buffer.byteLength(JSON.stringify(value));
  if (bytes(next) + Buffer.byteLength(content) >= bytes(full) + Buffer.byteLength(first.content)) return full;
  first.content = content;
  return next;
}
