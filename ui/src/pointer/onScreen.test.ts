/**
 * A TOOL CALL ON SCREEN — `onScreen(port, options)` over a real agent port, the pointer driven by the fakes.
 *
 * | case                                                   | drawn                         | lands         | result                                                  |
 * |--------------------------------------------------------|-------------------------------|---------------|---------------------------------------------------------|
 * | refused at prepare                                     | nothing                       | no            | the refusal, unchanged                                  |
 * | ready, no `act` (a read)                               | nothing                       | yes           | unchanged, no `shown` key                               |
 * | `act` placed; play ends `pressed` or `shown`           | the play                      | at the press  | the tool's result plus `shown: { status, says }`        |
 * | `placementOf` has no placement                         | nothing                       | yes           | result plus `shown: { status: 'no-place', reason, says }`|
 * | …and `landOn` leaves `no-place` out, or a stop         | nothing                       | NO            | `NOT_LANDED` with `detail` and `shown`                   |
 * | play ends `no-place`, `not-seen` or `moved`, in landOn | as the pointer does           | yes           | result plus `shown`                                     |
 * | play ends outside `landOn`, `stopped` or `overtaken`   | as the pointer does           | NO            | `{ ok: false, reason: 'NOT_LANDED', detail, shown }`    |
 * | the session refuses at the land                        | the play ran                  | (refused)     | the session's refusal plus `shown`                      |
 * | `reveal` given and the act names a view                | `reveal` awaited first, at most `revealWithin` (5000 ms); a throw or rejection is let go | | |
 * | the host's signal stops a call during its reveal       | nothing                       | NO            | `NOT_LANDED`, `stopped`; the next call goes on          |
 * | calls arrive together                                  | one at a time, in arrival order, reads included        |  | results in call order                   |
 * | the host's signal stops a call                         | `stopped`                     | no            | `NOT_LANDED`; the next call goes on                     |
 * | the pointer is disposed                                | nothing                       | a placed act: NO; an act with no place: yes | `NOT_LANDED`, `stopped`   |
 * | `views` (or `placementOf`) throws                      | nothing                       | NO            | the call rejects; the next call goes on                 |
 * | args, context or the act edited after prepare          | the act as prepared           | the act as prepared | as the plain port answers the call as sent        |
 * | `land({ approval })` of a prepared call                | the play                      | at the press, with the approval on the commit | the tool's result plus `shown` |
 * | `land` with an approval that cannot be read            | nothing                       | NO            | the port's `PAYLOAD_INVALID`, no `shown`; the call stays open, and is shown once when it lands |
 * | a later `land` that states the same approval, or none  | nothing more                  | no            | the kept answer                                         |
 * | a later `land` that states another approval            | nothing more                  | no            | the port's own answer (`ALREADY_LANDED`); the kept `NOT_LANDED` when the play never reached the port |
 * | `land` with an approval the port has no place for      | as the call is shown          | NO            | the port's `NOTHING_TO_APPROVE` (plus `shown` for an act); not kept, the call stays open |
 * | `decline(...)` and `stale()` of a prepared call        | nothing                       | no            | the port's own answers                                  |
 * | a view's window from an agent; its reset               | a drag along the plot between the bounds; a press on the chart's reset control | yes | result plus `shown` |
 * | a reset while the view shows no window                 | nothing                       | yes           | result plus `shown: { status: 'no-place', … }`           |
 */
import { describe, expect, it, vi } from 'vitest';
import { afterEach } from 'vitest';
import { buildDashboard, vizAsTools, type DashboardDef, type VizLandOptions, type VizPrepare, type VizPrepared, type VizToolCallContext, type VizToolResult, type VizToolsPort } from 'vizfootprint/agent';
import { openHistoryReader, openOrderedHistory, type DispatchAction, type InteractionSession, type ReaderState, type ReaderStore } from 'vizfootprint/session';
import { locatePort, type ScreenBox, type ScreenPoint } from '../contract/locate.js';
import { handFrames, recordingStage, runFrames, scriptedWhere, type HandFrames } from './fakes.coverage.helpers.js';
import { notLandedDetail, said } from './words.js';
import { createPointer, LANDS_ON, onScreen, placementOf, type LandingStatus, type OnScreenOptions, type Placement, type PlayStatus, type Pointer, type Spot, type ViewLookup, type ViewOnScreen } from './index.js';

type Port = VizToolsPort & VizPrepare;

const ROWS = Array.from({ length: 20 }, (_, i) => ({ id: `d${i}`, category: ['A', 'B', 'C'][i % 3]!, price: 50 + 3 * i, rating: 1 + i / 10 }));
const DEF: DashboardDef = {
  meta: { title: 'shop' },
  data: { data: { rows: ROWS } },
  actors: { scatter: { actor: 'user', label: 'Price × rating' }, bar: { actor: 'user', label: 'Category' } },
  encodings: [
    { viewId: 'scatter', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'price', y: 'rating' } },
    { viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } },
  ],
};

const VIEWS: Readonly<Record<string, ViewOnScreen>> = {
  scatter: { locate: locatePort(), element: '#scatter', shows: { x: 'price', y: 'rating' } },
  bar: { locate: locatePort(), element: '#bar', shows: { x: 'category' }, bands: ['x'] },
  // on screen, but the dashboard declares no such view: the session refuses an act on it at the land
  ghost: { locate: locatePort(), element: '#ghost', shows: { x: 'price' } },
};

const BOX: ScreenBox = { left: 30, top: 30, width: 20, height: 20 };
const AT: ScreenPoint = { x: 40, y: 40 };
const FOUND: Spot = { found: true, box: BOX, from: AT, to: AT };
const DRAG: Spot = { found: true, box: BOX, from: { x: 30, y: 40 }, to: { x: 50, y: 40 } };

const BRUSH = { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90] };
const PICK = { verb: 'select', viewId: 'bar', field: 'category', value: 'B' };
const NOTE = { verb: 'annotate', target: 'scatter', note: 'a note' };

interface Rig {
  readonly log: string[];
  readonly session: InteractionSession;
  /** The agent port, with every land written to the log. */
  readonly inner: Port;
  /** The same tools over a second session, never shown: what the plain port answers. */
  readonly plain: Port;
  readonly port: Port;
  readonly frames: HandFrames;
  readonly pointer: Pointer;
}

/** Every land of the inner port is logged, so the log reads as the order of play and landing. */
function logged(port: Port, log: string[]): Port {
  return {
    tools: () => port.tools(),
    async prepare(name: string, args?: unknown, context?: VizToolCallContext) {
      const prepared = await port.prepare(name, args, context);
      if (prepared.status !== 'ready') return prepared;
      return { ...prepared, land: (options?: VizLandOptions) => (log.push(`land ${prepared.tool}`), prepared.land(options)) };
    },
    call: (name: string, args?: unknown, context?: VizToolCallContext) => port.call(name, args, context),
  };
}

