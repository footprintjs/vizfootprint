/**
 * A LOOK AT A WHOLE COLUMN OR A WHOLE VIEW — `onScreen` playing a prepared call's `looksAt`, with no app code.
 *
 * | case                                                          | drawn                                     | lands             | rows lit             |
 * |---------------------------------------------------------------|-------------------------------------------|-------------------|----------------------|
 * | a real `viz.hover` at a column the view shows                 | pointed at its axis title, named so       | as the plain port | none                 |
 * | a real `viz.hover` at a whole view                            | pointed at the view's element             | as the plain port | none                 |
 * | a column look after a mark look lit rows                      | as above                                  | yes               | `hover(null)`, once  |
 * | a column the view names nowhere                               | nothing: `field-not-shown`, with words    | as no place lands | none                 |
 * | a view not on screen                                          | nothing: `unknown-view`                   | as no place lands | none                 |
 * | `reveal` given                                                | the looked-at view is brought on screen   |                   |                      |
 * | the host stops the call while the look is pointed at          | as the pointer does; a look's words       | NO: `NOT_LANDED`  |                      |
 * | an `ask` host                                                 | a read is not asked                       | yes               |                      |
 * | a hand port with `looksAt` beside `shows`                     | the shows are played; `looksAt` is not    | yes               |                      |
 */
import { describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools, type DashboardDef, type VizPrepare, type VizPrepared, type VizShowing, type VizToolsPort } from 'vizfootprint/agent';
import { locatePort, type ScreenBox } from '../contract/locate.js';
import { handFrames, recordingStage, runFrames, scriptedWhere, type HandFrames } from './fakes.coverage.helpers.js';
import { said } from './words.js';
import { createPointer, onScreen, placementOf, type OnScreenOptions, type Placement, type Spot, type ViewLookup, type ViewOnScreen } from './index.js';

type Port = VizToolsPort & VizPrepare;

const ROWS = Array.from({ length: 12 }, (_, i) => ({ id: `d${i}`, category: ['A', 'B', 'C'][i % 3]!, price: 50 + 3 * i, rating: 1 + i / 10 }));
const DEF: DashboardDef = {
  meta: { title: 'shop' },
  data: { data: { rows: ROWS, key: 'id' } },
  actors: { scatter: { actor: 'user', label: 'Price × rating' }, bar: { actor: 'user', label: 'Category' }, ids: { actor: 'user', label: 'Rows' } },
  encodings: [
    { viewId: 'scatter', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'price', y: 'rating' } },
    { viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } },
    { viewId: 'ids', chartKind: 'bar', channels: ['x'], initial: { x: 'id' } },
  ],
};

const VIEWS: Readonly<Record<string, ViewOnScreen>> = {
  scatter: { locate: locatePort(), element: '#scatter', shows: { x: 'price', y: 'rating' } },
  bar: { locate: locatePort(), element: '#bar', shows: { x: 'category' }, bands: ['x'] },
  ids: { locate: locatePort(), element: '#ids', shows: { x: 'id' }, bands: ['x'] },
};
const ON_SCREEN: ViewLookup = (id) => VIEWS[id];

const BOX: ScreenBox = { left: 30, top: 30, width: 20, height: 20 };
const FOUND: Spot = { found: true, box: BOX, from: { x: 40, y: 40 }, to: { x: 40, y: 40 } };

const tools = (): Port => vizAsTools(buildDashboard(DEF).createSession(), { gestures: ['hover'] });

/** Where a look is placed, as `placementOf` answers it. */
const at = (looksAt: { viewId: string; field?: string }): Placement => {
  const answer = placementOf({ looksAt }, ON_SCREEN);
  if (!answer.placed) throw new Error('expected a placement');
  return answer.placement;
};

