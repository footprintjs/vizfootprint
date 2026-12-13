import { describe, expect, it, vi } from 'vitest';
import { createVizDashboardAssistant, createVizScreenTools } from './index.js';

const scatter = { kind: 'scatter', viewId: 'cloud', plotted: 43 };
const data = { revision: 1, charts: [scatter], omittedCharts: 0 };
const dashboard = { read: () => data, forTurn: () => data };

describe('a description-only dashboard', () => {
  it('keeps an authorized scatter selection without measurements, point guidance or a call path', async () => {
    const subject = { viewId: 'cloud', label: 'Blue' };
    const selection = { ...subject, rowCount: 7 };
    const onShown = vi.fn();
    let grant: string | null = 'visible';
    const app = createVizDashboardAssistant(dashboard, {
      charts: [], describeOnly: ['cloud'], focus: () => selection, revision: () => grant,
      linkFocus: true, onShown, pointBeforeAnswer: true, pairedPoints: true, pages: true,
    });
    const first = app.prepare();
    expect(first.packet).toEqual({ ...data, focus: { selection, lastDelivered: null } });
    expect(first.system).not.toMatch(/chart_context|point_at_mark|pointer|\bpoint\b/i);
    expect(first.tools).toEqual([]);
    expect(app.usable()).toEqual([]);
    expect(() => app.marks('cloud')).toThrow('Unknown view');
    expect(() => app.rebind('cloud')).toThrow('Unknown view');
    const fresh = app.prepare();
    fresh.acknowledge(subject);
    const measured = await app.prepareWithMeasurements(true);
    expect(measured.current()).toBe(true);
    expect(measured.system).toEqual(first.system);
    expect(measured.tools).toEqual([]);
    expect(measured.packet.focus).toEqual({ selection, lastDelivered: subject });
    expect(measured.measurements).toEqual({ ok: false, reason: 'unavailable' });
    expect(measured.leaders('c1').ok).toBe(false);
    for (const name of ['chart_context', 'point_at_mark'])
      expect(await measured.call(name)).toEqual({ ok: false, reason: 'unavailable' });
    expect(onShown).not.toHaveBeenCalled();
    grant = null;
    expect(measured.current()).toBe(false);
    expect(() => app.prepare()).toThrow('View unavailable');
    app.dispose();
  });

  it('requires explicit grants even when there are no readers', () => {
    const make = (describeOnly?: string[]) => createVizDashboardAssistant(dashboard, {
      charts: [], describeOnly, revision: () => 'r',
    });
    expect(() => make().prepare()).toThrow('View unavailable');
    expect(() => make(['other']).prepare()).toThrow('View unavailable');
    expect(() => createVizScreenTools({ charts: [], revision: () => 'r' })).toThrow('1 to 24');
  });
});

it('replaces description grants by value and drops the old scope on invalid input', () => {
  const app = createVizDashboardAssistant(dashboard, { charts: [], revision: () => 'r' });
  const permissions = ['cloud'];
  app.reconfigure({ describeOnly: permissions });
  permissions.length = 0;
  const first = app.prepare();
  app.reconfigure({ describeOnly: permissions });
  expect(first.current()).toBe(false);
  expect(() => app.prepare()).toThrow('View unavailable');
  app.reconfigure({ describeOnly: ['cloud'] });
  expect(() => app.reconfigure({ describeOnly: [''] })).toThrow('Invalid');
  expect(() => app.prepare()).toThrow('View unavailable');
  expect(() => app.reconfigure({ describeOnly: 'cloud' as unknown as string[] })).toThrow('Invalid');
  app.dispose();
});

it('discards an acknowledgement when permission changes during a description-only check', () => {
  let permitted: string | null = 'viewer';
  let withdraw = false;
  const app = createVizDashboardAssistant(dashboard, {
    charts: [], describeOnly: ['cloud'], revision: () => 'r',
    scope: () => {
      const grant = permitted;
      if (withdraw) permitted = null;
      return grant;
    },
  });
  const turn = app.prepare();
  turn.acknowledge();
  withdraw = true;
  expect(turn.current()).toBe(false);
  permitted = 'viewer';
  withdraw = false;
  expect(turn.current()).toBe(false);
  expect(app.prepare().current()).toBe(true);
  app.dispose();
});