interface RigOptions extends Partial<Omit<OnScreenOptions, 'pointer' | 'views'>> {
  /** Where each placement is: first ask and again. Default: found, at the same place. */
  readonly where?: (ask: 'first' | 'again', placement: Placement) => Spot;
  /** Glide on hand frames (`pressed`), or none (`shown`). */
  readonly glide?: boolean;
}

function rig(options: RigOptions = {}): Rig {
  const log: string[] = [];
  const frames = handFrames();
  const pointer = createPointer({
    stage: recordingStage(log),
    where: scriptedWhere(log, options.where ?? ((_, placement) => (placement.gesture === 'drag' ? DRAG : FOUND))),
    frames: options.glide === true ? frames : null,
    reducedMotion: () => false,
    start: { x: 0, y: 0 },
  });
  const session = buildDashboard(DEF).createSession();
  const inner = logged(vizAsTools(session), log);
  const { where: _where, glide: _glide, ...rest } = options;
  const port = onScreen(inner, { pointer, views: (id) => VIEWS[id], ...rest });
  return { log, session, inner, plain: vizAsTools(buildDashboard(DEF).createSession()), port, frames, pointer };
}

/** Turn frames until `promise` settles. */
async function settled<T>(frames: HandFrames, promise: Promise<T>): Promise<T> {
  let done = false;
  void promise.then(() => (done = true), () => (done = true));
  for (let i = 0; i < 50 && !done; i++) {
    await runFrames(frames);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return promise;
}

const drawnLines = (log: readonly string[]): string[] => log.filter((line) => !line.startsWith('land '));
const SHOWN = (placement: Placement): string => said.shownInPlay(placement.target);
const placed = (act: Record<string, unknown>): Placement => {
  const answer = placementOf(act as never, (id) => VIEWS[id]);
  if (!answer.placed) throw new Error('expected a placement');
  return answer.placement;
};
const withoutTimes = (result: VizToolResult): string => JSON.stringify(result).replace(/"madeAt":"[^"]*"/g, '');
/** A `NOT_LANDED` result, as onScreen answers it: the detail sentence is its end's. */
const NOT_LANDED = (shown: { readonly status: PlayStatus; readonly says: unknown; readonly reason?: unknown }) => ({ ok: false, reason: 'NOT_LANDED', detail: notLandedDetail(shown.status), shown });

describe('what is drawn, what lands, and what the result says', () => {
  it('refused at prepare: nothing is drawn, nothing lands, the refusal comes back unchanged', async () => {
    const r = rig();
    const result = await r.port.call('viz.dispatch', { verb: 'emit_pointermove' });
    expect(result).toEqual(await r.plain.call('viz.dispatch', { verb: 'emit_pointermove' }));
    expect(r.log).toEqual([]);
  });

  it('a read: nothing is drawn, it lands, and its result has no `shown`', async () => {
    const r = rig();
    const result = await r.port.call('viz.whats_here');
    expect(result).toEqual(await r.plain.call('viz.whats_here'));
    expect('shown' in result).toBe(false);
    expect(r.log).toEqual(['land whats_here']);
  });

  it('an act shown with no glide: the highlight, then the land; the result is the tool\'s plus `shown`', async () => {
    const r = rig();
    const result = await r.port.call('viz.dispatch', BRUSH);
    const says = SHOWN(placed(BRUSH));
    expect(result).toEqual({ ...(await r.plain.call('viz.dispatch', BRUSH)), shown: { status: 'shown', says } });
    expect(r.log).toEqual(['clear', 'where first', `highlight 30,30,20,20: ${says}`, 'land dispatch']);
    expect(r.session.commits('anywhere')).toHaveLength(1);
  });

  it('an act pressed: the arrow glides, presses, and the act lands at the press', async () => {
    const r = rig({ glide: true });
    const result = await settled(r.frames, r.port.call('viz.dispatch', PICK));
    expect(result).toMatchObject({ ok: true, commit: { kind: 'point', value: 'B' }, shown: { status: 'pressed', says: said.pressed(placed(PICK).target) } });
    expect(r.log.slice(-3)).toEqual(['where again', 'press 40,40', 'land dispatch']);
  });

  it('an act with no placement: nothing is drawn; it lands; `shown` carries the reason and placementOf\'s words', async () => {
    const r = rig();
    const result = await r.port.call('viz.dispatch', NOTE);
    const none = placementOf(NOTE as never, (id) => VIEWS[id]);
    expect(none).toMatchObject({ placed: false, reason: 'no-place-known' });
    expect(result).toEqual({ ...(await r.plain.call('viz.dispatch', NOTE)), shown: { status: 'no-place', reason: 'no-place-known', says: (none as { words: string }).words } });
    expect(drawnLines(r.log)).toEqual([]);
    expect(r.log).toEqual(['land dispatch']);
  });

  it('an act with no placement, where landOn leaves `no-place` out: it does not land', async () => {
    const r = rig({ landOn: ['pressed'] });
    const result = await r.port.call('viz.dispatch', NOTE);
    expect(result).toMatchObject({ ok: false, reason: 'NOT_LANDED', shown: { status: 'no-place', reason: 'no-place-known' } });
    expect(r.log).toEqual([]);
  });

  it('an act with no placement, stopped by the host: it does not land, and the pointer\'s sentence says so', async () => {
    const stop = new AbortController();
    stop.abort();
    const r = rig({ signal: () => stop.signal });
    expect(await r.port.call('viz.dispatch', NOTE)).toEqual(NOT_LANDED({ status: 'stopped', says: said.stoppedWithNoPlace() }));
    expect(r.log).toEqual([]);
  });

  const MISSED: readonly (readonly [LandingStatus, RigOptions['where']])[] = [
    ['no-place', () => ({ found: false, status: 'no-place', says: 'the chart has no such place' })],
    ['not-seen', () => ({ found: false, status: 'not-seen', says: 'covered' })],
    ['moved', (ask) => (ask === 'first' ? FOUND : { ...FOUND, from: { x: 90, y: 90 }, to: { x: 90, y: 90 } })],
  ];

  for (const [status, where] of MISSED) {
    it(`the play ends \`${status}\`: by default it lands with the sentence; with landOn ['pressed'] it does not`, async () => {
      const r = rig({ where, glide: true });
      const result = await settled(r.frames, r.port.call('viz.dispatch', PICK));
      expect(result).toMatchObject({ ok: true, shown: { status } });
      expect(r.log.at(-1)).toBe('land dispatch');
      const strict = rig({ where, glide: true, landOn: ['pressed'] });
      const refused = await settled(strict.frames, strict.port.call('viz.dispatch', PICK));
      expect(refused).toEqual(NOT_LANDED({ status, says: expect.any(String) }));
      expect(strict.log.some((line) => line.startsWith('land'))).toBe(false);
      expect(strict.session.commits('anywhere')).toEqual([]);
    });
  }

  it('the session\'s rules refuse the act now: nothing is played, and the result is its refusal', async () => {
    const r = rig();
    const ghost = { verb: 'select', viewId: 'ghost', field: 'price', value: 60 };
    const result = await r.port.call('viz.dispatch', ghost);
    expect(result).toMatchObject({ ok: false, gap: { code: 'needs-view' } });
    expect(result).toEqual(await r.plain.call('viz.dispatch', ghost));
    expect(r.log).toEqual([]);
  });

  it('the session refuses at the land: the play ran, and the result is its refusal plus `shown`', async () => {
    const r = rig();
    const gap = { code: 'needs-backend-data', op: 'select', detail: 'the engine went away' };
    vi.spyOn(r.session, 'dispatch').mockResolvedValueOnce({ ok: false, verb: 'select', rejection: gap } as never);
    const result = await r.port.call('viz.dispatch', PICK);
    expect(result).toMatchObject({ ok: false, verb: 'select', gap, shown: { status: 'shown', says: SHOWN(placed(PICK)) } });
    expect(r.log.slice(-2)).toEqual([`highlight 30,30,20,20: ${SHOWN(placed(PICK))}`, 'land dispatch']);
  });

  it('the land throws: the call rejects with that error, and the next call goes on', async () => {
    const r = rig();
    const dispatch = r.session.dispatch.bind(r.session);
    vi.spyOn(r.session, 'dispatch').mockImplementationOnce(() => { throw new Error('the session is gone'); }).mockImplementation(dispatch);
    const first = r.port.call('viz.dispatch', BRUSH);
    const second = r.port.call('viz.dispatch', PICK);
    await expect(first).rejects.toThrow('the session is gone');
    expect(await second).toMatchObject({ ok: true, shown: { status: 'shown' } });
  });
});

describe('a stop, and another act on the pointer', () => {
  it('the host\'s signal stops a call during its play: NOT_LANDED, and the queue goes on with the next call', async () => {
    const stop = new AbortController();
    const signals = [stop.signal, undefined];
    const r = rig({ glide: true, signal: () => signals.shift() });
    const first = r.port.call('viz.dispatch', PICK);
    const second = r.port.call('viz.dispatch', BRUSH);
    await vi.waitFor(() => expect(r.log).toContain('where first'));
    stop.abort();
    expect(await first).toEqual(NOT_LANDED({ status: 'stopped', says: said.stopped(placed(PICK).target) }));
    expect(await settled(r.frames, second)).toMatchObject({ ok: true, shown: { status: 'pressed' } });
    expect(r.log.filter((line) => line.startsWith('land'))).toEqual(['land dispatch']);
    expect(r.session.commits('anywhere')).toMatchObject([{ kind: 'interval' }]);
  });

  it('a view\'s window from an agent is dragged along the plot and lands; its reset is pressed on the chart\'s reset control', async () => {
    const log: string[] = [];
    const frames = handFrames();
    const asked: Placement[] = [];
    const where = scriptedWhere(log, (ask, placement) => (ask === 'first' && asked.push(placement), placement.gesture === 'drag' ? DRAG : FOUND));
    const pointer = createPointer({ stage: recordingStage(log), where, frames, reducedMotion: () => false, start: { x: 0, y: 0 } });
    const session = buildDashboard(DEF).createSession();
    const served = async () => (await session.overview()).views.find((v) => v.viewId === 'scatter')!.window;
    // the view as a host hands it: its renderer draws a window on x and y, and it shows what the session serves now
    let shown: Awaited<ReturnType<typeof served>>;
    const views = (id: string): ViewOnScreen | undefined => (id === 'scatter' ? { ...VIEWS.scatter!, zooms: { x: { kind: 'numbers' }, y: { kind: 'numbers' } }, ...(shown === undefined ? {} : { window: shown }) } : VIEWS[id]);
    const port = onScreen(logged(vizAsTools(session), log), { pointer, views });

    const zoom = await settled(frames, port.call('viz.dispatch', { verb: 'navigate', viewId: 'scatter', window: { x: [60, 90] } }));
    expect(asked).toEqual([{ target: { on: 'chart', locate: VIEWS.scatter!.locate, question: { kind: 'range', channel: 'x', from: 60, to: 90, field: 'price' }, element: '#scatter' }, gesture: 'drag' }]);
    expect(zoom).toMatchObject({ ok: true, shown: { status: 'pressed' } });
    // the band the drag draws, then the press at its far end, then the land
    expect(log.slice(-4)).toEqual(['band 30,30,20,20', 'where again', 'press 50,40', 'land dispatch']);
    shown = await served();
    expect(shown).toEqual({ x: [60, 90] });

    const reset = await settled(frames, port.call('viz.dispatch', { verb: 'navigate', viewId: 'scatter', window: { x: null } }));
    expect(asked[1]).toEqual({ target: { on: 'element', selector: '#scatter [data-vzf="window-reset"]', name: 'the reset button of view "scatter"' }, gesture: 'press' });
    expect(reset).toMatchObject({ ok: true, shown: { status: 'pressed' } });
    expect(log.slice(-2)).toEqual(['press 40,40', 'land dispatch']);
    shown = await served();
    expect(shown).toBeUndefined();

    // no window is shown now, so no reset control is drawn: nothing is pointed at, and the act still lands
    const again = await settled(frames, port.call('viz.dispatch', { verb: 'navigate', viewId: 'scatter', window: { x: null } }));
    expect(asked).toHaveLength(2);
    expect(again).toMatchObject({ ok: true, shown: { status: 'no-place', reason: 'no-place-known', says: 'No placement: view "scatter" shows no window now, so it draws no reset control to press.' } });
    expect(session.commits('anywhere')).toHaveLength(2);
  });

  it('another act on the same pointer overtakes the play: NOT_LANDED', async () => {
    const log: string[] = [];
    const frames = handFrames();
    const pointer = createPointer({ stage: recordingStage(log), where: () => FOUND, frames, reducedMotion: () => false });
    const session = buildDashboard(DEF).createSession();
    const port = onScreen(vizAsTools(session), { pointer, views: (id) => VIEWS[id] });
    const call = port.call('viz.dispatch', PICK);
    await vi.waitFor(() => expect(frames.armed()).toBeGreaterThan(0));
    pointer.point(placed(BRUSH), 'look here');
    expect(await call).toEqual(NOT_LANDED({ status: 'overtaken', says: said.overtaken(placed(PICK).target) }));
    expect(session.commits('anywhere')).toEqual([]);
  });

  it('the signal is asked once per call that makes an act, never for a read or a refusal', async () => {
    const signal = vi.fn((): AbortSignal | undefined => undefined);
    const r = rig({ signal });
    await r.port.call('viz.whats_here');
    await r.port.call('viz.dispatch', { verb: 'emit_pointermove' });
    expect(signal).not.toHaveBeenCalled();
    await r.port.call('viz.dispatch', BRUSH);
    await r.port.call('viz.dispatch', NOTE);
    expect(signal).toHaveBeenCalledTimes(2);
  });
});

describe('reveal', () => {
  it('is awaited before the place is asked, for an act that names a view', async () => {
    const r = rig({
      reveal: async (viewId) => {
        await Promise.resolve();
        r.log.push(`reveal ${viewId}`);
      },
    });
    await r.port.call('viz.dispatch', BRUSH);
    expect(r.log.slice(0, 3)).toEqual(['reveal scatter', 'clear', 'where first']);
  });

  it.each([
    ['throws', () => { throw new Error('no such tab'); }],
    ['rejects', () => Promise.reject(new Error('no such tab'))],
  ] as const)('one that %s is let go: the place is asked anyway', async (_, reveal) => {
    const r = rig({ reveal });
    expect(await r.port.call('viz.dispatch', BRUSH)).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(r.log).toContain('where first');
  });

  it('brings the view that draws the nodes on screen for a walk, because the arrow goes there', async () => {
    const NODES: ViewOnScreen = { locate: locatePort(), element: '#items', shows: {}, rowField: 'item' };
    const TIES: ViewOnScreen = { locate: locatePort(), element: '#items', shows: {}, nodes: { viewId: 'items', field: 'item' } };
    const WALK = { verb: 'select', viewId: 'ties', field: 'uses', seed: 'bread', cause: { requestedBy: 'agent', computedBy: 'agent' } } as unknown as DispatchAction;
    const asked = async (act: DispatchAction, lookup: ViewLookup, shows: boolean) => {
      const seen: string[] = [];
      const ready: VizPrepared = { status: 'ready', tool: 'viz.dispatch', ...(shows ? { shows: [{ kind: 'act', act }, { kind: 'act', act }] } : { act }), land: async () => ({ ok: true }) } as unknown as VizPrepared;
      const port = onScreen({ tools: () => [], prepare: async () => ready, call: async () => ({ ok: true }) }, {
        pointer: createPointer({ stage: recordingStage(), where: scriptedWhere([], () => FOUND), frames: null }), views: lookup, reveal: (viewId) => { seen.push(viewId); },
      });
      expect(await port.call('viz.dispatch', {})).toMatchObject({ ok: true });
      return seen;
    };
    const both: ViewLookup = (id) => ({ items: NODES, ties: TIES })[id];
    expect(await asked(WALK, both, false)).toEqual(['items']);
    expect(await asked(WALK, both, true)).toEqual(['items', 'items']);
    // a clear is made on the chip of the edges' own view, and a view the lookup does not know yet is asked for itself
    expect(await asked({ ...WALK, seed: null } as DispatchAction, both, false)).toEqual(['ties']);
    expect(await asked(WALK, () => undefined, false)).toEqual(['ties']);
  });

  it('is not asked for an act that names no view', async () => {
    const reveal = vi.fn();
    const r = rig({ reveal });
    await r.port.call('viz.bookmark', { label: 'here' });
    expect(reveal).not.toHaveBeenCalled();
    expect(r.log).toContain('where first');
  });
});

describe('reveal never hangs the line (fake timers)', () => {
  afterEach(() => vi.useRealTimers());
  const never = (): Promise<void> => new Promise<void>(() => {});

  it('a reveal that never settles, the signal aborted after 10 ms: the call ends `stopped`, nothing lands, the line goes on', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const stop = new AbortController();
    const signals = [stop.signal, undefined];
    const r = rig({ reveal: never, signal: () => signals.shift() });
    const first = r.port.call('viz.dispatch', BRUSH);
    const second = r.port.call('viz.dispatch', PICK);
    setTimeout(() => stop.abort(), 10);
    await vi.advanceTimersByTimeAsync(10);
    expect(await first).toEqual(NOT_LANDED({ status: 'stopped', says: said.stoppedRevealing('scatter') }));
    expect(r.log).toEqual([]);
    // the next call's reveal never settles either: it is released after 5000 ms, and its act lands
    let done = false;
    void second.then(() => (done = true));
    await vi.advanceTimersByTimeAsync(4999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await second).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(r.session.commits('anywhere')).toMatchObject([{ kind: 'point', value: 'B' }]);
  });

  it('a reveal that awaits `port.call(\'viz.whats_here\')` on the wrapped port: released after `revealWithin`, then the read runs', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let read: Promise<VizToolResult> | undefined;
    const r: Rig = rig({
      reveal: async () => {
        read = r.port.call('viz.whats_here');
        await read;
      },
    });
    const call = r.port.call('viz.dispatch', BRUSH);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await call).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(await read).toMatchObject({ ok: true });
    expect(r.log.filter((line) => line.startsWith('land'))).toEqual(['land dispatch', 'land whats_here']);
  });

  it('`revealWithin` sets the wait: 100 ms releases at 100; `Infinity` waits for the reveal however long; NaN or less than 0 waits not at all', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const short = rig({ reveal: never, revealWithin: 100 });
    const quick = short.port.call('viz.dispatch', BRUSH);
    await vi.advanceTimersByTimeAsync(100);
    expect(await quick).toMatchObject({ ok: true });

    let release: () => void = () => {};
    const patient = rig({ reveal: () => new Promise<void>((resolve) => { release = resolve; }), revealWithin: Infinity });
    let done = false;
    const slow = patient.port.call('viz.dispatch', BRUSH).then((result) => ((done = true), result));
    await vi.advanceTimersByTimeAsync(2 ** 31);
    expect(done).toBe(false);
    release();
    expect(await slow).toMatchObject({ ok: true, shown: { status: 'shown' } });

    for (const revealWithin of [Number.NaN, -1, 0]) {
      const none = rig({ reveal: never, revealWithin });
      const call = none.port.call('viz.dispatch', BRUSH);
      await vi.advanceTimersByTimeAsync(0);
      expect(await call).toMatchObject({ ok: true });
    }
  });

  it('a call stopped before it began is not revealed: the play says it was stopped at its place', async () => {
    const stop = new AbortController();
    stop.abort();
    const reveal = vi.fn();
    const r = rig({ reveal, signal: () => stop.signal });
    expect(await r.port.call('viz.dispatch', BRUSH)).toEqual(NOT_LANDED({ status: 'stopped', says: said.stopped(placed(BRUSH).target) }));
    expect(reveal).not.toHaveBeenCalled();
    expect(r.session.commits('anywhere')).toEqual([]);
  });
});