function rig(inner: Port, options: Partial<Omit<OnScreenOptions, 'pointer'>> & { readonly glide?: boolean; readonly where?: (ask: 'first' | 'again', placement: Placement) => Spot } = {}) {
  const log: string[] = [];
  const frames: HandFrames = handFrames();
  const placements: Placement[] = [];
  const where = options.where ?? (() => FOUND);
  const pointer = createPointer({
    stage: recordingStage(log),
    where: scriptedWhere(log, (ask, placement) => (ask === 'first' && placements.push(placement), where(ask, placement))),
    frames: options.glide === true ? frames : null,
    reducedMotion: () => false,
    start: { x: 0, y: 0 },
  });
  const { glide: _glide, where: _where, ...rest } = options;
  return { log, frames, placements, pointer, port: onScreen(inner, { pointer, views: ON_SCREEN, ...rest }) };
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

describe('a real viz.hover at a whole column or a whole view', () => {
  it('a column the view shows: pointed at its axis title, named so, and the answer is the plain port\'s', async () => {
    const r = rig(tools());
    const result = await r.port.call('viz.hover', { viewId: 'scatter', field: 'price' });
    const plain = await tools().call('viz.hover', { viewId: 'scatter', field: 'price' });
    expect(r.placements).toEqual([at({ viewId: 'scatter', field: 'price' })]);
    expect(r.placements[0]).toMatchObject({ gesture: 'point', target: { on: 'element', selector: '#scatter [data-vzf="axis-title"][data-field="price"]', name: 'the axis title of "price"' } });
    expect(result).toEqual({ ...plain, shown: { status: 'shown', says: said.shownInPlay(r.placements[0]!.target) } });
    expect(said.shownInPlay(r.placements[0]!.target)).toContain('the axis title of "price"');
    expect(result).toMatchObject({ ok: true, viewId: 'scatter', field: 'price', rows: 12, of: 12 });
  });

  it('a whole view: pointed at the view\'s own element', async () => {
    const r = rig(tools());
    const result = await r.port.call('viz.hover', { viewId: 'bar' });
    expect(r.placements).toEqual([at({ viewId: 'bar' })]);
    expect(r.placements[0]).toMatchObject({ gesture: 'point', target: { on: 'element', selector: '#bar', name: 'the view "bar"' } });
    expect(result).toMatchObject({ ok: true, viewId: 'bar', rows: 12, of: 12, shown: { status: 'shown' } });
  });

  it('lights no row, and turns off the rows a look at a mark lit, once', async () => {
    const hover = vi.fn();
    const r = rig(tools(), { hover });
    await r.port.call('viz.hover', { viewId: 'ids', field: 'id', value: 'd2' });
    await r.port.call('viz.hover', { viewId: 'scatter', field: 'price' });
    await r.port.call('viz.hover', { viewId: 'bar' });
    expect(hover.mock.calls).toEqual([[{ table: 'data', ids: ['d2'] }, 'agent'], [null, 'agent']]);
  });

  it('a column the view names nowhere: nothing is drawn, the words say why, and the read lands', async () => {
    const r = rig(tools());
    const none = placementOf({ looksAt: { viewId: 'scatter', field: 'category' } }, ON_SCREEN);
    expect(none).toMatchObject({ placed: false, reason: 'field-not-shown' });
    const result = await r.port.call('viz.hover', { viewId: 'scatter', field: 'category' });
    expect(result).toMatchObject({ ok: true, field: 'category', rows: 12, shown: { status: 'no-place', reason: 'field-not-shown', says: (none as { words: string }).words } });
    expect(r.placements).toEqual([]);
  });

  it('a view not on screen: nothing is drawn, and the read lands', async () => {
    const log: string[] = [];
    const pointer = createPointer({ stage: recordingStage(log), where: scriptedWhere(log, () => FOUND), frames: null, reducedMotion: () => false, start: { x: 0, y: 0 } });
    const port = onScreen(tools(), { pointer, views: (id) => (id === 'scatter' ? VIEWS['scatter'] : undefined) });
    expect(await port.call('viz.hover', { viewId: 'bar' })).toMatchObject({ ok: true, viewId: 'bar', shown: { status: 'no-place', reason: 'unknown-view' } });
    expect(log.filter((line) => line === 'where first')).toEqual([]);
  });

  it('`reveal` brings the looked-at view on screen first', async () => {
    const seen: string[] = [];
    const r = rig(tools(), { reveal: (viewId) => void seen.push(viewId) });
    await r.port.call('viz.hover', { viewId: 'scatter', field: 'rating' });
    await r.port.call('viz.hover', { viewId: 'bar' });
    expect(seen).toEqual(['scatter', 'bar']);
  });

  it('the host stops the call while the look is pointed at: a look\'s words, and nothing lands', async () => {
    const stop = new AbortController();
    const r = rig(tools(), { glide: true, signal: () => stop.signal, where: (ask) => (ask === 'first' && stop.abort(), FOUND) });
    const result = await settled(r.frames, r.port.call('viz.hover', { viewId: 'scatter', field: 'price' }));
    const target = at({ viewId: 'scatter', field: 'price' }).target;
    expect(result).toEqual({ ok: false, reason: 'NOT_LANDED', detail: expect.any(String), shown: { status: 'stopped', says: said.lookStopped(target) } });
  });

  it('a host that asks before an act: a look at a column is a read, and is not asked', async () => {
    const ask = vi.fn();
    const r = rig(tools(), { ask });
    expect(await r.port.call('viz.hover', { viewId: 'scatter', field: 'price' })).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(ask).not.toHaveBeenCalled();
  });

  it('`prepare` then `land` plays the same look as `call`', async () => {
    const r = rig(tools());
    const prepared = await r.port.prepare('viz.hover', { viewId: 'bar' });
    if (prepared.status !== 'ready') throw new Error('expected ready');
    expect(prepared.looksAt).toEqual({ viewId: 'bar' });
    expect(await prepared.land()).toMatchObject({ ok: true, shown: { status: 'shown', says: said.shownInPlay(at({ viewId: 'bar' }).target) } });
  });
});

describe('a hand port', () => {
  it('`looksAt` beside a list of shows: the shows are played, the look is not', async () => {
    const log: string[] = [];
    const LOOK: VizShowing = { kind: 'look', viewId: 'bar', field: 'category', value: 'B' };
    const hand = {
      tools: () => [],
      prepare: async () => ({ status: 'ready', tool: 'hover', shows: [LOOK], looksAt: { viewId: 'scatter', field: 'price' }, land: async () => (log.push('land'), { ok: true }) }) as unknown as VizPrepared,
      call: async () => ({ ok: true }),
    } as unknown as Port;
    const r = rig(hand);
    await r.port.call('viz.hover');
    expect(r.placements.map((p) => p.target.on)).toEqual(['chart']);
    expect(log).toEqual(['land']);
  });
});
