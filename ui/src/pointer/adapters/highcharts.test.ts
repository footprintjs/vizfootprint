// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { MarkFrame, MarkScreen } from '../../contract/locate.js';
import { attachHighcharts } from './highcharts.js';

function example(changed?: () => void, marks?: 'points') {
  const container = document.createElement('div');
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  container.append(element);
  const point = {
    category: 'East' as string | number, x: 3, y: 17 as number | null, visible: true, selected: false,
    graphic: { element } as { element: Element } | undefined, options: { secret: 'do not share' },
  };
  const axis = { getExtremes: () => ({ min: 0, max: 50 }) };
  const bars = { type: 'column', xAxis: axis, yAxis: axis, visible: true, points: [point] };
  const chart = { container, series: [bars] };
  const events = new Map<string, () => void>();
  const detach = vi.fn();
  let read!: () => MarkFrame | undefined;
  const screen: MarkScreen = { changed, attach(fn) { read = fn; return detach; } };
  const stop = attachHighcharts(screen, chart, (target, name, fn) => {
    expect(target).toBe(chart);
    events.set(name, fn);
    return () => events.delete(name);
  }, marks && { marks });
  return { chart, bars, point, read, stop, detach, events, redraw: () => events.get('render')!() };
}

describe('Highcharts SVG binding', () => {
  it.each(['line', 'scatter'])('requires opt-in and follows the individual %s graphics through redraw', type => {
    const { bars, point, read, redraw } = example(undefined, 'points');
    expect(read()?.marks).toBe('unsupported'); // The opt-in is scoped to point plots.
    bars.type = type;
    const written = type === 'scatter' ? { plain: true } : {}; // a scatter's y is a place on its axis, a line's an amount
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    bars.points.push({ ...point, category: 3.125, x: 3.125, selected: true, graphic: { element: dot } });
    redraw();
    expect(read()?.marks).toEqual([
      { key: type + ':3', label: 'East', measure: 17, element: point.graphic!.element, outline: 'none', ...written },
      { key: type + ':3.125', label: '3.125', measure: 17, element: dot, outline: 'selected', ...written },
    ]);
    const replacement = dot.cloneNode() as Element;
    point.graphic = { element: replacement };
    expect(read()).toBeUndefined();
    redraw();
    const next = read()!.marks;
    if (typeof next === 'string') throw new Error(next);
    expect(next[0]!.element).toBe(replacement);
    point.y = 19;
    expect(read()).toBeUndefined();
    redraw();
    expect(read()?.marks[0]).toMatchObject({ measure: 19 });
  });

  it('refuses missing or non-marker graphics and numeric categories different from x', () => {
    const { bars, point, read, redraw } = example(undefined, 'points');
    bars.type = 'line';
    point.category = 42;
    redraw();
    expect(read()?.marks).toBe('unsupported');
    point.category = 'East';
    for (const element of [
      document.createElement('circle'), document.createElementNS('http://www.w3.org/2000/svg', 'g'), undefined,
    ]) {
      point.graphic = element && { element };
      redraw();
      expect(read()?.marks).toBe('unsupported');
    }
  });

  it('reads one exact graphic and its painted category, ignores raw options and counts omitted points', () => {
    const changed = vi.fn();
    const { chart, point, bars, read, redraw } = example(changed);
    const mark = { key: '3', label: 'East', measure: 17, outline: 'none', element: point.graphic!.element };
    expect(read()).toEqual({ element: chart.container, marks: [mark], omitted: 0 });
    bars.type = 'bar';
    bars.points.push({ ...point, y: null }, { ...point, visible: false });
    expect(read()).toBeUndefined();
    redraw();
    expect(changed).toHaveBeenCalledTimes(1);
    point.selected = true;
    expect(read()).toEqual({ element: chart.container, marks: [{ ...mark, outline: 'selected' }], omitted: 2 });
  });

  it('refuses pending updates even if the DOM node is reused, and follows replacement on render', () => {
    const { chart, point, bars, read, redraw } = example();
    for (const update of [
      () => point.y = 23, () => point.category = 'South', () => point.x++,
      () => point.graphic = { element: document.createElementNS('http://www.w3.org/2000/svg', 'rect') },
      () => chart.container = document.createElement('div'),
      () => bars.points.push({ ...point, x: 4, category: 'West' }),
    ]) {
      update();
      expect(read()).toBeUndefined();
      redraw();
      expect(read()).toBeDefined();
    }
    expect(read()?.marks).toContainEqual({ key: '4', label: 'South', measure: 23, outline: 'none', element: point.graphic!.element });
    bars.visible = false;
    expect(read()).toBeUndefined();
    redraw();
    expect(read()).toBeUndefined();
    bars.visible = true;
    redraw();
    expect(read()).toBeDefined();
  });

  it('excludes clipped points in a zoomed plot even when Highcharts retains their SVG graphics', () => {
    const { bars, point, read, redraw } = example();
    bars.xAxis = { getExtremes: () => ({ min: 2, max: 4 }) };
    bars.yAxis = { getExtremes: () => ({ min: 10, max: 20 }) };
    bars.points.push({ ...point, x: 1 }, { ...point, x: 5 }, { ...point, y: 9 }, { ...point, y: 21 });
    redraw();
    expect(read()).toMatchObject({ omitted: 4, marks: [{ key: '3', label: 'East' }] });
  });

  it('bounds work before visiting points', () => {
    const { bars, read, redraw } = example();
    bars.points.length = 513;
    redraw();
    expect(read()?.marks).toBe('context_too_large');
  });

  it('rejects unsupported chart shapes and missing graphics without a coordinate fallback', () => {
    const { chart, bars, point, read, redraw } = example();
    for (const unsupported of [
      () => point.graphic = undefined,
      () => { point.graphic = { element: document.createElement('div') }; point.category = 42; },
      () => { point.category = 'A'; point.x = NaN; },
      () => { point.x = 0; point.y = Infinity; },
      () => { point.y = 1; bars.type = 'line'; },
      () => { bars.type = 'bar'; chart.series.push(bars); },
      () => chart.series.length = 0,
    ]) {
      unsupported();
      expect(read()).toBeUndefined();
      redraw();
      expect(read()).toEqual({ element: chart.container, marks: 'unsupported', omitted: 0 });
      chart.series = [bars];
      bars.type = 'column';
      point.graphic = { element: document.createElement('div') };
      Object.assign(point, { x: 1, y: 2, category: 'A' });
      redraw();
    }
  });

  it.each(['destroy', 'stop'])('unbinds both listeners and retires the reader on %s', why => {
    const { stop, events, read, detach } = example();
    if (why === 'destroy') events.get('destroy')!();
    stop();
    expect(events.size).toBe(0);
    expect(detach).toHaveBeenCalledTimes(1);
    expect(read()).toBeUndefined();
  });
});