describe('a disposed pointer, and a lookup that throws', () => {
  it('after `dispose()` a placed act answers NOT_LANDED (`stopped`); an act with no place, and a read, still land', async () => {
    const r = rig();
    r.pointer.dispose();
    expect(await r.port.call('viz.dispatch', BRUSH)).toEqual(NOT_LANDED({ status: 'stopped', says: said.disposed(placed(BRUSH).target) }));
    expect(r.session.commits('anywhere')).toEqual([]);
    expect(await r.port.call('viz.dispatch', NOTE)).toMatchObject({ ok: true, shown: { status: 'no-place' } });
    expect(await r.port.call('viz.whats_here')).toMatchObject({ ok: true });
    expect(r.session.commits('anywhere')).toHaveLength(1);
  });

  it('a `views` lookup that throws rejects that call; nothing lands; the next call runs', async () => {
    const log: string[] = [];
    const session = buildDashboard(DEF).createSession();
    let calls = 0;
    const views = (id: string): ViewOnScreen | undefined => {
      calls += 1;
      if (calls === 1) throw new Error('the lookup broke');
      return VIEWS[id];
    };
    const port = onScreen(vizAsTools(session), { pointer: createPointer({ stage: recordingStage(log), where: () => FOUND, frames: null }), views });
    const first = port.call('viz.dispatch', BRUSH);
    const second = port.call('viz.dispatch', PICK);
    await expect(first).rejects.toThrow('the lookup broke');
    expect(await second).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(session.commits('anywhere')).toMatchObject([{ kind: 'point', value: 'B' }]);
  });
});

