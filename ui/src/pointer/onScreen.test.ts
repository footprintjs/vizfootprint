/**
 * A TOOL CALL ON SCREEN — `onScreen(port, options)` over a real agent port, the pointer driven by the fakes.
 *
 * | case                                                   | drawn                         | lands         | result                                                  |
 * |--------------------------------------------------------|-------------------------------|---------------|---------------------------------------------------------|
 * | refused at prepare                                     | nothing                       | no            | the refusal, unchanged                                  |
 * | ready, no `act` (a read)                               | nothing                       | yes           | unchanged, no `shown` key                               |
 * | `act` placed; play ends `pressed` or `shown`           | the play                      | at the press  | the tool's result plus `shown: { status, says }`        |
 * | `placementOf` has no placement                         | nothing                       | yes           | result plus `shown: { status: 'no-place', reason, says }`|
 * | …and `landOn` leaves `no-place` out, or a stop         | nothing                       | NO            | `NOT_LANDED` with `shown`                                |
 * | play ends `no-place`, `not-seen` or `moved`, in landOn | as the pointer does           | yes           | result plus `shown`                                     |
 * | play ends outside `landOn`, `stopped` or `overtaken`   | as the pointer does           | NO            | `{ ok: false, reason: 'NOT_LANDED', shown }`            |
 * | the session refuses at the land                        | the play ran                  | (refused)     | the session's refusal plus `shown`                      |
 * | `reveal` given and the act names a view                | `reveal` awaited first; a throw or rejection is let go |  |                                         |
 * | calls arrive together                                  | one at a time, in arrival order, reads included        |  | results in call order                   |
 * | the host's signal stops a call                         | `stopped`                     | no            | `NOT_LANDED`; the next call goes on                     |
 */
import { describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools, type DashboardDef, type VizPrepared, type VizToolResult, type VizToolsPort } from 'vizfootprint/agent';
import type { InteractionSession } from 'vizfootprint/session';
import { locatePort, type ScreenBox, type ScreenPoint } from '../contract/locate.js';
import { handFrames, recordingStage, runFrames, scriptedWhere, type HandFrames } from './fakes.coverage.helpers.js';
import { said } from './words.js';
import { createPointer, LANDS_ON, onScreen, placementOf, type LandingStatus, type OnScreenOptions, type Placement, type Spot, type ViewOnScreen } from './index.js';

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
  readonly inner: VizToolsPort;
  /** The same tools over a second session, never shown: what the plain port answers. */
  readonly plain: VizToolsPort;
  readonly port: VizToolsPort;
  readonly frames: HandFrames;
}

/** Every land of the inner port is logged, so the log reads as the order of play and landing. */
function logged(port: VizToolsPort, log: string[]): VizToolsPort {
  return {
    tools: () => port.tools(),
    async prepare(name, args, context) {
      const prepared = await port.prepare(name, args, context);
      if (prepared.status !== 'ready') return prepared;
      return { ...prepared, land: () => (log.push(`land ${prepared.tool}`), prepared.land()) };
    },
    call: (name, args, context) => port.call(name, args, context),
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
  return { log, session, inner, plain: vizAsTools(buildDashboard(DEF).createSession()), port, frames };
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
    expect(await r.port.call('viz.dispatch', NOTE)).toEqual({ ok: false, reason: 'NOT_LANDED', shown: { status: 'stopped', says: said.stoppedWithNoPlace() } });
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
      expect(refused).toEqual({ ok: false, reason: 'NOT_LANDED', shown: { status, says: expect.any(String) } });
      expect(strict.log.some((line) => line.startsWith('land'))).toBe(false);
      expect(strict.session.commits('anywhere')).toEqual([]);
    });
  }

  it('the session refuses at the land: the play ran, and the result is its refusal plus `shown`', async () => {
    const r = rig();
    const ghost = { verb: 'select', viewId: 'ghost', field: 'price', value: 60 };
    const result = await r.port.call('viz.dispatch', ghost);
    expect(result).toEqual({ ...(await r.plain.call('viz.dispatch', ghost)), shown: { status: 'shown', says: SHOWN(placed(ghost)) } });
    expect(result['ok']).toBe(false);
    expect(r.log.slice(-2)).toEqual([`highlight 30,30,20,20: ${SHOWN(placed(ghost))}`, 'land dispatch']);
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
    expect(await first).toEqual({ ok: false, reason: 'NOT_LANDED', shown: { status: 'stopped', says: said.stopped(placed(PICK).target) } });
    expect(await settled(r.frames, second)).toMatchObject({ ok: true, shown: { status: 'pressed' } });
    expect(r.log.filter((line) => line.startsWith('land'))).toEqual(['land dispatch']);
    expect(r.session.commits('anywhere')).toMatchObject([{ kind: 'interval' }]);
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
    expect(await call).toEqual({ ok: false, reason: 'NOT_LANDED', shown: { status: 'overtaken', says: said.overtaken(placed(PICK).target) } });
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

  it('is not asked for an act that names no view', async () => {
    const reveal = vi.fn();
    const r = rig({ reveal });
    await r.port.call('viz.bookmark', { label: 'here' });
    expect(reveal).not.toHaveBeenCalled();
    expect(r.log).toContain('where first');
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
    const inner: VizToolsPort = { tools: () => [], prepare: async () => later, call: async () => ({}) };
    const port = onScreen(inner, { pointer: createPointer({ stage: recordingStage() }), views: () => undefined });
    expect(await port.prepare('viz.dispatch')).toBe(later);
    expect(await port.call('viz.dispatch')).toEqual({ ok: false, reason: 'NOT_LANDED' });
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
});
