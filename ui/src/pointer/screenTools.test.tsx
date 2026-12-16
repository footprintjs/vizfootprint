// @vitest-environment jsdom
/**
 * Case                         | Before                        | With the two opt-in tools
 * Session write or hover        | A separate session tool       | Neither is available
 * Same text in two charts       | A host resolves the chart      | Each ID points at its mounted SVG
 * Bar height                    | Can disagree with row count   | Read the chart's aggregate
 * Stale data, grants or mount   | A label can still be found    | Refresh before pointing
 * Covered, absent or zero bar   | A read alone proves no cue    | No success without a visible mark
 * More than 24 bars or 4 KiB    | Host manages the prompt       | Refuse the whole read
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { VizBar } from '../charts/VizBar.js';
import { createVizScreenTools } from './index.js';

const chart = { viewId: 'v', field: 'category', title: 'Items by tier', unit: 'items' };
const other = { ...chart, viewId: 'w', title: 'Items by area' };
const data: {category: string; count: number; rowIds?: string[]}[] = [{ category: 'East', count: 15, rowIds: ['private'] }, { category: 'West', count: 0 }];
const open = () => 'private revision';
const tools = (revision: () => string | null = open, charts = [chart]) => createVizScreenTools({ charts, revision });
type Tools = ReturnType<typeof tools>;
const using: Tools[] = [];

function mount(port = tools(), rows = data) {
  using.push(port);
  const emit = vi.fn();
  const props = { viewId: 'v', screen: port.bar('v'), selected: 'West', onEmit: emit, data: rows };
  const view = render(<VizBar {...props} />);
  const svg = view.container.querySelector('svg')!;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 340 }) as DOMRect;
  document.elementFromPoint = () => svg;
  return { port, svg, ...view, props, emit };
}
afterEach(() => {
  cleanup();
  for (const port of using.splice(0)) port.dispose();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});
const read = async (port: Tools) => await port.call('chart_context') as {
  ok: boolean; snapshot: string; marks: {mark: string; label: string; measure: number}[];
};
async function ask(port: Tools, index = 0) {
  const { snapshot, marks } = await read(port);
  return { snapshot, mark: marks[index]!.mark };
}
const ring = () => document.querySelector<HTMLElement>('.vzf-pointer-highlight:not([hidden])');

describe('an opt-in guided point', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const guided = (revision = open, signal?: () => AbortSignal | undefined) =>
    createVizScreenTools({ charts: [chart], revision, glide: true, signal });
  const stage = () => document.querySelector<HTMLElement>('.vzf-pointer');
  const advance = (ms = 1000) => vi.advanceTimersByTimeAsync(ms);

  it('moves the native arrow before one ring across an identical repaint, without scrolling, pressing or selecting', async () => {
    const { port, emit, props, svg, rerender } = mount(guided());
    const scroll = svg.scrollIntoView = vi.fn();
    const args = await ask(port);
    const result = port.call('point_at_mark', args);
    await advance(200);
    expect(stage()!.dataset.pointer).toBe('moving');
    const at = stage()!.dataset.at;
    expect(at).toBeTruthy();
    expect(ring()).toBeNull();
    expect(await port.call('point_at_mark', args)).toEqual({ ok: false, reason: 'busy' });
    rerender(<VizBar {...props} data={data.map(d => ({ ...d }))} />);
    await advance(300);
    expect(stage()!.dataset.at).not.toBe(at);
    expect(ring()).toBeNull();
    await advance();
    expect(await result).toEqual({ ok: true, mark: args.mark, display: 'shown', action: 'point_only' });
    expect(ring()).toBeTruthy();
    expect(stage()!.querySelector('.vzf-pointer-arrow:not([hidden])')).toBeNull();
    expect(stage()!.dataset.presses).toBeUndefined();
    expect(emit).not.toHaveBeenCalled();
    expect(scroll).not.toHaveBeenCalled();
    rerender(<VizBar {...props} />);
    expect(stage()).toBeNull();
  });

  it.each([false, true])('can keep the cursor on the verified ring until retirement (reduce %s)', async reduced => {
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
    const { port, emit } = mount(createVizScreenTools({ charts: [chart], revision: open, glide: true, showCursor: true }));
    const pending = port.call('point_at_mark', await ask(port));
    await advance();
    expect(await pending).toMatchObject({ ok: true, display: 'shown' });
    const arrow = () => stage()?.querySelector('.vzf-pointer-arrow:not([hidden])');
    expect(arrow()).toBeTruthy();
    expect(stage()!.dataset.pointer).toBe('highlighted');
    expect(stage()!.dataset.at).toBeTruthy();
    expect(emit).not.toHaveBeenCalled();
    await advance(1500);
    expect(arrow()).toBeNull();
    expect(ring()).toBeNull();
  });

  it('keeps the immediate ring for reduced motion and removes it when the host ends the request', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }));
    const controller = new AbortController();
    const { port } = mount(guided(open, () => controller.signal));
    const result = port.call('point_at_mark', await ask(port));
    expect(ring()).toBeTruthy();
    expect(await result).toMatchObject({ ok: true, display: 'shown' });
    controller.abort();
    expect(stage()).toBeNull();
  });

  it.each(['scroll', 'resize', 'abort', 'dispose', 'remount', 'repaint', 'revision', 'cover', 'move'])('interrupts a flight on %s', async cause => {
    let grant = 'first';
    const controller = new AbortController();
    const { port, svg, props, rerender, unmount } = mount(guided(() => grant, () => controller.signal));
    const result = port.call('point_at_mark', await ask(port));
    await advance(220);
    expect(stage()!.dataset.pointer).toBe('moving');
    switch (cause) {
      case 'scroll': svg.dispatchEvent(new Event('scroll')); break;
      case 'resize': window.dispatchEvent(new Event('resize')); break;
      case 'abort': controller.abort(); break;
      case 'dispose': port.dispose(); break;
      case 'remount': unmount(); mount(port); break;
      case 'repaint': rerender(<VizBar {...props} selected="East" />); break;
      case 'revision': grant = 'second'; break;
      case 'cover': document.elementFromPoint = () => document.body; break;
      case 'move': svg.getBoundingClientRect = () => ({ left: 70, top: 0, width: 360, height: 340 }) as DOMRect; break;
    }
    if (!['revision', 'cover', 'move'].includes(cause)) expect(stage()).toBeNull();
    await advance();
    const reason = ['scroll', 'resize', 'abort'].includes(cause) ? 'stopped' : ['cover', 'move'].includes(cause) ? 'moved' : 'refresh_context';
    expect(await result).toEqual({ ok: false, reason });
    expect(stage()).toBeNull();
  });

  it('goes on, and keeps its ring, while something beside the chart scrolls', async () => {
    const { port } = mount(guided());
    const chat = document.body.appendChild(document.createElement('ol'));
    const result = port.call('point_at_mark', await ask(port));
    await advance(220);
    chat.dispatchEvent(new Event('scroll'));
    expect(stage()!.dataset.pointer).toBe('moving');
    await advance();
    expect(await result).toMatchObject({ ok: true, display: 'shown' });
    chat.dispatchEvent(new Event('scroll'));
    expect(ring()).toBeTruthy();
    document.dispatchEvent(new Event('scroll'));
    expect(stage()).toBeNull();
    chat.remove();
  });

  it('refuses a sibling whose input changed silently, even at the final hit test', async () => {
    const { port, svg } = mount(createVizScreenTools({ charts: [chart, other], revision: open, glide: true }));
    const sibling = { category: 'South', count: 6 };
    const second = render(<VizBar viewId="w" screen={port.bar('w')} data={[sibling]} />);
    second.container.querySelector('svg')!.getBoundingClientRect = svg.getBoundingClientRect;
    const result = port.call('point_at_mark', await ask(port));
    await advance(300);
    document.elementFromPoint = () => { sibling.count++; return svg; };
    await advance();
    expect(await result).toEqual({ ok: false, reason: 'refresh_context' });
    expect(stage()).toBeNull();
  });

  it('lets a fresh read and point take over before the old promise settles', async () => {
    const { port } = mount(guided());
    const old = port.call('point_at_mark', await ask(port));
    await advance(200);
    const next = await ask(port);
    const fresh = port.call('point_at_mark', next);
    expect(await old).toEqual({ ok: false, reason: 'refresh_context' });
    await advance();
    expect(await fresh).toMatchObject({ ok: true, mark: next.mark, display: 'shown' });
    expect(ring()).toBeTruthy();
  });

  it('does not start after abort, including a stop raised while measuring', async () => {
    const controller = new AbortController();
    const { port, svg } = mount(guided(open, () => controller.signal));
    const args = await ask(port);
    const bounds = svg.getBoundingClientRect;
    svg.getBoundingClientRect = () => { controller.abort(); return bounds(); };
    for (let i = 0; i < 2; i++) {
      expect(await port.call('point_at_mark', args)).toEqual({ ok: false, reason: 'stopped' });
      expect(stage()).toBeNull();
    }
  });

  it('retires a glide if permission cannot be rechecked', async () => {
    let allowed = true;
    const { port } = mount(guided(() => {
      if (!allowed) throw new Error('private');
      return 'yes';
    }));
    const result = port.call('point_at_mark', await ask(port));
    allowed = false;
    await advance();
    expect(await result).toEqual({ ok: false, reason: 'refresh_context' });
    expect(stage()).toBeNull();
  });

  it('cannot report a match if the grant briefly expired at the actual landing', async () => {
    let expired = false;
    const { port } = mount(guided(() => {
      if (!expired && ring()) {
        expired = true;
        return 'another viewer';
      }
      return 'initial viewer';
    }));
    const result = port.call('point_at_mark', await ask(port));
    await advance();
    expect(expired).toBe(true);
    expect(await result).toEqual({ ok: false, reason: 'refresh_context' });
    expect(stage()).toBeNull();
  });

  it('withholds success if the final grant read itself cleared the ring', async () => {
    const { port } = mount(tools(() => {
      if (ring()) window.dispatchEvent(new Event('resize'));
      return 'same viewer';
    }));
    expect(await port.call('point_at_mark', await ask(port))).toEqual({ ok: false, reason: 'stopped' });
    expect(stage()).toBeNull();
  });

  it('contains an error in the host cancellation hook and releases the port', async () => {
    const { port } = mount(guided(open, () => { throw new Error('private'); }));
    expect(await port.call('point_at_mark', await ask(port))).toEqual({ ok: false, reason: 'unavailable' });
    expect((await read(port)).ok).toBe(true);
  });
});

describe('a host shares only the aggregates its charts draw', () => {
  it('describes two portable calls and leaves selection, labels and rows with their owners', async () => {
    const { port, emit, container } = mount();
    const before = container.innerHTML;
    const menu = port.tools();
    expect(menu.map(t => t.name)).toEqual(['chart_context', 'point_at_mark']);
    menu[1]!.inputSchema.required = [];
    expect(port.tools()[1]!.inputSchema.required).toEqual(['snapshot', 'mark']);
    const result = await read(port);
    expect(result).toMatchObject({
      ok: true, charts: [{ title: chart.title, unit: chart.unit, omitted: 0 }],
      marks: [{ label: 'East', measure: 15, outline: 'none' }, { label: 'West', measure: 0, outline: 'selected' }],
    });
    expect(JSON.stringify(result)).not.toContain('private');
    const { mark } = result.marks[0]!;
    result.marks[0]!.label = 'West';
    expect(await port.call('point_at_mark', { mark, snapshot: result.snapshot })).toEqual({ ok: true, mark, display: 'shown', action: 'point_only' });
    expect(ring()).toBeTruthy();
    expect(document.querySelector('.vzf-pointer-note')!.textContent).toContain('East');
    expect(container.innerHTML).toBe(before);
    expect(emit).not.toHaveBeenCalled();
    port.dispose();
    expect(ring()).toBeNull();
    expect(await port.call('chart_context')).toEqual({ ok: false, reason: 'closed' });
  });

  it('binds the same label to its own chart, even without any host selector', async () => {
    const { port, container } = mount(tools(open, [chart, other]));
    const second = render(<VizBar viewId="w" screen={port.bar('w')} data={data} />);
    const svg = second.container.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({ top: 0, left: 400, width: 360, height: 340 }) as DOMRect;
    document.elementFromPoint = x => x > 400 ? svg : container.querySelector('svg');
    const { snapshot, marks } = await read(port);
    expect(marks).toMatchObject([{ chart: 'c1' }, { chart: 'c1' }, { chart: 'c2' }, { chart: 'c2' }]);
    expect(await port.call('point_at_mark', { snapshot, mark: marks[2]!.mark })).toMatchObject({ ok: true });
    expect(ring()!.style.transform).toMatch(/translate\(4\d\d/);
  });
});

describe('the two-tool boundary', () => {
  it('requires bounded, named, distinct registrations', () => {
    for (const charts of [[], Array(25).fill(chart), [chart, chart], [{ ...chart, field: '' }]]) {
      expect(() => tools(open, charts)).toThrow();
    }
    expect(() => tools().bar('missing')).toThrow('Unknown view');
  });

  it('accepts only the stated data properties and never dispatches', async () => {
    const { port } = mount();
    const accessor = vi.fn();
    const args = await ask(port);
    for (const bad of [null, 'oops', [], Object.create(args), { mark: args.mark }, { ...args, selector: 'svg' },
      { mark: '', snapshot: 'x' }, { mark: 1, snapshot: 'x' }, { mark: args.mark, view: 'x' },
      Object.defineProperty({ snapshot: args.snapshot }, 'mark', { get: accessor })]) {
      expect(await port.call('point_at_mark', bad)).toEqual({ ok: false, reason: 'bad_arguments' });
    }
    expect(accessor).not.toHaveBeenCalled();
    expect(await port.call('viz.dispatch', {})).toMatchObject({ ok: false });
    expect(await port.call('chart_context', { rows: true })).toMatchObject({ ok: false });
    expect(await port.call('point_at_mark', { ...args, mark: 'East' })).toMatchObject({ reason: 'unknown_mark' });
    expect(await port.call('point_at_mark', Object.assign(Object.create(null), args))).toMatchObject({ ok: true });
  });

  it('does not partially answer when a chart is absent, misbound, ambiguous, hidden or unmeasured', async () => {
    const port = tools();
    const refused = async () => expect(await read(port)).toEqual({ ok: false, reason: 'unavailable' });
    await refused();
    const { svg, rerender, props } = mount(port);
    const duplicate = render(<VizBar {...props} />);
    await refused();
    duplicate.unmount();
    expect((await read(port)).ok).toBe(true);
    svg.checkVisibility = () => false;
    await refused();
    svg.checkVisibility = () => true;
    svg.getBoundingClientRect = () => ({ width: 0, height: 120 }) as DOMRect;
    await refused();
    svg.getBoundingClientRect = () => ({ width: 100, height: 0 }) as DOMRect;
    await refused();
    rerender(<VizBar {...props} field="other" />);
    await refused();
    rerender(<VizBar {...props} viewId="other" />);
    await refused();
    rerender(<VizBar {...props} width={15} />);
    await refused();
  });

  it('withholds a whole answer for duplicate categories or missing screen ownership', async () => {
    const { port, container } = mount(tools(), [data[0]!, data[0]!]);
    expect(await read(port)).toMatchObject({ ok: false, reason: 'ambiguous' });
    container.remove();
    expect(await read(port)).toMatchObject({ ok: false, reason: 'unavailable' });
  });

  it('bounds full UTF-8 replies, including title, unit and labels, without cutting data', async () => {
    const cases = [
      { chart, label: '語'.repeat(1400) },
      { chart, label: 'z'.repeat(4097) },
      { chart: { ...chart, title: 'z'.repeat(4097) }, label: 'OK' },
      { chart: { ...chart, unit: 'z'.repeat(4097) }, label: 'OK' },
    ];
    for (const item of cases) {
      const { port } = mount(tools(open, [item.chart]), [{ category: item.label, count: 1 }]);
      expect(await read(port)).toEqual({ ok: false, reason: 'context_too_large' });
    }
  });

  it('admits 24 marks at once and refuses the 25th across charts', async () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ category: 'A' + i, count: 1 }));
    const { port } = mount(tools(open, [chart, other]), rows);
    const props = { viewId: 'w', screen: port.bar('w'), data: rows };
    const view = render(<VizBar {...props} />);
    view.container.querySelector('svg')!.getBoundingClientRect = () => ({ width: 100, height: 100 }) as DOMRect;
    expect((await read(port)).marks).toHaveLength(24);
    view.rerender(<VizBar {...props} data={[...rows, data[0]!]} />);
    expect(await read(port)).toEqual({ ok: false, reason: 'context_too_large' });
  });
});

describe('the read and the point belong to the same picture', () => {
  it('refuses stale or foreign IDs and clears a prior ring', async () => {
    const { port } = mount();
    const first = await ask(port);
    const second = await ask(port);
    expect(await port.call('point_at_mark', first)).toMatchObject({ reason: 'refresh_context' });
    expect(await port.call('point_at_mark', { ...second, mark: first.mark })).toMatchObject({ reason: 'unknown_mark' });
    expect(await port.call('point_at_mark', second)).toMatchObject({ ok: true });
    expect(ring()).not.toBeNull();
    expect(await port.call('point_at_mark', first)).toMatchObject({ ok: false });
    expect(ring()).toBeNull();
    const twin = mount();
    await ask(twin.port);
    expect(await twin.port.call('point_at_mark', second)).toMatchObject({ reason: 'refresh_context' });
  });

  it('does not let an unchanged label hide a change of data, selection, authorization, mount or field', async () => {
    let grant: string | null = 'a';
    const { port, props, rerender, unmount } = mount(tools(() => grant));
    const point = (args: unknown) => port.call('point_at_mark', args);
    const first = await ask(port);
    rerender(<VizBar {...props} />);
    expect(await point(first)).toMatchObject({ ok: true });
    rerender(<VizBar {...props} selected="East" />);
    expect(ring()).toBeNull();
    expect(await point(first)).toMatchObject({ reason: 'refresh_context' });
    const second = await ask(port);
    rerender(<VizBar {...props} selected="East" data={[{ category: 'East', count: 5 }, data[1]!]} />);
    expect(await point(second)).toMatchObject({ reason: 'refresh_context' });
    const third = await ask(port);
    grant = 'b';
    expect(await point(third)).toMatchObject({ reason: 'refresh_context' });
    const fourth = await ask(port);
    rerender(<VizBar {...props} field="new" />);
    expect(await point(fourth)).toMatchObject({ reason: 'refresh_context' });
    rerender(<VizBar {...props} />);
    const fifth = await ask(port);
    unmount();
    mount(port);
    expect(await point(fifth)).toMatchObject({ reason: 'refresh_context' });
    grant = null;
    expect((await read(port)).ok).toBe(false);
  });

  it('never points at the transparent button of a zero or collapsed bar, or through a cover', async () => {
    const { port, svg, props, rerender } = mount();
    const scroll = svg.scrollIntoView = vi.fn();
    expect(await port.call('point_at_mark', await ask(port, 1))).toMatchObject({ reason: 'no-place' });
    rerender(<VizBar {...props} data={[data[0]!, { category: 'West', count: Number.MIN_VALUE }]} />);
    expect(await port.call('point_at_mark', await ask(port, 1))).toMatchObject({ reason: 'no-place' });
    document.elementFromPoint = () => document.body;
    expect(await port.call('point_at_mark', await ask(port))).toEqual({ ok: false, reason: 'not-seen' });
    expect(scroll).not.toHaveBeenCalled();
    expect(ring()).toBeNull();
  });

  it('checks the grant again on publication and on the last hit test', async () => {
    let grant = 'good';
    const { port, svg } = mount(tools(() => grant));
    const before = svg.getBoundingClientRect;
    svg.getBoundingClientRect = () => { grant = 'bad'; return before(); };
    expect(await read(port)).toMatchObject({ ok: false });
    svg.getBoundingClientRect = before;
    grant = 'good';
    const args = await ask(port);
    document.elementFromPoint = () => { grant = 'bad'; return svg; };
    expect(await port.call('point_at_mark', args)).toMatchObject({ reason: 'refresh_context' });
    expect(ring()).toBeNull();
  });

  it('a grant that retires during measurement or a binding change during publication refuses', async () => {
    let grant = 'good';
    const { port, svg } = mount(tools(() => grant));
    const args = await ask(port);
    const before = svg.getBoundingClientRect;
    svg.getBoundingClientRect = () => { grant = 'bad'; return before(); };
    expect(await port.call('point_at_mark', args)).toMatchObject({ reason: 'refresh_context' });
    let calls = 0;
    const other = tools(() => {
      if (++calls === 2) other.dispose();
      return 'allowed';
    });
    mount(other);
    expect(await read(other)).toMatchObject({ ok: false });
  });

  it('handles host errors and reentrant requests without losing the next valid read', async () => {
    let nested: Promise<unknown> | undefined;
    const port = tools(() => {
      if (!nested) {
        nested = port.call('chart_context');
        throw new Error('private detail');
      }
      return 'ok';
    });
    mount(port);
    expect(await read(port)).toEqual({ ok: false, reason: 'unavailable' });
    expect(await nested).toEqual({ ok: false, reason: 'busy' });
    expect((await read(port)).ok).toBe(true);
  });
});