/** A small seeded generator (mulberry32), so a generated case that fails is the same case next run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('P4 on screen — what prepare read is what is shown and what lands', () => {
  it('the reviewer\'s case: editing the handed-out act to play on `#bar` throws; the act plays on `#scatter` and lands there', async () => {
    const r = rig();
    const prepared = await r.port.prepare('viz.dispatch', { ...BRUSH, range: [...BRUSH.range] });
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    expect(Object.isFrozen(prepared)).toBe(true);
    expect(Object.isFrozen(prepared.act)).toBe(true);
    expect(() => { (prepared.act as { viewId: string }).viewId = 'bar'; }).toThrow(TypeError);
    expect(() => { (prepared as { act: unknown }).act = { ...PICK }; }).toThrow(TypeError);
    expect(await prepared.land()).toMatchObject({ ok: true, shown: { status: 'shown', says: SHOWN(placed(BRUSH)) } });
    expect(r.log).toContain(`highlight 30,30,20,20: ${SHOWN(placed(BRUSH))}`);
    expect(r.session.commits('anywhere')).toMatchObject([{ kind: 'interval' }]);
  });

  it('generated: args, context and the act edited between prepare and land change neither what is shown nor what lands', async () => {
    const random = seeded(20261209);
    const pickOf = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
    for (let round = 0; round < 40; round += 1) {
      const r = rig();
      const sent: Record<string, unknown> = random() < 0.5
        ? { verb: 'filter', viewId: 'scatter', field: 'price', range: [50 + Math.floor(random() * 20), 80 + Math.floor(random() * 20)] }
        : { verb: 'select', viewId: 'bar', field: 'category', values: [pickOf(['A', 'B', 'C'])] };
      const context: Record<string, unknown> = { toolCallId: `call-${round}`, runId: 'run-1' };
      const asSent = structuredClone(sent);
      const prepared = await r.port.prepare('viz.dispatch', sent, context as unknown as VizToolCallContext);
      if (prepared.status !== 'ready') throw new Error('expected a ready call');
      const edits: (() => void)[] = [
        () => { sent['viewId'] = sent['viewId'] === 'bar' ? 'scatter' : 'bar'; },
        () => { sent['field'] = 'rating'; },
        () => { (sent['range'] as number[] | undefined)?.push(1); (sent['values'] as string[] | undefined)?.push('C'); },
        () => { if (Array.isArray(sent['range'])) sent['range'][0] = 0; else (sent['values'] as string[])[0] = 'C'; },
        () => { delete sent['verb']; },
        () => { context['toolCallId'] = 'changed'; context['runId'] = 'changed'; },
        () => { try { (prepared.act as Record<string, unknown>)['viewId'] = 'bar'; } catch { /* frozen */ } },
      ];
      for (const edit of edits) if (random() < 0.5) edit();
      const result = await prepared.land();
      const expected = await r.plain.call('viz.dispatch', asSent, { toolCallId: `call-${round}`, runId: 'run-1' });
      const says = SHOWN(placed(asSent));
      expect(withoutTimes(result)).toBe(withoutTimes({ ...expected, shown: { status: 'shown', says } }));
      expect(r.log).toEqual(['clear', 'where first', `highlight 30,30,20,20: ${says}`, 'land dispatch']);
    }
  });
});

