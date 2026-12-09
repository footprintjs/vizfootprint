/**
 * WHAT A TOOL SHOWS THAT IS NOT ONE DISPATCH — `onScreen` playing a prepared call's `shows`.
 *
 * | case                                                      | drawn                                   | lands                    |
 * |-----------------------------------------------------------|-----------------------------------------|--------------------------|
 * | each kind: a step, a move to a commit, a look, an act      | each at its own place, in order         | once, at the last item   |
 * | an item before the last has no place                      | skipped; the next one is pointed at     | yes                      |
 * | the last item has no place                                | nothing for it                          | as an act with no place  |
 * | the host stops the call while an earlier item is pointed at | as the pointer does                   | NO: `NOT_LANDED`         |
 * | another play overtakes an earlier item                    | as the pointer does                     | NO: `NOT_LANDED`         |
 * | the host stops the call while an earlier item is revealed | nothing more                            | NO: `NOT_LANDED`         |
 * | `reveal` given                                            | a look's view; the view a focus note brings to the front; nothing for a step or another note | |
 * | `hover` given                                             | called with a look's row ids; `null` when a later look has none, or the pointing ends; never otherwise | |
 * | a real `viz.step`, `viz.clear_all`, `viz.hover` call       | as above                                | as the plain port lands it |
 */
import { describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools, type DashboardDef, type VizPrepare, type VizPrepared, type VizShowing, type VizToolResult, type VizToolsPort } from 'vizfootprint/agent';
import type { DispatchAction } from 'vizfootprint/session';
import { locatePort, type ScreenBox } from '../contract/locate.js';
import { handFrames, recordingStage, runFrames, scriptedWhere, type HandFrames } from './fakes.coverage.helpers.js';
import { said } from './words.js';
import { createPointer, onScreen, placementOf, type OnScreenOptions, type Placement, type Pointer, type Spot, type ViewOnScreen } from './index.js';

type Port = VizToolsPort & VizPrepare;

const ROWS = Array.from({ length: 12 }, (_, i) => ({ id: `d${i}`, category: ['A', 'B', 'C'][i % 3]!, price: 50 + 3 * i, rating: 1 + i / 10 }));
const DEF: DashboardDef = {
  meta: { title: 'shop' },
  data: { data: { rows: ROWS, key: 'id' } },
  actors: { scatter: { actor: 'user', label: 'Price × rating' }, bar: { actor: 'user', label: 'Category' } },
  encodings: [
    { viewId: 'scatter', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'price', y: 'rating' } },
    { viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } },
  ],
};

const VIEWS: Readonly<Record<string, ViewOnScreen>> = {
  scatter: { locate: locatePort(), element: '#scatter', shows: { x: 'price', y: 'rating' } },
  bar: { locate: locatePort(), element: '#bar', shows: { x: 'category' }, bands: ['x'] },
};
const views = (id: string): ViewOnScreen | undefined => VIEWS[id];

const BOX: ScreenBox = { left: 30, top: 30, width: 20, height: 20 };
const FOUND: Spot = { found: true, box: BOX, from: { x: 40, y: 40 }, to: { x: 40, y: 40 } };

const cause = { requestedBy: { actor: 'agent' }, computedBy: { actor: 'agent' } } as unknown as DispatchAction['cause'];
const act = (body: Record<string, unknown>): DispatchAction => ({ ...body, cause }) as unknown as DispatchAction;

const STEP_BACK: VizShowing = { kind: 'step', to: 'c1', direction: 'back' };
const STEP_FORWARD: VizShowing = { kind: 'step', to: 'c3', direction: 'forward' };
const SEEK: VizShowing = { kind: 'step', to: 'c9', direction: 'to' };
const LOOK: VizShowing = { kind: 'look', viewId: 'bar', field: 'category', value: 'B' };
const LOOK_ROWS: VizShowing = { kind: 'look', viewId: 'scatter', field: 'price', value: 56, rows: { table: 'data', ids: ['d2'] } };
const LOOK_NOWHERE: VizShowing = { kind: 'look', viewId: 'nowhere', field: 'category', value: 'B' };
const CLEAR_BAR: VizShowing = { kind: 'act', act: act({ verb: 'select', viewId: 'bar', field: 'category', value: null }) };
const BOOKMARK: VizShowing = { kind: 'act', act: act({ verb: 'bookmark', label: 'here' }) };
const PRESET: VizShowing = { kind: 'act', act: act({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'focus' }) };
const FOCUS: VizShowing = { kind: 'act', act: act({ verb: 'navigate', viewId: 'layout:dashboard', field: 'focus', value: 'bar' }) };
const FOCUS_ODD: VizShowing = { kind: 'act', act: act({ verb: 'navigate', viewId: 'layout:dashboard', field: 'focus', value: 3 }) };

