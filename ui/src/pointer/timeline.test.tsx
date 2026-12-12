// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { VizLine } from '../charts/VizLine.js';
import { locatePort } from '../contract/locate.js';
import { lineMarks } from '../contract/marks/line.js';
import { handFrames, recordingStage, runFrames } from './fakes.coverage.helpers.js';
import { createPointer, createVizChartActions, createVizScreenTools } from './index.js';

afterEach(() => {
  cleanup();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

const viewId = 'timeline~lines';
const field = 'timestamp';
const encodings = { x: field, y: 'value' };
const start = Date.parse('2026-01-05T23:15:46.000Z');

it.each(['ISO', 'epoch seconds', 'rows replaced'])('brushes the observed time buckets on a real dated or numeric line: %s', async mode => {
  // An irregular series crosses midnight. Derive the two bounds from the
  // observed rows, never from the tick spacing or the chart's domain.
  const rows = [0, 1, 4, 6].map((hours, i) => {
    const time = start + hours * 3_600_000;
    return { id: String(i), timestamp: mode === 'epoch seconds' ? time / 1000 : new Date(time).toISOString(), value: i + 5 };
  });
  const session = buildDashboard({
    meta: { title: 'Service time' },
    data: { samples: { key: 'id', rows } },
    actors: { timeline: { actor: 'user' } },
    encodings: [{ viewId: 'timeline', chartKind: 'line', channels: ['x', 'y'], layers: [
      { layerId: 'lines', table: 'samples', chartKind: 'line', channels: ['x', 'y'], initial: encodings },
    ] }],
  }).createSession();
  const locate = locatePort();
  let revision = 'current';
  const screen = createVizScreenTools({ charts: [{ viewId, field, title: 'Service time', unit: 'ms' }], revision: () => revision });
  const data = lineMarks({ rows, encodings, idField: 'id' }).marks;
  const chart = render(<div id="timeline">
    <VizLine viewId={viewId} locate={locate} data={data} dateField={field} valueField="value"
      width={800} height={240} screen={screen.marks(viewId)} formatDate={iso => iso} onEmit={vi.fn()} />
  </div>);
  // jsdom supplies no geometry. Use the SVG's own units for screen pixels.
  const svg = chart.container.querySelector('svg')!;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 240 }) as DOMRect;
  document.elementFromPoint = () => svg;
  const dots = svg.querySelectorAll('circle.vzf-line-dot');
  const x = (i: number) => Number(dots[i]!.getAttribute('cx'));
  for (const dot of dots) dot.getBoundingClientRect = () => ({ width: 7, height: 7 }) as DOMRect;
  expect(await screen.call('chart_context')).toMatchObject({
    ok: true, marks: rows.map(row => ({ label: String(row.timestamp), measure: row.value })),
  });

  const frames = handFrames();
  const stage = recordingStage();
  const bands: number[] = [];
  const pointer = createPointer({
    frames, reducedMotion: () => false, speed: () => 'fast',
    stage: { ...stage, band(box) {
      if (box && box.width > 0) {
        bands.push(box.width);
        // Same scale and cursor, new host snapshot after the viewer agreed.
        if (mode === 'rows replaced') revision = 'replacement';
      }
      stage.band(box);
    } },
  });
  const ask = vi.fn(async () => ({ approval: { by: 'user' as const } }));
  const actions = createVizChartActions(vizAsTools(session), {
    pointer, ask, revision: () => revision, signal: new AbortController().signal,
    views: id => id === viewId ? { locate, element: '#timeline', shows: encodings } : undefined,
  });
  const lo = rows[1]!.timestamp, hi = rows[2]!.timestamp;
  const range = [lo, hi] as [number, number] | [string, string];
  const offer = await actions.offer({ kind: 'brush', viewId, field, range, intent: 'Compare the two buckets' });
  if (!offer.ok) throw Error(offer.reason);
  const performing = actions.perform(offer.ticket);
  await runFrames(frames, 20);
  const answer = await performing;
  expect(ask).toHaveBeenCalledTimes(1);
  expect(bands.length).toBeGreaterThan(1);
  expect(bands.at(-1)).toBeCloseTo(x(2) - x(1));
  if (mode === 'rows replaced') {
    expect(answer).toMatchObject({ ok: false, shown: { status: 'moved' } });
    expect(stage.drawn.pressed).toBeNull();
    expect(session.cursor()).toBeNull();
  } else {
    expect(stage.drawn.pressed?.x).toBeCloseTo(x(2));
    expect(answer).toMatchObject({ ok: true, shown: { status: 'pressed' }, commit: {
      viewId, field, kind: 'interval', value: range, approval: { by: 'user' },
    } });
    expect(session.log.records).toHaveLength(1);
  }
  screen.dispose();
});