describe('one at a time', () => {
  it('calls that arrive together are shown and landed in arrival order, reads included; none overtakes another', async () => {
    const r = rig({ glide: true });
    const calls = [
      r.port.call('viz.dispatch', PICK),
      r.port.call('viz.whats_here'),
      r.port.call('viz.dispatch', BRUSH),
      r.port.call('viz.dispatch', { verb: 'nope' }),
      r.port.call('viz.bookmark', { label: 'after both' }),
    ];
    const results = await settled(r.frames, Promise.all(calls));
    expect(results.map((result) => (result['shown'] as { status?: string } | undefined)?.status ?? result['ok'])).toEqual(['pressed', true, 'pressed', false, 'pressed']);
    expect(r.log.filter((line) => line.startsWith('land') || line.startsWith('press'))).toEqual([
      'press 40,40', 'land dispatch', 'land whats_here', 'press 50,40', 'land dispatch', 'press 40,40', 'land bookmark',
    ]);
    expect(r.session.commits('anywhere').map((commit) => commit.kind)).toEqual(['point', 'interval']);
  });

  it('a prepared call takes its turn when it is landed, and lands once', async () => {
    const r = rig();
    const prepared = await r.port.prepare('viz.dispatch', BRUSH);
    expect(prepared).toMatchObject({ status: 'ready', tool: 'dispatch', act: { verb: 'filter', viewId: 'scatter' } });
    expect(r.log).toEqual([]);
    const ready = prepared as Extract<VizPrepared, { status: 'ready' }>;
    const first = ready.land();
    expect(ready.land()).toBe(first);
    expect(await first).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(r.session.commits('anywhere')).toHaveLength(1);
  });
});