/** The place a shown item is drawn at, as `placementOf` answers it. */
const at = (item: VizShowing): Placement => {
  const recorded = item.kind === 'act' ? item.act : item.kind === 'look' ? { look: { viewId: item.viewId, field: item.field, value: item.value } } : item.direction === 'to' ? { seek: item.to } : { step: item.direction };
  const answer = placementOf(recorded, views);
  if (!answer.placed) throw new Error('expected a placement');
  return answer.placement;
};

/** A port whose one tool, `viz.show`, is ready and shows what it is handed; its land is logged and answers `{ ok: true }`. */
function handPort(log: string[], shows: () => readonly VizShowing[] | undefined, tool = 'show'): Port {
  const prepare = async (): Promise<VizPrepared> => {
    const items = shows();
    return { status: 'ready', tool, ...(items !== undefined ? { shows: items } : {}), land: async () => (log.push(`land ${tool}`), { ok: true }) } as VizPrepared;
  };
  return {
    tools: () => [],
    prepare,
    call: async () => ({ ok: true }),
  } as unknown as Port;
}

interface Rig {
  readonly log: string[];
  readonly port: Port;
  readonly frames: HandFrames;
  readonly pointer: Pointer;
}

function rig(inner: (log: string[]) => Port, options: Partial<Omit<OnScreenOptions, 'pointer' | 'views'>> & { readonly glide?: boolean; readonly where?: (ask: 'first' | 'again', placement: Placement) => Spot } = {}): Rig {
  const log: string[] = [];
  const frames = handFrames();
  const pointer = createPointer({
    stage: recordingStage(log),
    where: scriptedWhere(log, options.where ?? (() => FOUND)),
    frames: options.glide === true ? frames : null,
    reducedMotion: () => false,
    start: { x: 0, y: 0 },
  });
  const { glide: _glide, where: _where, ...rest } = options;
  return { log, port: onScreen(inner(log), { pointer, views, ...rest }), frames, pointer };
}