describe('what the host states at the land is handed on to the port', () => {
  const yes = { by: 'user', approver: 'reviewer-7' } as const;
  /** `onScreen` straight over the library's own port: nothing between them. */
  function direct() {
    const pointer = createPointer({ stage: recordingStage([]), where: scriptedWhere([], () => FOUND), frames: null, reducedMotion: () => false, start: { x: 0, y: 0 } });
    const session = buildDashboard(DEF).createSession();
    return { session, port: onScreen(vizAsTools(session, { gestures: ['clear_all'] }), { pointer, views: (id) => VIEWS[id] }) };
  }
  const held = (prepared: VizPrepared) => prepared as Extract<VizPrepared, { status: 'ready' }>;

  it('an approval is recorded on the commit the shown act lands', async () => {
    const { session, port } = direct();
    const prepared = held(await port.prepare('viz.dispatch', PICK, { toolCallId: 'call-5' }));
    const result = await prepared.land({ approval: yes });
    expect(result).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(session.log.records).toHaveLength(1);
    expect(session.log.records[0]).toMatchObject({ approval: yes, agentCall: { toolCallId: 'call-5' }, cause: { requestedBy: 'agent' } });
    // the agent's answer says who KIND approved, never the host's label
    expect((result as { commit: { approval: unknown } }).commit.approval).toEqual({ by: 'user' });
    expect(JSON.stringify(result)).not.toContain('reviewer-7');
  });

  it.each([
    ['not an actor', { approval: { by: 'nobody' } }],
    ['an extra key', { approval: { by: 'user', commit: 's1' } }],
    ['a getter', Object.defineProperty({}, 'approval', { enumerable: true, get: () => { throw new Error('ran'); } })],
    ['options that cannot be read', new Proxy({}, { getOwnPropertyDescriptor: () => { throw new Error('ran'); } })],
  ])('an approval that cannot be read (%s) is the port\'s own refusal: nothing is shown, nothing lands, and the call stays open', async (_name, options) => {
    const r = rig();
    const prepared = held(await r.port.prepare('viz.dispatch', PICK));
    const refused = await prepared.land(options as never);
    // word for word what the port answers, with no `shown`: nothing was drawn for it
    expect(refused).toEqual(await held(await r.plain.prepare('viz.dispatch', PICK)).land(options as never));
    expect(refused).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    expect(r.log).toEqual([]);
    expect(r.session.log.records).toEqual([]);
    expect(r.session.gaps()).toEqual([]);
    // the call can still be landed, as on the port: it is then shown once, and lands once
    const says = SHOWN(placed(PICK));
    expect(await prepared.land()).toMatchObject({ ok: true, shown: { status: 'shown', says } });
    expect(r.log).toEqual(['clear', 'where first', `highlight 30,30,20,20: ${says}`, 'land dispatch']);
    expect(r.session.log.records).toHaveLength(1);
    expect(r.session.log.records[0]).not.toHaveProperty('approval');
  });

  it('after an approval that cannot be read, a land with a good one is shown once and recorded', async () => {
    const r = rig();
    const prepared = held(await r.port.prepare('viz.dispatch', PICK));
    expect(await prepared.land({ approval: { by: 'nobody' } } as never)).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'approval.by must be one of user|agent|system' });
    expect(await prepared.land({ approval: yes })).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(drawnLines(r.log)).toHaveLength(3);
    expect(r.session.log.records.map((record) => record.approval)).toEqual([yes]);
  });

  it('a land with no approval, then a land that states one: the port\'s ALREADY_LANDED, never the first answer again', async () => {
    const r = rig();
    const prepared = held(await r.port.prepare('viz.dispatch', PICK));
    const first = prepared.land();
    expect(await first).toMatchObject({ ok: true, shown: { status: 'shown' } });
    const drawn = drawnLines(r.log);
    const later = await prepared.land({ approval: { by: 'user' } });
    expect(later).toEqual({ ok: false, reason: 'ALREADY_LANDED', detail: 'the land of this call was started before, without this approval: the approval is recorded nowhere, and the call was not landed again' });
    // nothing was shown again, and the record holds the one commit, with no approval
    expect(drawnLines(r.log)).toEqual(drawn);
    expect(r.session.log.records).toHaveLength(1);
    expect(r.session.log.records[0]).not.toHaveProperty('approval');
    // a repeat of the same call is the kept answer
    expect(prepared.land()).toBe(first);
  });

  it('a land with an approval, then lands that state the same, none, or another', async () => {
    const r = rig();
    const prepared = held(await r.port.prepare('viz.dispatch', PICK));
    const first = prepared.land({ approval: yes });
    // the same statement and no statement are a repeat of the same call
    expect(prepared.land({ approval: { ...yes } })).toBe(first);
    expect(prepared.land()).toBe(first);
    // another approver, or another kind of actor, asked while the first is still in its turn: the port's answer, after it
    const others = [prepared.land({ approval: { by: 'user', approver: 'someone-else' } }), prepared.land({ approval: { by: 'system', approver: 'reviewer-7' } }), prepared.land({ approval: { by: 'user' } })];
    expect(await first).toMatchObject({ ok: true, shown: { status: 'shown' } });
    for (const other of others) expect(await other).toMatchObject({ ok: false, reason: 'ALREADY_LANDED' });
    expect(drawnLines(r.log)).toHaveLength(3);
    expect(r.session.log.records.map((record) => record.approval)).toEqual([yes]);
  });

  it('a play that was stopped never reached the port: a later land that states an approval answers the kept NOT_LANDED, and nothing lands', async () => {
    const stop = new AbortController();
    const r = rig({ glide: true, signal: () => stop.signal });
    const prepared = held(await r.port.prepare('viz.dispatch', PICK));
    const first = prepared.land();
    const later = prepared.land({ approval: yes });
    await vi.waitFor(() => expect(r.log).toContain('where first'));
    stop.abort();
    const stopped = NOT_LANDED({ status: 'stopped', says: said.stopped(placed(PICK).target) });
    expect(await first).toEqual(stopped);
    // it says nothing landed, so the approval is taken as recorded nowhere; the port is not asked to land off screen
    expect(await later).toEqual(stopped);
    expect(await prepared.land({ approval: yes })).toEqual(stopped);
    expect(r.log.filter((line) => line.startsWith('land'))).toEqual([]);
    expect(r.session.log.records).toEqual([]);
  });

  it('a land that rejected: before the port was reached, a later approval rejects the same; after it, the port answers', async () => {
    const session = buildDashboard(DEF).createSession();
    let lookups = 0;
    const views = (id: string): ViewOnScreen | undefined => {
      lookups += 1;
      if (lookups === 1) throw new Error('the lookup broke');
      return VIEWS[id];
    };
    const port = onScreen(vizAsTools(session), { pointer: createPointer({ stage: recordingStage([]), where: () => FOUND, frames: null }), views });
    const unreached = held(await port.prepare('viz.dispatch', PICK));
    await expect(unreached.land()).rejects.toThrow('the lookup broke');
    await expect(unreached.land({ approval: yes })).rejects.toThrow('the lookup broke');
    expect(session.log.records).toEqual([]);

    const reached = held(await port.prepare('viz.dispatch', PICK));
    const dispatch = session.dispatch.bind(session);
    vi.spyOn(session, 'dispatch').mockImplementationOnce(() => { throw new Error('the session is gone'); }).mockImplementation(dispatch);
    await expect(reached.land()).rejects.toThrow('the session is gone');
    // the port was asked to land and failed: what landed is not known, and its answer says the approval is recorded nowhere
    expect(await reached.land({ approval: yes })).toMatchObject({ ok: false, reason: 'ALREADY_LANDED' });
    expect(session.log.records).toEqual([]);
  });

  it('an approval the port has no place for is its NOTHING_TO_APPROVE, and the call can still be landed with none', async () => {
    const r = rig();
    const read = held(await r.port.prepare('viz.whats_here', {}));
    const refused = await read.land({ approval: yes });
    expect(refused).toEqual(await held(await r.plain.prepare('viz.whats_here', {})).land({ approval: yes }));
    expect(refused).toMatchObject({ ok: false, reason: 'NOTHING_TO_APPROVE' });
    expect(await read.land()).toMatchObject({ ok: true, views: expect.anything() });
    // an act that lands no commit: refused in the port's words with what was drawn for it, and landed with none
    const toView = held(await r.port.prepare('viz.dispatch', { verb: 'navigate', viewId: 'bar' }));
    const drawn = drawnLines(r.log);
    expect(await toView.land({ approval: yes })).toMatchObject({ ok: false, reason: 'NOTHING_TO_APPROVE', shown: { status: 'no-place' } });
    expect(await toView.land()).toMatchObject({ ok: true, shown: { status: 'no-place' } });
    // a navigate to a view has no place: nothing was drawn for either
    expect(drawnLines(r.log)).toEqual(drawn);
    expect(r.session.log.records).toEqual([]);
  });

  it('with no approval the land is the land it was: no approval anywhere in the record', async () => {
    const { session, port } = direct();
    expect(await held(await port.prepare('viz.dispatch', PICK)).land()).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(session.log.records).toHaveLength(1);
    expect(JSON.stringify(session.log.records)).not.toContain('approval');
  });

  it('an approval of clear_all is recorded on its one commit, and one on a read is refused in the port\'s words', async () => {
    const { session, port } = direct();
    await port.call('viz.dispatch', PICK);
    await port.call('viz.dispatch', BRUSH);
    const cleared = held(await port.prepare('viz.clear_all', {}));
    expect(await cleared.land({ approval: yes })).toMatchObject({ ok: true });
    expect(session.log.records.slice(2).map((record) => record.approval)).toEqual([yes]);
    const read = held(await port.prepare('viz.whats_here', {}));
    expect(await read.land({ approval: yes })).toMatchObject({ ok: false, reason: 'NOTHING_TO_APPROVE' });
  });

  it('`decline` and `stale` are the port\'s own: a decline is recorded, lands nothing, and the land then answers it', async () => {
    const { session, port } = direct();
    const prepared = held(await port.prepare('viz.dispatch', PICK));
    expect(prepared.stale!()).toBe(false);
    expect(prepared.decline!({ by: 'user', reason: 'not now' })).toMatchObject({ ok: false, reason: 'DECLINED' });
    expect(session.gaps().map((gap) => [gap.code, gap.detail])).toEqual([['declined', 'declined by user: "not now"']]);
    expect(await prepared.land({ approval: yes })).toMatchObject({ ok: false, reason: 'DECLINED', shown: { status: 'shown' } });
    expect(session.log.records).toEqual([]);
  });
});

describe('the wrapped port', () => {
  const CALLS: readonly (readonly [string, unknown?])[] = [
    ['viz.whats_here'], ['viz.dispatch', BRUSH], ['viz.dispatch', { verb: 'nope' }], ['viz.dispatch', NOTE],
    ['viz.bookmark', { label: 'b' }], ['viz.fork', { fromCommitId: 's1' }], ['viz.nothing'],
  ];

  it('P1 holds for it too: `call` answers what `prepare` then `land` answers, and the sessions agree', async () => {
    const one = rig();
    const other = rig();
    for (const [name, args] of CALLS) {
      const prepared = await other.port.prepare(name, args);
      const viaPrepare = prepared.status === 'ready' ? await prepared.land() : (prepared as { result: VizToolResult }).result;
      expect(withoutTimes(viaPrepare)).toBe(withoutTimes(await one.port.call(name, args)));
    }
    expect(JSON.stringify(other.session.commits('anywhere'))).toBe(JSON.stringify(one.session.commits('anywhere')));
    expect(other.log).toEqual(one.log);
  });

  it('serves the same tools, and hands on what the inner port offers beside them', () => {
    const r = rig();
    expect(r.port.tools()).toEqual(r.inner.tools());
    const history = { name: 'viz.selection_changes', read: () => '{}', dispose: () => undefined };
    const paging = { dispose: () => undefined };
    const extras = onScreen({ ...r.inner, selectionHistory: history, pathEventPaging: paging }, { pointer: createPointer({ stage: recordingStage() }), views: () => undefined });
    expect(extras.selectionHistory).toBe(history);
    expect(extras.pathEventPaging).toBe(paging);
    expect('selectionHistory' in r.port).toBe(false);
  });

  it('a status this version does not know is handed on by `prepare` and not landed by `call`', async () => {
    const later = { status: 'waiting', ask: 'a person' } as unknown as VizPrepared;
    const inner: Port = { tools: () => [], prepare: async () => later, call: async () => ({}) };
    const port = onScreen(inner, { pointer: createPointer({ stage: recordingStage() }), views: () => undefined });
    expect(await port.prepare('viz.dispatch')).toBe(later);
    expect(await port.call('viz.dispatch')).toEqual({ ok: false, reason: 'NOT_LANDED', detail: notLandedDetail(undefined) });
  });

  it('the default landOn is the pointer\'s', async () => {
    const r = rig({ where: () => ({ found: false, status: 'not-seen', says: 'covered' }) });
    expect(LANDS_ON).toContain('not-seen');
    expect(await r.port.call('viz.dispatch', BRUSH)).toMatchObject({ ok: true, shown: { status: 'not-seen', says: 'covered' } });
  });
});