/** Turn frames until `promise` settles. */
async function settled<T>(frames: HandFrames, promise: Promise<T>): Promise<T> {
  let done = false;
  void promise.then(() => (done = true), () => (done = true));
  for (let i = 0; i < 80 && !done; i++) {
    await runFrames(frames);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return promise;
}

const asked = (log: readonly string[]): number => log.filter((line) => line === 'where first').length;

describe('each kind, in order, and one land', () => {
  it('a step back, a step forward, a move to a commit, a look and an act: each is placed in order, and the call lands once, after the last', async () => {
    const shows = [STEP_BACK, STEP_FORWARD, SEEK, LOOK, CLEAR_BAR];
    const placements: Placement[] = [];
    const r = rig((log) => handPort(log, () => shows), { where: (ask, placement) => (ask === 'first' && placements.push(placement), FOUND) });
    const result = await r.port.call('viz.show');
    expect(placements.map((p) => (p.target.on === 'element' ? p.target.selector : p.target.question))).toEqual([
      '[data-step="back"]',
      '[data-step="forward"]',
      '[data-commit="c9"]',
      { kind: 'mark', mark: { by: 'category', category: 'B', field: 'category' } },
      '[data-vzf="selection-chips"] [data-view="bar"] [data-vzf="selection-clear"]',
    ]);
    // every item before the last is pointed at; the last is played as its own gesture, with the land
    expect(placements.map((p) => p.gesture)).toEqual(['point', 'point', 'point', 'point', 'press']);
    expect(r.log.filter((line) => line.startsWith('land'))).toEqual(['land show']);
    expect(r.log.at(-1)).toBe('land show');
    expect(result).toEqual({ ok: true, shown: { status: 'shown', says: said.shownInPlay(at(CLEAR_BAR).target) } });
  });

  it('a look last: pointed at, with its own words, and the call lands', async () => {
    const r = rig((log) => handPort(log, () => [LOOK]));
    expect(at(LOOK)).toMatchObject({ gesture: 'point', words: 'pointing at "B" on "category"' });
    expect(await r.port.call('viz.show')).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(r.log.at(-1)).toBe('land show');
  });

  it('an item before the last with no place is not drawn; the next is pointed at, and the call lands', async () => {
    const r = rig((log) => handPort(log, () => [LOOK_NOWHERE, STEP_BACK]));
    expect(await r.port.call('viz.show')).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(asked(r.log)).toBe(1);
  });

  it('the last item with no place: nothing is drawn for it, and it lands as an act with no place does', async () => {
    const r = rig((log) => handPort(log, () => [STEP_BACK, LOOK_NOWHERE]));
    const none = placementOf({ look: { viewId: 'nowhere', field: 'category', value: 'B' } }, views);
    expect(await r.port.call('viz.show')).toEqual({ ok: true, shown: { status: 'no-place', reason: 'unknown-view', says: (none as { words: string }).words } });
    expect(asked(r.log)).toBe(1);
  });

  it('a ready call with an empty list of shows lands as a read: nothing is drawn', async () => {
    const r = rig((log) => handPort(log, () => []));
    expect(await r.port.call('viz.show')).toEqual({ ok: true });
    expect(r.log).toEqual(['land show']);
  });

  it('`prepare` then `land` plays the same shows as `call`', async () => {
    const r = rig((log) => handPort(log, () => [STEP_BACK, SEEK]));
    const prepared = await r.port.prepare('viz.show');
    if (prepared.status !== 'ready') throw new Error('expected ready');
    expect(await prepared.land()).toMatchObject({ ok: true, shown: { status: 'shown', says: said.shownInPlay(at(SEEK).target) } });
    expect(asked(r.log)).toBe(2);
  });
});

describe('stopped mid-way: nothing lands', () => {
  it('the host stops the call while an earlier item is pointed at', async () => {
    const stop = new AbortController();
    const r = rig((log) => handPort(log, () => [STEP_BACK, CLEAR_BAR]), {
      glide: true,
      signal: () => stop.signal,
      where: (ask) => (ask === 'first' && stop.abort(), FOUND),
    });
    const result = await settled(r.frames, r.port.call('viz.show'));
    expect(result).toMatchObject({ ok: false, reason: 'NOT_LANDED', shown: { status: 'stopped' } });
    expect(r.log.filter((line) => line.startsWith('land'))).toEqual([]);
    expect(asked(r.log)).toBe(1);
  });

  it('another play overtakes an earlier item', async () => {
    const r = rig((log) => handPort(log, () => [STEP_BACK, CLEAR_BAR]), { glide: true });
    const call = r.port.call('viz.show');
    await vi.waitFor(() => expect(r.frames.armed()).toBeGreaterThan(0));
    r.pointer.point(at(LOOK), 'look here');
    expect(await call).toEqual({ ok: false, reason: 'NOT_LANDED', detail: expect.any(String), shown: { status: 'overtaken', says: said.overtaken(at(STEP_BACK).target) } });
    expect(r.log.filter((line) => line.startsWith('land'))).toEqual([]);
  });

  it('the host stops the call while an earlier item\'s view is revealed', async () => {
    const stop = new AbortController();
    const r = rig((log) => handPort(log, () => [LOOK, CLEAR_BAR]), { signal: () => stop.signal, reveal: async () => stop.abort() });
    expect(await r.port.call('viz.show')).toMatchObject({ ok: false, reason: 'NOT_LANDED', shown: { status: 'stopped', says: said.stoppedRevealing('bar') } });
    expect(r.log).toEqual([]);
  });

  it('the host stops the call while the last item\'s view is revealed', async () => {
    const stop = new AbortController();
    const r = rig((log) => handPort(log, () => [STEP_BACK, LOOK]), { signal: () => stop.signal, reveal: async () => stop.abort() });
    expect(await r.port.call('viz.show')).toMatchObject({ ok: false, reason: 'NOT_LANDED', shown: { status: 'stopped', says: said.stoppedRevealing('bar') } });
    expect(r.log.filter((line) => line.startsWith('land'))).toEqual([]);
  });
});

describe('reveal', () => {
  it.each([
    ['a look reveals its view', [LOOK], ['bar']],
    ['a focus note reveals the view it brings to the front', [FOCUS], ['bar']],
    ['a preset note, a focus note on a value that is not a view id, a step, a move to a commit and an act on no view reveal nothing', [PRESET, FOCUS_ODD, STEP_BACK, SEEK, BOOKMARK], []],
    ['an act on a view reveals it', [STEP_BACK, CLEAR_BAR], ['bar']],
  ] as const)('%s', async (_, shows, revealed) => {
    const seen: string[] = [];
    const r = rig((log) => handPort(log, () => shows), { reveal: (viewId) => void seen.push(viewId) });
    await r.port.call('viz.show');
    expect(seen).toEqual(revealed);
  });
});

describe('the `hover` option', () => {
  it('is called with a look\'s row ids, with null when a later look has none, and not again until rows are lit', async () => {
    let shows: readonly VizShowing[] = [LOOK_ROWS];
    const hover = vi.fn();
    const r = rig((log) => handPort(log, () => shows, 'hover'), { hover });
    await r.port.call('viz.hover');
    expect(hover.mock.calls).toEqual([[{ table: 'data', ids: ['d2'] }]]);
    shows = [LOOK];
    await r.port.call('viz.hover');
    expect(hover.mock.calls.at(-1)).toEqual([null]);
    await r.port.call('viz.hover');
    expect(hover).toHaveBeenCalledTimes(2);
  });

  it('the end of a pointing (a hover call with nothing to show) turns lit rows off, once', async () => {
    let shows: readonly VizShowing[] | undefined = [LOOK_ROWS];
    const hover = vi.fn();
    const r = rig((log) => handPort(log, () => shows, 'hover'), { hover });
    await r.port.call('viz.hover');
    shows = undefined;
    expect(await r.port.call('viz.hover')).toEqual({ ok: true });
    await r.port.call('viz.hover');
    expect(hover.mock.calls).toEqual([[{ table: 'data', ids: ['d2'] }], [null]]);
  });

  it('another tool with nothing to show leaves lit rows as they are', async () => {
    let tool = 'hover';
    const hover = vi.fn();
    const r = rig((log) => handPort(log, () => (tool === 'hover' ? [LOOK_ROWS] : undefined), tool), { hover });
    await r.port.call('viz.hover');
    tool = 'read';
    const read = rig((log) => handPort(log, () => undefined, 'read'), { hover });
    await read.port.call('viz.read');
    expect(hover.mock.calls).toEqual([[{ table: 'data', ids: ['d2'] }]]);
    expect(r.log.at(-1)).toBe('land hover');
  });

  it('a host with no `hover` option is not asked', async () => {
    const r = rig((log) => handPort(log, () => [LOOK_ROWS], 'hover'));
    expect(await r.port.call('viz.hover')).toMatchObject({ ok: true, shown: { status: 'shown' } });
    const end = rig((log) => handPort(log, () => undefined, 'hover'));
    expect(await end.port.call('viz.hover')).toEqual({ ok: true });
  });
});

describe('real gesture tools, end to end', () => {
  const tools = (): Port => vizAsTools(buildDashboard(DEF).createSession(), { gestures: ['step', 'clear_all', 'hover'] });

  it('viz.step back: pressed on the time-travel bar, then landed as the plain port lands it', async () => {
    const inner = tools();
    const plain = tools();
    for (const port of [inner, plain]) {
      await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'B' });
      await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'C' });
    }
    const r = rig(() => inner);
    const result = await r.port.call('viz.step', { to: 'back' });
    const expected = (await plain.call('viz.step', { to: 'back' })) as Record<string, unknown>;
    expect(result).toEqual({ ...expected, shown: { status: 'shown', says: said.shownInPlay(at(STEP_BACK).target) } });
  });

  it('viz.clear_all over two views: the first chip pointed at, the second pressed, both cleared at the one land', async () => {
    const inner = tools();
    await inner.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'B' });
    await inner.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [55, 70] });
    const gestures: string[] = [];
    const r = rig(() => inner, { where: (ask, placement) => (ask === 'first' && gestures.push(placement.gesture), FOUND) });
    const result = (await r.port.call('viz.clear_all')) as VizToolResult & { cleared: unknown[] };
    expect(result).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(result.cleared).toHaveLength(2);
    expect(gestures).toEqual(['point', 'press']);
  });

  it('viz.hover on a key value lights its row; the end of the pointing turns it off; the answer is the plain port\'s', async () => {
    const inner = vizAsTools(buildDashboard({ ...DEF, encodings: [...(DEF.encodings ?? []), { viewId: 'ids', chartKind: 'bar', channels: ['x'], initial: { x: 'id' } }], actors: { ...DEF.actors, ids: { actor: 'user', label: 'Rows' } } }).createSession(), { gestures: ['hover'] });
    const hover = vi.fn();
    const r = rig(() => inner, { hover });
    const result = await r.port.call('viz.hover', { viewId: 'ids', field: 'id', value: 'd2' });
    expect(result).toMatchObject({ ok: true, field: 'id', value: 'd2' });
    expect(await r.port.call('viz.hover', { viewId: null })).toEqual({ ok: true, hover: null });
    expect(hover.mock.calls).toEqual([[{ table: 'data', ids: ['d2'] }], [null]]);
  });
});