describe('`shown` and `NOT_LANDED` collide with nothing a tool answers', () => {
  it('no result of any tool, refusals included, has a `shown` key or the reason `NOT_LANDED`', async () => {
    const session = buildDashboard(DEF).createSession();
    const port = vizAsTools(session, { chartKinds: true });
    const spec = { mark: 'point', encoding: { x: { field: 'price', type: 'quantitative' }, y: { field: 'rating', type: 'quantitative' } } };
    const CALLED: readonly (readonly [string, unknown?, unknown?])[] = [
      ['viz.whats_here'], ['viz.whats_here', { of: ['views'] }], ['viz.whats_here', { unlisted: 1 }],
      ['viz.dispatch', BRUSH], ['viz.dispatch', PICK], ['viz.dispatch', NOTE], ['viz.dispatch', { verb: 'nope' }],
      ['viz.dispatch', { verb: 'select', viewId: 'ghost', field: 'price', value: 1 }], ['viz.dispatch', BRUSH, { toolCallId: '' }],
      ['viz.dispatch', { verb: 'navigate', viewId: 'bar' }], ['viz.dispatch', { verb: 'reencode', viewId: 'bar', channel: 'x', field: 'price' }],
      ['viz.declare_analysis', { analysisId: 'nothing' }], ['viz.declare_analysis', { analysisId: 'x', def: 5 }],
      ['viz.why', { target: 'price' }], ['viz.why', { target: 5 }],
      ['viz.fork', { fromCommitId: 's1' }], ['viz.fork', { fromCommitId: 'nowhere' }],
      ['viz.bookmark', { label: 'b' }], ['viz.bookmark', {}],
      ['viz.paths', { action: 'list' }], ['viz.paths', { action: 'rename', name: 'main', newName: 'trunk' }], ['viz.paths', { action: 'switch' }],
      ['viz.compare', { a: 's1', b: 's2' }], ['viz.compare', { a: 's1' }],
      ['viz.chart_kinds', {}], ['viz.chart_kinds', { kind: 'point' }],
      ['viz.propose_chart', { id: 'p', spec }], ['viz.propose_chart', { id: 'p', spec: 5 }],
      ['viz.nothing'],
    ];
    const keys = new Set<string>();
    for (const [name, args, context] of CALLED) {
      const result = await port.call(name, args, context as never);
      for (const key of Object.keys(result)) keys.add(key);
      expect(result['reason']).not.toBe('NOT_LANDED');
    }
    // every tool was asked
    expect(new Set(CALLED.map(([name]) => name))).toEqual(new Set([...port.tools().map((tool) => tool.name), 'viz.nothing']));
    expect(keys.has('shown')).toBe(false);
    expect(keys.size).toBeGreaterThan(10);
  });

  /** The reads that read their own grant first: each port, and calls that answer and refuse. */
  const GRANTED: Readonly<Record<string, () => { readonly port: Port; readonly calls: readonly (readonly [string, unknown?, (() => unknown)?])[] }>> = {
    'selection_changes': () => {
      const session = buildDashboard(DEF).createSession();
      const grant = Object.freeze({ session, revision: 'catalog', reader: 'agent' as const, allows: () => true });
      return {
        port: vizAsTools(session, { as: 'agent', selectionHistory: () => grant }),
        calls: [['viz.selection_changes', { mode: 'rebaseline' }], ['viz.dispatch', PICK], ['viz.selection_changes', { mode: 'changes' }],
          ['viz.selection_changes', { mode: 'sideways' }], ['viz.selection_changes', 5]],
      };
    },
    'selection_changes with no grant': () => {
      const session = buildDashboard(DEF).createSession();
      return { port: vizAsTools(session, { as: 'agent', selectionHistory: () => undefined as never }), calls: [['viz.selection_changes', { mode: 'changes' }]] };
    },
    'the budgeted whats_here': () => {
      const session = buildDashboard(DEF).createSession();
      const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true } as const);
      return {
        port: vizAsTools(session, { overviewMaxBytes: 1_000_000, readPosition: () => grant }),
        calls: [['viz.whats_here', {}], ['viz.whats_here', 5], ['viz.whats_here', { unlisted: 1 }], ['viz.whats_here', {}, () => ({ toolCallId: '' })]],
      };
    },
    'the budgeted whats_here with no grant, and the smallest budget': () => {
      const session = buildDashboard(DEF).createSession();
      const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true } as const);
      const none = vizAsTools(session, { overviewMaxBytes: 1_000_000, readPosition: () => undefined as never });
      const tiny = vizAsTools(session, { overviewMaxBytes: 50, readPosition: () => grant });
      return {
        port: { tools: () => none.tools(), prepare: none.prepare, call: (name: string, args?: unknown, context?: VizToolCallContext) => (args === 'tiny' ? tiny.call(name, {}, context) : none.call(name, args, context)) },
        calls: [['viz.whats_here', {}], ['viz.whats_here', 'tiny']],
      };
    },
    'path-event pages': () => {
      const session = buildDashboard(DEF).createSession();
      const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true, pathEvents: true } as const);
      return {
        port: vizAsTools(session, { overviewMaxBytes: 1_000_000, pathEventPaging: true, readPosition: () => grant }),
        calls: [['viz.dispatch', BRUSH], ['viz.paths', { action: 'events' }], ['viz.paths', { action: 'events', after: 'nowhere' }],
          ['viz.paths', { action: 'list' }], ['viz.paths', { unlisted: 1 }], ['viz.whats_here', {}]],
      };
    },
    'acts pages': () => {
      const session = buildDashboard(DEF).createSession();
      const history = openOrderedHistory(session, { stream: 'demo', generation: 'one', dataRevision: '1' });
      const grant = { session, reader: 'local-agent', revision: '1', allows: () => true };
      let state: ReaderState | undefined;
      const store: ReaderStore = { transaction: (_key, apply) => apply({
        read: () => state, write: (next) => { state = next; }, accepted: () => undefined, rememberAcceptance: () => {},
      }) };
      const reader = openHistoryReader(history, store, () => grant);
      const issued = (): unknown => {
        reader.qualify();
        return { toolCallId: 'call-1', historyDeliveryId: reader.issue()! };
      };
      return {
        port: vizAsTools(session, { acts: { page: reader.page.bind(reader) } }),
        calls: [['viz.dispatch', BRUSH], ['viz.whats_here', { of: ['acts'] }, issued], ['viz.whats_here', { of: ['acts'] }],
          ['viz.whats_here', { of: ['acts'] }, () => ({ toolCallId: 'call-2', historyDeliveryId: 'not-issued' })], ['viz.whats_here', { of: ['views'] }]],
      };
    },
  };

  for (const [name, open] of Object.entries(GRANTED)) {
    it(`${name}: no answer, refusals included, has a \`shown\` key or the reason \`NOT_LANDED\``, async () => {
      const { port, calls } = open();
      const keys = new Set<string>();
      for (const [tool, args, context] of calls) {
        const result = await port.call(tool, args, context?.() as VizToolCallContext | undefined);
        for (const key of Object.keys(result)) keys.add(key);
        expect(result['reason']).not.toBe('NOT_LANDED');
      }
      expect(keys.has('shown')).toBe(false);
      expect(keys.size).toBeGreaterThan(0);
    });
  }
});
