/**
 * A PERSON'S YES OR NO ON SCREEN — `onScreen(port, { ask })` over a real agent port (and hand-built ports for the
 * doors a port may lack), the pointer driven by the fakes. The pointer's own log pins what was drawn.
 *
 * | case                                                       | drawn                                            | lands                     | result                                                         |
 * |------------------------------------------------------------|--------------------------------------------------|---------------------------|----------------------------------------------------------------|
 * | no `ask`                                                   | as before (every other test file, unchanged)     | as before                 | as before                                                      |
 * | yes                                                        | the wait (arrow, label), then the press          | at the press, approved    | the tool's result plus `shown: pressed`                        |
 * | yes, no glide                                              | the wait, then the highlight                     | at the highlight          | plus `shown: shown`                                            |
 * | no, the port has `decline`                                 | the wait, then the declined words; NO press      | NO; a `declined` gap      | the port's `DECLINED` plus `shown: declined`                   |
 * | no, the port has no `decline`                              | the wait, then the declined words                | NO; nothing recorded      | `NOT_LANDED`, `declinedNowhere`, `shown: declined`             |
 * | no, which the port cannot read                             | the not-answered words                           | NO; nothing recorded      | the port's `PAYLOAD_INVALID` plus `shown: not-answered`        |
 * | no answer: `askWithin` passes, `ask` throws or rejects, or any hostile answer | the not-answered words        | NO; nothing recorded      | `NOT_LANDED`, `notAnswered`, `shown: not-answered`; the ask's signal aborts |
 * | the host's stop, a dispose, another act on the pointer     | nothing more                                     | NO                        | `NOT_LANDED`, `stopped` / `overtaken`; the ask's signal aborts |
 * | yes, and the session moved on the way (S3)                 | NO press: the session-moved words                | NO; nothing recorded      | `NOT_LANDED`, `sessionMoved`, `shown: moved`                   |
 * | yes, the port has no `stale` (S8)                          | a highlight, NO press                            | yes, approved             | plus `shown: shown`, reason `cannot-tell-moved`                |
 * | an act with no place                                       | nothing; the ask still happens                   | yes, approved             | plus `shown: no-place`                                         |
 * | …and `landOn` leaves `no-place` out                        | nothing; NOT asked                               | NO                        | `NOT_LANDED`, `no-place`                                       |
 * | yes on a call that lands no commit                         | as its act is                                    | yes, with no approval     | `says` adds that the yes is recorded nowhere                   |
 * | `land({ approval })` beside `ask`                          | nothing                                          | NO                        | `PAYLOAD_INVALID` (`oneSource`); the call stays open           |
 * | a read; a call that only looks                             | as before; NOT asked                             | yes                       | as before                                                      |
 * | a list with an act                                         | items pointed at, the last asked                 | after the yes             | plus `shown.items`                                             |
 * | `prepare(held)`: a call the host prepared on the port      | as any call                                      | once                      | the port's `prepare` is not asked again                        |
 * | a second call while an ask waits                           | after the first ends                             | in order                  | each its own                                                   |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools, type DashboardDef, type VizLandOptions, type VizPrepare, type VizPrepared, type VizShowing, type VizToolCallContext, type VizToolResult, type VizToolsPort } from 'vizfootprint/agent';
import type { DispatchAction, InteractionSession } from 'vizfootprint/session';
import { locatePort, type ScreenBox } from '../contract/locate.js';
import { readAnswer } from './ask.js';
import { handFrames, recordingStage, runFrames, scriptedWhere, type HandFrames } from './fakes.coverage.helpers.js';
import { ASKED_DETAIL, notLandedDetail, said } from './words.js';
import { createPointer, onScreen, placementOf, type OnScreenAnswer, type OnScreenAsking, type OnScreenOptions, type OnScreenPort, type Placement, type Pointer, type Spot, type ViewOnScreen } from './index.js';
import { allCalculations } from 'vizfootprint/calculations';

type Port = VizToolsPort & VizPrepare;

const ROWS = Array.from({ length: 12 }, (_, i) => ({ id: `d${i}`, category: ['A', 'B', 'C'][i % 3]!, price: 50 + 3 * i }));
const DEF: DashboardDef = {
  meta: { title: 'shop' },
  data: { data: { rows: ROWS } },
  actors: { scatter: { actor: 'user', label: 'Price' }, bar: { actor: 'user', label: 'Category' } },
  encodings: [
    { viewId: 'scatter', chartKind: 'point', channels: ['x'], initial: { x: 'price' } },
    { viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } },
  ],
};
const VIEWS: Readonly<Record<string, ViewOnScreen>> = {
  scatter: { locate: locatePort(), element: '#scatter', shows: { x: 'price' }, rowField: 'id' },
  bar: { locate: locatePort(), element: '#bar', shows: { x: 'category' }, bands: ['x'] },
};
const views = (id: string): ViewOnScreen | undefined => VIEWS[id];

const BOX: ScreenBox = { left: 30, top: 30, width: 20, height: 20 };
const FOUND: Spot = { found: true, box: BOX, from: { x: 40, y: 40 }, to: { x: 40, y: 40 } };

const PICK = { verb: 'select', viewId: 'bar', field: 'category', value: 'B' };
const OTHER_PICK = { verb: 'select', viewId: 'bar', field: 'category', value: 'C' };
const NOTE = { verb: 'annotate', target: 'scatter', note: 'a note' };
const TO_VIEW = { verb: 'navigate', viewId: 'bar' };
const YES: OnScreenAnswer = { approval: { by: 'user', approver: 'the analyst' } };
const NO: OnScreenAnswer = { decline: { by: 'user', approver: 'the analyst', reason: 'not B' } };

const placed = (act: Record<string, unknown>): Placement => {
  const answer = placementOf(act as never, views);
  if (!answer.placed) throw new Error('expected a placement');
  return answer.placement;
};
const PICK_AT = placed(PICK);

/** What a port hands a prepared call, with what the tests take away from it. */
interface Doors {
  readonly stale?: false;
  readonly decline?: false;
}

/** The port, with every land and decline logged; `doors` takes `stale` or `decline` away, as a hand-built port may lack them. */
function logged(port: Port, log: string[], doors: Doors = {}, prepares?: { count: number }): Port {
  return {
    tools: () => port.tools(),
    async prepare(name: string, args?: unknown, context?: VizToolCallContext) {
      if (prepares !== undefined) prepares.count += 1;
      const prepared = await port.prepare(name, args, context);
      if (prepared.status !== 'ready') return prepared;
      const { stale, decline, ...rest } = prepared;
      return {
        ...rest,
        land: (options?: VizLandOptions) => (log.push(`land ${prepared.tool}${options?.approval !== undefined ? ` approved by ${options.approval.by}` : ''}`), prepared.land(options)),
        ...(doors.stale !== false && stale !== undefined ? { stale } : {}),
        ...(doors.decline !== false && decline !== undefined ? { decline: (options: Parameters<NonNullable<typeof decline>>[0]) => (log.push('decline'), decline(options)) } : {}),
      };
    },
    call: (name: string, args?: unknown, context?: VizToolCallContext) => port.call(name, args, context),
  };
}

interface Rig {
  readonly log: string[];
  readonly session: InteractionSession;
  readonly port: OnScreenPort;
  readonly inner: Port;
  readonly frames: HandFrames;
  readonly pointer: Pointer;
  readonly asked: OnScreenAsking[];
  readonly prepares: { count: number };
}

interface RigOptions extends Partial<Omit<OnScreenOptions, 'pointer' | 'views'>> {
  readonly glide?: boolean;
  /** A stage that can light a group of rows together (logged as `rings <count> <words>`). Default: it cannot. */
  readonly rings?: boolean;
  readonly where?: (ask: 'first' | 'again', placement: Placement, session: InteractionSession) => Spot;
  readonly doors?: Doors;
  /** The person's answer; logged as `ask` when asked. Default: the yes. */
  readonly answer?: (asking: OnScreenAsking, session: InteractionSession) => Promise<OnScreenAnswer>;
}

function rig(options: RigOptions = {}): Rig {
  const log: string[] = [];
  const frames = handFrames();
  const session = buildDashboard(DEF, { analyses: allCalculations }).createSession();
  const pointer = createPointer({
    stage: options.rings === true
      ? Object.assign(recordingStage(log), { highlightMany: (boxes: readonly unknown[], text: string) => void log.push(`rings ${boxes.length} ${text}`) })
      : recordingStage(log),
    where: scriptedWhere(log, (ask, placement) => (options.where ?? (() => FOUND))(ask, placement, session)),
    frames: options.glide === true ? frames : null,
    reducedMotion: () => false,
    start: { x: 0, y: 0 },
  });
  const asked: OnScreenAsking[] = [];
  const prepares = { count: 0 };
  const inner = logged(vizAsTools(session), log, options.doors, prepares);
  const { glide: _glide, rings: _rings, where: _where, doors: _doors, answer, ...rest } = options;
  const ask = async (asking: OnScreenAsking): Promise<OnScreenAnswer> => {
    log.push('ask');
    asked.push(asking);
    return (answer ?? (async () => YES))(asking, session);
  };
  return { log, session, port: onScreen(inner, { pointer, views, ask, ...rest }), inner, frames, pointer, asked, prepares };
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

/** A promise the test answers itself. */
function deferred<T>(): { readonly promise: Promise<T>; readonly answer: (value: T) => void } {
  let answer!: (value: T) => void;
  const promise = new Promise<T>((resolve) => (answer = resolve));
  return { promise, answer };
}

/** The person acts on the session aside: one commit, which moves where the session stands. */
const personActs = (session: InteractionSession) => session.dispatch({ verb: 'select', viewId: 'scatter', field: 'price', value: 53, cause: { requestedBy: 'user', computedBy: 'user' } } as unknown as DispatchAction, { as: 'user' });
const commits = (session: InteractionSession) => session.commits('anywhere');
const declinedGaps = (session: InteractionSession) => session.gaps().filter((gap) => gap.code === 'declined');
const pressed = (log: readonly string[]): string[] => log.filter((line) => line.startsWith('press '));

afterEach(() => {
  vi.useRealTimers();
});

describe('a yes', () => {
  it('the pointer goes to the place and says it waits, the ask is awaited, then the press is drawn and the act lands with the approval', async () => {
    const r = rig({ glide: true });
    const result = await settled(r.frames, r.port.call('viz.dispatch', PICK));
    const asking = said.asking(PICK_AT.target);
    // the wait: arrow to the place, the words; then the ask; then the play: the press, and the land at it
    expect(r.log.filter((line) => !line.startsWith('arrow'))).toEqual([
      'clear', 'where first', `label ${asking}`, 'ask',
      'clear', 'where first', 'where again', 'press 40,40', 'land dispatch approved by user',
    ]);
    expect(result).toMatchObject({ ok: true, shown: { status: 'pressed', says: said.pressed(PICK_AT.target) } });
    expect(commits(r.session).at(-1)).toMatchObject({ approval: { by: 'user', approver: 'the analyst' } });
    // what the host's ask was handed: the tool, the frozen act, the words, a live signal
    const [given] = r.asked;
    expect(given).toMatchObject({ tool: 'dispatch', act: { verb: 'select', viewId: 'bar', value: 'B' }, words: asking });
    expect(given!.shows).toBeUndefined();
    expect(Object.isFrozen(given)).toBe(true);
    expect(Object.isFrozen(given!.act)).toBe(true);
    expect(given!.signal.aborted).toBe(false);
  });

  it('with no glide: the wait puts the arrow at the place, and the yes is the highlight', async () => {
    const r = rig();
    const result = await r.port.call('viz.dispatch', PICK);
    expect(r.log).toEqual([
      'clear', 'where first', 'arrow 40,40', `label ${said.asking(PICK_AT.target)}`, 'ask',
      'clear', 'where first', `highlight 30,30,20,20: ${said.shownInPlay(PICK_AT.target)}`, 'land dispatch approved by user',
    ]);
    expect(result).toMatchObject({ ok: true, shown: { status: 'shown' } });
  });

  it('an act the session\'s rules refuse now (the view does not exist) is refused before anyone is asked', async () => {
    const r = rig();
    const ghost = { verb: 'select', viewId: 'ghost', field: 'category', value: 'B' };
    const lookup = (id: string): ViewOnScreen | undefined => (id === 'ghost' ? VIEWS['bar'] : VIEWS[id]);
    const ask = vi.fn(async () => YES);
    const port = onScreen(r.inner, { pointer: r.pointer, views: lookup, ask });
    const result = await port.call('viz.dispatch', ghost);
    expect(result).toMatchObject({ ok: false, gap: { code: 'needs-view' } });
    expect(ask).not.toHaveBeenCalled();
    expect(r.log).toEqual([]);
    expect(commits(r.session)).toHaveLength(0);
  });

  it('a yes the session then refuses is the session\'s answer, with what was shown', async () => {
    const r = rig();
    vi.spyOn(r.session, 'dispatch').mockResolvedValueOnce({ ok: false, verb: 'select', rejection: { code: 'needs-backend-data', op: 'select', detail: 'the engine went away' } } as never);
    const result = await onScreen(r.inner, { pointer: r.pointer, views: (id) => VIEWS[id], ask: async () => YES }).call('viz.dispatch', PICK);
    expect(result).toMatchObject({ ok: false, shown: { status: 'shown' } });
    expect(commits(r.session)).toHaveLength(0);
  });
});

describe('a prepared row pick', () => {
  const pick = { verb: 'select', viewId: 'scatter', field: 'id', values: ['d2', 'd4'] };

  it('two visual presses have one approval and one landing', async () => {
    const r = rig({ glide: true });
    const result = await settled(r.frames, r.port.call('viz.dispatch', pick));
    expect(result).toMatchObject({ ok: true, shown: { status: 'pressed', says: 'Showing 0 of 2 selected rows. 2 not shown: "d2", "d4". Pressed 2 of 2 rows individually.' } });
    expect(r.log.filter(s => s.startsWith('press '))).toHaveLength(2);
    expect(r.log.filter(s => s.startsWith('land '))).toEqual(['land dispatch approved by user']);
    expect(r.asked).toHaveLength(1);
  });

  it('a port without a stale check points at the rows and reports both the count and its limit', async () => {
    const r = rig({ doors: { stale: false }, rings: true });
    const result = await r.port.call('viz.dispatch', pick);
    expect(result).toMatchObject({ ok: true, shown: { status: 'shown', reason: 'cannot-tell-moved', says: expect.stringContaining('Showing 2 of 2 selected rows.') } });
    expect(r.log.filter(s => s.startsWith('press '))).toHaveLength(0);
    // with no glide the two rows are lit together, as many rings as the words count
    expect(r.log.filter(s => s.startsWith('rings '))).toEqual(['rings 2 Showing 2 of 2 selected rows.']);
  });
});

describe('a no', () => {
  it('the port\'s decline records it: no press is drawn, the pointer says it was declined, and the result is the DECLINED answer', async () => {
    const r = rig({ glide: true, answer: async () => NO });
    const result = await settled(r.frames, r.port.call('viz.dispatch', PICK));
    const says = said.declined(PICK_AT.target);
    expect(pressed(r.log)).toEqual([]);
    expect(r.log.slice(-5)).toEqual(['ask', 'decline', 'clear', 'where first', `highlight 30,30,20,20: ${says}`]);
    expect(result).toMatchObject({ ok: false, reason: 'DECLINED', declined: { by: 'user', reason: 'not B' }, shown: { status: 'declined', says } });
    expect(JSON.stringify(result)).not.toContain('the analyst');
    expect(commits(r.session)).toHaveLength(0);
    expect(declinedGaps(r.session)).toHaveLength(1);
  });

  it('a port with no decline (S8): nothing lands, nothing is recorded, and the result says the no was recorded nowhere', async () => {
    const r = rig({ answer: async () => NO, doors: { decline: false } });
    const result = await r.port.call('viz.dispatch', PICK);
    const says = said.declined(PICK_AT.target);
    expect(result).toEqual({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.declinedNowhere, shown: { status: 'declined', says } });
    expect(r.log.slice(-3)).toEqual(['clear', 'where first', `highlight 30,30,20,20: ${says}`]);
    expect(r.log.some((line) => line.startsWith('land') || line === 'decline')).toBe(false);
    expect(commits(r.session)).toHaveLength(0);
    expect(r.session.gaps()).toHaveLength(0);
  });

  it('a no the port cannot read is no answer: the port\'s PAYLOAD_INVALID, nothing recorded, and the call can still be landed', async () => {
    // the person's no, with a label the port cannot take (1 to 256 characters)
    let answer: OnScreenAnswer = { decline: { by: 'user', approver: '' } };
    const r = rig({ answer: async () => answer });
    const prepared = await r.port.prepare('viz.dispatch', PICK);
    if (prepared.status !== 'ready') throw new Error('expected ready');
    const result = await prepared.land();
    expect(result).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID', shown: { status: 'not-answered', says: said.notAnswered('unreadable', PICK_AT.target) } });
    expect(r.session.gaps()).toHaveLength(0);
    expect(commits(r.session)).toHaveLength(0);
    answer = YES;
    // the kept answer is the one this land had; the port's call is still open, landed through the port's own door
    expect(await prepared.land()).toBe(result);
  });
});

describe('an answer that is not the person\'s', () => {
  it.each([
    ['a yes by the agent', { approval: { by: 'agent' } }],
    ['a yes by the system, with a label', { approval: { by: 'system', approver: 'the analyst' } }],
    ['a no by the agent', { decline: { by: 'agent', reason: 'not B' } }],
  ] as const)('%s is no answer: nothing lands, nothing is recorded, and the pointer says whose it was not', async (_, answer) => {
    const r = rig({ answer: async () => answer as unknown as OnScreenAnswer });
    const result = await r.port.call('viz.dispatch', PICK);
    expect(result).toEqual({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.notAnswered, shown: { status: 'not-answered', says: said.notAnswered('not-the-person', PICK_AT.target) } });
    expect(commits(r.session)).toHaveLength(0);
    expect(r.session.gaps()).toHaveLength(0);
    expect(r.log.filter((line) => line.startsWith('land') || line === 'decline')).toEqual([]);
  });

  it('a no is handed to the port as a plain copy of its own data: what was checked is what the port reads', async () => {
    let reads = 0;
    const no = { decline: { get by() { reads += 1; return reads === 1 ? 'user' : 'agent'; } } };
    expect(readAnswer(no)).toEqual({ kind: 'none', why: 'unreadable' });
    const copied = readAnswer({ decline: { by: 'user', reason: 'not B', [Symbol('x')]: 1 } });
    expect(copied).toEqual({ kind: 'no', decline: { by: 'user', reason: 'not B' } });
    expect(Object.isFrozen((copied as { decline: object }).decline)).toBe(true);
    const hidden = Object.defineProperty({ by: 'user' }, 'reason', { value: 'unseen', enumerable: false });
    expect(readAnswer({ decline: hidden })).toEqual({ kind: 'no', decline: { by: 'user' } });
    const hostile = new Proxy({}, { ownKeys: () => { throw new Error('no keys'); } });
    expect(readAnswer({ decline: hostile })).toEqual({ kind: 'none', why: 'unreadable' });
  });
});

describe('no answer', () => {
  it('the time limit passes: nothing lands, nothing is recorded, the ask\'s signal aborts, and the pointer says so', async () => {
    vi.useFakeTimers();
    const r = rig({ askWithin: 1000, answer: () => new Promise<OnScreenAnswer>(() => undefined) });
    const call = r.port.call('viz.dispatch', PICK);
    await vi.advanceTimersByTimeAsync(999);
    expect(r.asked[0]!.signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const result = await call;
    const says = said.notAnswered('time', PICK_AT.target);
    expect(result).toEqual({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.notAnswered, shown: { status: 'not-answered', says } });
    expect(r.asked[0]!.signal.aborted).toBe(true);
    expect(r.log.at(-1)).toBe(`highlight 30,30,20,20: ${says}`);
    expect(r.log.some((line) => line.startsWith('land'))).toBe(false);
    expect(commits(r.session)).toHaveLength(0);
    expect(r.session.gaps()).toHaveLength(0);
  });

  it.each([
    ['NaN', Number.NaN],
    ['less than 0', -5],
    ['0', 0],
  ])('askWithin %s is no wait: an answer that is not there at once is no answer', async (_, within) => {
    vi.useFakeTimers();
    const r = rig({ askWithin: within, answer: () => new Promise<OnScreenAnswer>((resolve) => setTimeout(() => resolve(YES), 1)) });
    const call = r.port.call('viz.dispatch', PICK);
    await vi.advanceTimersByTimeAsync(5);
    expect((await call)['shown']).toMatchObject({ status: 'not-answered', says: said.notAnswered('time', PICK_AT.target) });
  });

  it('past the longest host timer, the ask is waited with no timer (none is armed), as Infinity is', async () => {
    vi.useFakeTimers();
    const answer = deferred<OnScreenAnswer>();
    const r = rig({ askWithin: 2 ** 31, answer: () => answer.promise });
    const call = r.port.call('viz.dispatch', PICK);
    await vi.advanceTimersByTimeAsync(10);
    expect(vi.getTimerCount()).toBe(0);
    answer.answer(YES);
    expect((await call)['ok']).toBe(true);
  });

  it.each([
    ['throws', 'threw', (): Promise<OnScreenAnswer> => { throw new Error('no dialog'); }],
    ['rejects', 'threw', () => Promise.reject(new Error('no dialog'))],
  ] as const)('the ask %s: no answer, nothing lands, and its signal aborts', async (_, why, answer) => {
    const r = rig({ answer });
    const result = await r.port.call('viz.dispatch', PICK);
    expect(result).toEqual({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.notAnswered, shown: { status: 'not-answered', says: said.notAnswered(why, PICK_AT.target) } });
    expect(r.asked[0]!.signal.aborted).toBe(true);
    expect(commits(r.session)).toHaveLength(0);
  });

  // hostile answers, each read once as plain data: none runs a getter, none lands or records anything
  const getterRan = { yes: false };
  const HOSTILE: readonly (readonly [string, unknown])[] = [
    ['undefined', undefined],
    ['null', null],
    ['a number', 5],
    ['a word', 'yes'],
    ['a function', () => YES],
    ['an empty object', {}],
    ['a yes and a no at once', { ...YES, ...NO }],
    ['a yes behind a getter', Object.defineProperty({}, 'approval', { get: () => ((getterRan.yes = true), YES.approval), enumerable: true })],
    ['a no behind a getter', Object.defineProperty({}, 'decline', { get: () => ((getterRan.yes = true), { by: 'user' }), enumerable: true })],
    ['an inherited yes', Object.create(YES)],
    ['a proxy that throws when read', new Proxy({}, { getOwnPropertyDescriptor: () => { throw new Error('hostile'); } })],
    ['a yes by an unknown actor', { approval: { by: 'robot' } }],
    ['a yes of nothing', { approval: undefined }],
    ['a yes that is a word', { approval: 'user' }],
    ['a no that is a word', { decline: 'no' }],
    ['a no of null', { decline: null }],
  ];
  it.each(HOSTILE)('%s is no answer: nothing lands, nothing is recorded', async (_, raw) => {
    const r = rig({ answer: async () => raw as OnScreenAnswer });
    const result = await r.port.call('viz.dispatch', PICK);
    expect(result).toEqual({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.notAnswered, shown: { status: 'not-answered', says: said.notAnswered('unreadable', PICK_AT.target) } });
    expect(r.log.some((line) => line.startsWith('land') || line === 'decline')).toBe(false);
    expect(commits(r.session)).toHaveLength(0);
    expect(r.session.gaps()).toHaveLength(0);
    expect(getterRan.yes).toBe(false);
  });

  it('the reader, by its own oracle: an answer is a yes or a no exactly when it has one own data property of the two, of the right kind', () => {
    const kinds: Record<string, unknown> = { approval: YES.approval, decline: NO.decline, junk: 5 };
    // every subset of the three keys, each with a value of the right kind or a wrong one
    for (let mask = 0; mask < 8; mask++) {
      for (const right of [true, false]) {
        const raw: Record<string, unknown> = {};
        for (const [i, key] of Object.keys(kinds).entries()) if ((mask & (1 << i)) !== 0) raw[key] = right ? kinds[key] : 'wrong';
        const one = ('approval' in raw) !== ('decline' in raw);
        const expected = !one || !right ? 'none' : 'approval' in raw ? 'yes' : 'no';
        expect(readAnswer(raw).kind, JSON.stringify(raw)).toBe(expected);
      }
    }
  });
});

describe('the ask ended from outside: the host\'s stop, a dispose, another act', () => {
  it('the host\'s stop while the person is asked: nothing lands, the ask\'s signal aborts, and the next call goes on', async () => {
    const stop = new AbortController();
    const r = rig({ signal: () => stop.signal, answer: () => new Promise<OnScreenAnswer>(() => undefined) });
    const call = r.port.call('viz.dispatch', PICK);
    await vi.waitFor(() => expect(r.asked).toHaveLength(1));
    stop.abort();
    expect(await call).toEqual({ ok: false, reason: 'NOT_LANDED', detail: notLandedDetail('stopped'), shown: { status: 'stopped', says: said.stopped(PICK_AT.target) } });
    expect(r.asked[0]!.signal.aborted).toBe(true);
    expect(r.log.at(-1)).toBe('clear');
    expect(commits(r.session)).toHaveLength(0);
  });

  it('a dispose while the person is asked: nothing lands, the ask\'s signal aborts', async () => {
    const r = rig({ answer: () => new Promise<OnScreenAnswer>(() => undefined) });
    const call = r.port.call('viz.dispatch', PICK);
    await vi.waitFor(() => expect(r.asked).toHaveLength(1));
    r.pointer.dispose();
    expect((await call)['shown']).toEqual({ status: 'stopped', says: said.stopped(PICK_AT.target) });
    expect(r.asked[0]!.signal.aborted).toBe(true);
    expect(commits(r.session)).toHaveLength(0);
  });

  it('another act on the same pointer while the person is asked overtakes it: nothing lands, the ask\'s signal aborts, the newer act draws', async () => {
    const r = rig({ answer: () => new Promise<OnScreenAnswer>(() => undefined) });
    const call = r.port.call('viz.dispatch', PICK);
    await vi.waitFor(() => expect(r.asked).toHaveLength(1));
    r.pointer.point(placed(OTHER_PICK), 'the person points');
    expect((await call)['shown']).toEqual({ status: 'overtaken', says: said.overtaken(PICK_AT.target) });
    expect(r.asked[0]!.signal.aborted).toBe(true);
    expect(r.log.at(-1)).toBe('highlight 30,30,20,20: the person points');
    expect(commits(r.session)).toHaveLength(0);
  });

  it('a call already stopped is not asked', async () => {
    const stop = new AbortController();
    stop.abort();
    const r = rig({ signal: () => stop.signal });
    expect((await r.port.call('viz.dispatch', PICK))['shown']).toMatchObject({ status: 'stopped' });
    expect((await r.port.call('viz.dispatch', NOTE))['shown']).toEqual({ status: 'stopped', says: said.stoppedWithNoPlace() });
    expect(r.asked).toHaveLength(0);
  });

  it.each([
    ['an act with no place', NOTE, said.stoppedWithNoPlace()],
    ['an act whose place the page cannot find', PICK, said.stopped(PICK_AT.target)],
  ] as const)('a dispose while %s is asked: the ask\'s signal aborts, nothing lands, and the line is let go', async (_, act, says) => {
    const r = rig({ answer: () => new Promise<OnScreenAnswer>(() => undefined), where: () => (act === PICK ? { found: false, status: 'not-seen', says: 'covered' } : FOUND) });
    const call = r.port.call('viz.dispatch', act);
    await vi.waitFor(() => expect(r.asked).toHaveLength(1));
    r.pointer.dispose();
    expect((await call)['shown']).toEqual({ status: 'stopped', says });
    expect(r.asked[0]!.signal.aborted).toBe(true);
    expect(commits(r.session)).toHaveLength(0);
    // the next call is not held behind it: a disposed pointer ends it at once
    expect((await r.port.call('viz.dispatch', OTHER_PICK))['shown']).toMatchObject({ status: 'stopped' });
  });

  it('another act while an act with no place is asked overtakes it: nothing lands, in the no-place sentence', async () => {
    const r = rig({ answer: () => new Promise<OnScreenAnswer>(() => undefined) });
    const call = r.port.call('viz.dispatch', NOTE);
    await vi.waitFor(() => expect(r.asked).toHaveLength(1));
    r.pointer.point(placed(OTHER_PICK), 'the person points');
    expect((await call)['shown']).toEqual({ status: 'overtaken', says: said.overtakenWithNoPlace() });
    expect(r.asked[0]!.signal.aborted).toBe(true);
    expect(commits(r.session)).toHaveLength(0);
  });

  it('a call that shows nothing, asked: a dispose ends the ask too', async () => {
    const log: string[] = [];
    const pointer = createPointer({ stage: recordingStage(log), where: scriptedWhere(log, () => FOUND), frames: null, reducedMotion: () => false });
    const asked: OnScreenAsking[] = [];
    const port = onScreen(handPort(log, [], { tool: 'declare', approvable: true }), { pointer, views, ask: (asking) => (asked.push(asking), new Promise<OnScreenAnswer>(() => undefined)) });
    const call = port.call('viz.declare');
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    pointer.dispose();
    expect(await call).toMatchObject({ ok: false, reason: 'NOT_LANDED', shown: { status: 'stopped' } });
    expect(asked[0]!.signal.aborted).toBe(true);
    expect(log.filter((line) => line.startsWith('land'))).toEqual([]);
  });

  it('another act while a look whose rows cannot be lit is asked overtakes it: nothing lands, in a look\'s no-place sentence', async () => {
    const lit: VizShowing = { kind: 'look', viewId: 'scatter', field: 'price', value: 56, rows: { table: 'data', ids: ['d2'] } };
    const log: string[] = [];
    const pointer = createPointer({ stage: recordingStage(log), where: scriptedWhere(log, () => FOUND), frames: null, reducedMotion: () => false });
    const asked: OnScreenAsking[] = [];
    const port = onScreen(handPort(log, [lit]), { pointer, views, ask: (asking) => (asked.push(asking), new Promise<OnScreenAnswer>(() => undefined)), hover: () => { throw new Error('no hover'); } });
    const call = port.call('viz.show');
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    pointer.point(placed(OTHER_PICK), 'the person points');
    expect((await call)['shown']).toEqual({ status: 'overtaken', says: said.lookOvertakenWithNoPlace() });
    expect(asked[0]!.signal.aborted).toBe(true);
    expect(log.filter((line) => line.startsWith('land'))).toEqual([]);
  });

  it('a stop while an act with no place is asked: nothing lands, in the no-place sentence', async () => {
    const stop = new AbortController();
    const r = rig({ signal: () => stop.signal, answer: () => new Promise<OnScreenAnswer>(() => undefined) });
    const call = r.port.call('viz.dispatch', NOTE);
    await vi.waitFor(() => expect(r.asked).toHaveLength(1));
    stop.abort();
    expect((await call)['shown']).toEqual({ status: 'stopped', says: said.stoppedWithNoPlace() });
    expect(commits(r.session)).toHaveLength(0);
  });
});

describe('S3 — no press for an act that will not land', () => {
  it('the session moved on the way: no press is drawn (the pointer\'s own log), nothing lands, nothing is recorded', async () => {
    let firsts = 0;
    const r = rig({
      glide: true,
      // a person acts as the arrow sets off for the press (the play's first ask; the wait's was the one before), and
      // the act has landed by the time the arrow arrives
      where: (ask, _placement, session) => {
        if (ask === 'first' && (firsts += 1) === 2) void personActs(session);
        return FOUND;
      },
    });
    const result = await settled(r.frames, r.port.call('viz.dispatch', PICK));
    const says = said.sessionMoved(PICK_AT.target);
    expect(pressed(r.log)).toEqual([]);
    expect(r.log.slice(-3)).toEqual(['where again', 'clear', `highlight none: ${says}`]);
    expect(result).toEqual({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.sessionMoved, shown: { status: 'moved', says } });
    expect(r.log.some((line) => line.startsWith('land'))).toBe(false);
    // the person's own act is the one commit
    expect(commits(r.session)).toHaveLength(1);
  });

  it('another analysis was registered while the person was asked: nothing lands, and nothing says that the session moved', async () => {
    const r = rig({
      answer: async (_, session) => {
        session.registerAnalysis('late', { builtin: 'formula', table: 'dresses', name: 'late', expression: 'price * 200' } as never);
        return YES;
      },
    });
    r.session.registerAnalysis('late', { builtin: 'formula', table: 'dresses', name: 'late', expression: 'price * 2' } as never);
    const result = await r.port.call('viz.dispatch', { verb: 'analyze', analysisId: 'late' });
    expect(result).toMatchObject({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.sessionMoved, shown: { status: 'moved' } });
    expect(JSON.stringify(result)).toContain('The session changed before the act was performed');
    expect(JSON.stringify(result)).not.toContain('moved on');
    expect(commits(r.session)).toHaveLength(0);
  });

  it('the session moved while the person was asked, with no glide: no highlight of the act, nothing lands', async () => {
    const r = rig({
      answer: async (_, session) => {
        await personActs(session);
        return YES;
      },
    });
    const result = await r.port.call('viz.dispatch', PICK);
    expect(result['shown']).toEqual({ status: 'moved', says: said.sessionMoved(PICK_AT.target) });
    expect(r.log.filter((line) => line.startsWith('highlight 30'))).toEqual([]);
    expect(commits(r.session)).toHaveLength(1);
  });

  it('S8 — a port with no stale cannot tell: the yes is highlighted, not pressed, says why, and lands with the approval', async () => {
    const r = rig({ glide: true, doors: { stale: false } });
    const result = await settled(r.frames, r.port.call('viz.dispatch', PICK));
    expect(pressed(r.log)).toEqual([]);
    expect(result).toMatchObject({ ok: true, shown: { status: 'shown', reason: 'cannot-tell-moved', says: said.cannotTellMoved(PICK_AT.target) } });
    expect(commits(r.session).at(-1)).toMatchObject({ approval: { by: 'user' } });
  });

  it('S8 — with no stale, a play that ends elsewhere keeps its own end (here: moved on the page, landed by landOn), and still says the session was not checked', async () => {
    const r = rig({ glide: true, doors: { stale: false }, where: (ask) => (ask === 'first' ? FOUND : { ...FOUND, from: { x: 90, y: 90 }, to: { x: 90, y: 90 } }) });
    const result = await settled(r.frames, r.port.call('viz.dispatch', PICK));
    expect(result).toMatchObject({ ok: true, shown: { status: 'moved', reason: 'cannot-tell-moved', says: `${said.moved(PICK_AT.target)} ${said.sessionNotChecked()}` } });
  });

  it.each([
    ['not seen', (): Spot => ({ found: false, status: 'not-seen', says: 'covered' }), 'not-seen', 'covered'],
    ['no place found', (): Spot => ({ found: false, status: 'no-place', says: 'none' }), 'no-place', 'none'],
  ] as const)('S8 — with no stale, a yes that lands %s says the session was not checked', async (_, where, status, says) => {
    const r = rig({ doors: { stale: false }, where });
    expect(await r.port.call('viz.dispatch', PICK)).toMatchObject({ ok: true, shown: { status, reason: 'cannot-tell-moved', says: `${says} ${said.sessionNotChecked()}` } });
  });

  it('with stale on the port, a yes that lands moved on the page says nothing of the session: it was checked', async () => {
    const r = rig({ glide: true, where: (ask) => (ask === 'first' ? FOUND : { ...FOUND, from: { x: 90, y: 90 }, to: { x: 90, y: 90 } }) });
    const result = await settled(r.frames, r.port.call('viz.dispatch', PICK));
    expect(result['shown']).toEqual({ status: 'moved', says: said.moved(PICK_AT.target) });
  });

  it('S8 — with no stale, a yes on an act with no place says the session was not checked; the reason it had no place stays', async () => {
    const r = rig({ doors: { stale: false } });
    const result = await r.port.call('viz.dispatch', NOTE);
    const none = placementOf(NOTE as never, views) as { readonly words: string };
    expect(result).toMatchObject({ ok: true, shown: { status: 'no-place', reason: 'no-place-known', says: `${none.words} ${said.sessionNotChecked()}` } });
    expect(commits(r.session).at(-1)).toMatchObject({ approval: { by: 'user' } });
  });

  it('S8 — with no stale, a yes on a call that shows nothing says so, with the reason cannot-tell-moved; and one with no place for the yes says both', async () => {
    const log: string[] = [];
    const pointer = createPointer({ stage: recordingStage(log), where: scriptedWhere(log, () => FOUND), frames: null, reducedMotion: () => false });
    const staleless = (port: Port): Port => ({ ...port, prepare: async (...given: Parameters<Port['prepare']>) => { const { stale: _stale, ...rest } = (await port.prepare(...given)) as VizPrepared & { stale?: unknown }; return rest as VizPrepared; } }) as Port;
    const yes = await onScreen(staleless(handPort(log, [], { tool: 'declare', approvable: true })), { pointer, views, ask: async () => YES }).call('viz.declare');
    expect(yes).toEqual({ ok: true, shown: { status: 'no-place', reason: 'cannot-tell-moved', says: `${said.nothingShown()} ${said.sessionNotChecked()}` } });
    const nowhere = await onScreen(staleless(handPort(log, [], { tool: 'declare', approvable: true, nothing: true })), { pointer, views, ask: async () => YES }).call('viz.declare');
    expect(nowhere['shown']).toEqual({ status: 'no-place', reason: 'cannot-tell-moved', says: `${said.nothingShown()} ${said.sessionNotChecked()} ${said.yesRecordedNowhere()}` });
  });

  it('a yes whose play ends outside landOn does not land', async () => {
    const r = rig({ landOn: ['pressed'] });
    const result = await r.port.call('viz.dispatch', PICK);
    expect(result).toEqual({ ok: false, reason: 'NOT_LANDED', detail: notLandedDetail('shown'), shown: { status: 'shown', says: said.shownInPlay(PICK_AT.target) } });
    expect(commits(r.session)).toHaveLength(0);
  });
});

describe('an act with no place, and a call with nothing to approve', () => {
  it('an act with no place is asked all the same, with nothing drawn, and lands with the approval', async () => {
    const r = rig();
    const result = await r.port.call('viz.dispatch', NOTE);
    const none = placementOf(NOTE as never, views) as { readonly words: string };
    expect(r.asked[0]!.words).toBe(said.askingWithNoPlace());
    expect(r.log).toEqual(['clear', 'ask', 'land dispatch approved by user']);
    expect(result).toMatchObject({ ok: true, shown: { status: 'no-place', reason: 'no-place-known', says: none.words } });
    expect(commits(r.session).at(-1)).toMatchObject({ approval: { by: 'user' } });
  });

  it('a no for an act with no place: nothing is drawn, the port records it', async () => {
    const r = rig({ answer: async () => NO });
    const result = await r.port.call('viz.dispatch', NOTE);
    expect(result).toMatchObject({ reason: 'DECLINED', shown: { status: 'declined', says: said.declinedWithNoPlace() } });
    expect(r.log).toEqual(['clear', 'ask', 'decline']);
    expect(declinedGaps(r.session)).toHaveLength(1);
  });

  it('the session moved while an act with no place was asked: not landed, nothing recorded, as a placed act is not pressed (S3)', async () => {
    const r = rig({
      answer: async (_, session) => {
        await personActs(session);
        return YES;
      },
    });
    const result = await r.port.call('viz.dispatch', NOTE);
    const none = placementOf(NOTE as never, views) as { readonly words: string };
    expect(result).toEqual({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.sessionMoved, shown: { status: 'moved', says: said.sessionMovedWithNoPlace(none.words) } });
    expect(r.log).toEqual(['clear', 'ask']);
    // the person's own act is the one commit, and the session filed nothing for the call
    expect(commits(r.session)).toHaveLength(1);
    expect(r.session.gaps()).toHaveLength(0);
  });

  it('no answer for an act with no place: nothing is drawn, and the sentence names no place', async () => {
    const r = rig({ answer: async () => 'maybe' as unknown as OnScreenAnswer });
    expect((await r.port.call('viz.dispatch', NOTE))['shown']).toEqual({ status: 'not-answered', says: said.notAnswered('unreadable') });
    expect(r.log).toEqual(['clear', 'ask']);
  });

  it('an act with no place that could not land (landOn leaves no-place out) is not asked', async () => {
    const r = rig({ landOn: ['pressed'] });
    expect(await r.port.call('viz.dispatch', NOTE)).toMatchObject({ ok: false, reason: 'NOT_LANDED', shown: { status: 'no-place' } });
    expect(r.asked).toHaveLength(0);
  });

  it('a call that lands no commit but shows an act (a navigate to a view) is asked: a yes lands it with no approval, and says the yes is recorded nowhere', async () => {
    const r = rig();
    const result = await r.port.call('viz.dispatch', TO_VIEW);
    const none = placementOf(TO_VIEW as never, views) as { readonly words: string };
    expect(r.asked).toHaveLength(1);
    expect(r.log).toEqual(['clear', 'ask', 'land dispatch approved by user', 'land dispatch']);
    expect(result).toMatchObject({ ok: true, shown: { status: 'no-place', says: `${none.words} ${said.yesRecordedNowhere()}` } });
  });

  it('a no on a call that lands no commit: nothing lands, and the no is recorded nowhere', async () => {
    const r = rig({ answer: async () => NO });
    const result = await r.port.call('viz.dispatch', TO_VIEW);
    expect(result).toEqual({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.declinedNowhere, shown: { status: 'declined', says: said.declinedWithNoPlace() } });
    expect(r.log).toEqual(['clear', 'ask', 'decline']);
    expect(r.session.gaps()).toHaveLength(0);
  });

  it('a yes on a call with nothing to approve, at a place: the press, one land with no approval, and the words', async () => {
    const shows: readonly VizShowing[] = [{ kind: 'step', to: 'c1', direction: 'back' }];
    const r = rig();
    const port = onScreen(handPort(r.log, shows, { nothing: true }), { pointer: r.pointer, views, ask: async () => YES });
    const result = await port.call('viz.show');
    expect(r.log.filter((line) => line.startsWith('land'))).toEqual(['land show approved', 'land show']);
    expect(result).toMatchObject({ ok: true, shown: { status: 'shown', says: `${said.shownInPlay({ on: 'element', selector: '[data-step="back"]', name: 'the step back button' })} ${said.yesRecordedNowhere()}` } });
  });
});

/** A hand-built port whose one tool shows `shows`; its land is logged, and with `nothing` it has no place for an approval. */
function handPort(log: string[], shows: readonly VizShowing[] | undefined, how: { readonly nothing?: boolean; readonly tool?: string; readonly approvable?: boolean; readonly stale?: () => boolean } = {}): Port {
  const tool = how.tool ?? 'show';
  const prepare = async (): Promise<VizPrepared> =>
    ({
      status: 'ready',
      tool,
      ...(how.approvable !== undefined ? { approvable: how.approvable } : {}),
      ...(shows !== undefined ? { shows } : {}),
      stale: how.stale ?? (() => false),
      land: async (options?: VizLandOptions) => {
        log.push(`land ${tool}${options?.approval !== undefined ? ' approved' : ''}`);
        return options?.approval !== undefined && how.nothing === true ? { ok: false, reason: 'NOTHING_TO_APPROVE', detail: 'nothing to approve' } : { ok: true };
      },
    }) as VizPrepared;
  return { tools: () => [], prepare, call: async () => ({ ok: true }) } as unknown as Port;
}

describe('which calls are asked', () => {
  it('a read is not asked, and lands as it is', async () => {
    const r = rig();
    await r.port.call('viz.whats_here');
    expect(r.asked).toHaveLength(0);
    expect(r.log).toEqual(['land whats_here']);
  });

  it('either decides: approvable false with only looks is not asked; approvable true, or a port that does not say, or a step shown, is', async () => {
    const look: VizShowing = { kind: 'look', viewId: 'bar', field: 'category', value: 'B' };
    const step: VizShowing = { kind: 'step', to: 'c1', direction: 'back' };
    const log: string[] = [];
    const asked: OnScreenAsking[] = [];
    const pointer = createPointer({ stage: recordingStage(log), where: scriptedWhere(log, () => FOUND), frames: null, reducedMotion: () => false });
    const ask = async (asking: OnScreenAsking): Promise<OnScreenAnswer> => (asked.push(asking), YES);
    await onScreen(handPort(log, [look, look], { tool: 'hover', approvable: false }), { pointer, views, ask }).call('viz.hover');
    expect(asked).toHaveLength(0);
    // the port says it lands nothing, and what it shows says it may: asked
    await onScreen(handPort(log, [step], { tool: 'step', approvable: false }), { pointer, views, ask }).call('viz.step');
    expect(asked.map((asking) => asking.tool)).toEqual(['step']);
    asked.length = 0;
    await onScreen(handPort(log, undefined, { tool: 'declare', approvable: true }), { pointer, views, ask }).call('viz.declare');
    expect(asked.map((asking) => asking.tool)).toEqual(['declare']);
    const result = await onScreen(handPort(log, [look, step]), { pointer, views, ask }).call('viz.show');
    expect(asked).toHaveLength(2);
    expect(asked[1]).toMatchObject({ tool: 'show', shows: [look, step] });
    expect(asked[1]!.act).toBeUndefined();
    expect(result).toMatchObject({ ok: true, shown: { status: 'shown', items: [{ status: 'shown' }, { status: 'shown' }] } });
    expect(log.filter((line) => line.startsWith('land'))).toEqual(['land hover', 'land step approved', 'land declare approved', 'land show approved']);
  });

  it('a call that shows nothing and lands a commit is asked with nothing drawn; the answer decides, whatever landOn says', async () => {
    const log: string[] = [];
    const pointer = createPointer({ stage: recordingStage(log), where: scriptedWhere(log, () => FOUND), frames: null, reducedMotion: () => false });
    const yes = await onScreen(handPort(log, [], { tool: 'declare', approvable: true }), { pointer, views, landOn: ['pressed'], ask: async () => YES }).call('viz.declare');
    expect(yes).toEqual({ ok: true, shown: { status: 'no-place', says: said.nothingShown() } });
    const no = await onScreen(handPort(log, undefined, { tool: 'declare', approvable: true }), { pointer, views, ask: async () => NO }).call('viz.declare');
    expect(no).toMatchObject({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.declinedNowhere, shown: { status: 'declined', says: said.declinedWithNoPlace() } });
    expect(log).toEqual(['clear', 'land declare approved', 'clear']);
  });

  it('a list whose last look cannot be lit is asked as an item with no place', async () => {
    const lit: VizShowing = { kind: 'look', viewId: 'scatter', field: 'price', value: 56, rows: { table: 'data', ids: ['d2'] } };
    const step: VizShowing = { kind: 'step', to: 'c1', direction: 'back' };
    const log: string[] = [];
    const pointer = createPointer({ stage: recordingStage(log), where: scriptedWhere(log, () => FOUND), frames: null, reducedMotion: () => false });
    const port = onScreen(handPort(log, [step, lit]), { pointer, views, ask: async () => YES, hover: () => { throw new Error('no hover'); } });
    const result = await port.call('viz.show');
    expect(result).toMatchObject({ ok: true, shown: { status: 'no-place', says: said.notLit() } });
    expect(log.filter((line) => line.startsWith('land'))).toEqual(['land show approved']);
  });

  it('the session moved while a look whose rows cannot be lit was asked: not landed, and the sentence says the rows could not be lit', async () => {
    const lit: VizShowing = { kind: 'look', viewId: 'scatter', field: 'price', value: 56, rows: { table: 'data', ids: ['d2'] } };
    const step: VizShowing = { kind: 'step', to: 'c1', direction: 'back' };
    const log: string[] = [];
    const pointer = createPointer({ stage: recordingStage(log), where: scriptedWhere(log, () => FOUND), frames: null, reducedMotion: () => false });
    const port = onScreen(handPort(log, [step, lit], { stale: () => true }), { pointer, views, ask: async () => YES, hover: () => { throw new Error('no hover'); } });
    const result = await port.call('viz.show');
    expect(result).toMatchObject({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.sessionMoved });
    expect((result['shown'] as { items: readonly unknown[] }).items.at(-1)).toEqual({ status: 'moved', says: said.sessionMovedWithNoPlace(said.notLit()) });
    expect(said.sessionMovedWithNoPlace(said.notLit())).not.toContain('no place');
    expect(log.some((line) => line.startsWith('land'))).toBe(false);
  });
});

describe('S7 — one source of the yes', () => {
  it('land({ approval }) beside ask is refused in words, nothing is drawn, and the call can still be landed', async () => {
    const r = rig();
    const prepared = await r.port.prepare('viz.dispatch', PICK);
    if (prepared.status !== 'ready') throw new Error('expected ready');
    expect(await prepared.land({ approval: { by: 'user' } })).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: ASKED_DETAIL.oneSource });
    expect(r.log).toEqual([]);
    expect(r.asked).toHaveLength(0);
    const landed = await prepared.land();
    expect(landed).toMatchObject({ ok: true });
    expect(r.asked).toHaveLength(1);
    // a repeat answers the kept land; the person is not asked twice
    expect(await prepared.land()).toBe(landed);
    expect(r.asked).toHaveLength(1);
    expect(commits(r.session).at(-1)).toMatchObject({ approval: { by: 'user', approver: 'the analyst' } });
  });

  it('an approval the port cannot read is still the port\'s own refusal first', async () => {
    const r = rig();
    const prepared = await r.port.prepare('viz.dispatch', PICK);
    if (prepared.status !== 'ready') throw new Error('expected ready');
    expect(await prepared.land({ approval: { by: 'robot' } } as never)).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    expect(await prepared.land({ approval: { by: 'robot' } } as never)).not.toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: ASKED_DETAIL.oneSource });
  });
});

describe('S1 — a call the host already prepared', () => {
  it('is wrapped as it is: the port\'s prepare is not asked again, and it is shown and landed once', async () => {
    const r = rig();
    const held = await r.inner.prepare('viz.dispatch', PICK);
    expect(r.prepares.count).toBe(1);
    const shown = await r.port.prepare(held);
    expect(r.prepares.count).toBe(1);
    if (shown.status !== 'ready') throw new Error('expected ready');
    expect(shown).not.toBe(held);
    expect(Object.isFrozen(shown)).toBe(true);
    const result = await shown.land();
    expect(result).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(r.asked).toHaveLength(1);
    expect(r.log.filter((line) => line.startsWith('land'))).toEqual(['land dispatch approved by user']);
    expect(commits(r.session)).toHaveLength(1);
  });

  it('a call an onScreen with no ask handed out is refused in words by one with ask: nothing is asked, drawn or landed', async () => {
    const r = rig();
    const plain = onScreen(r.inner, { pointer: r.pointer, views });
    const held = await plain.prepare('viz.dispatch', PICK);
    const refused = await r.port.prepare(held);
    expect(refused).toEqual({ status: 'refused', result: { ok: false, reason: 'PAYLOAD_INVALID', detail: ASKED_DETAIL.wrappedElsewhere } });
    expect(r.asked).toHaveLength(0);
    expect(commits(r.session)).toHaveLength(0);
    // the call is still the other one's: it lands there, as it would have
    if (held.status !== 'ready') throw new Error('expected ready');
    expect(await held.land()).toMatchObject({ ok: true });
    expect(r.asked).toHaveLength(0);
  });

  it('a call an asking onScreen handed out is handed back as it is by one with no ask, and still asks when it lands', async () => {
    const r = rig({ answer: async () => NO });
    const shown = await r.port.prepare('viz.dispatch', PICK);
    const plain = onScreen(r.inner, { pointer: r.pointer, views });
    const back = await plain.prepare(shown);
    expect(back).toBe(shown);
    if (back.status !== 'ready') throw new Error('expected ready');
    expect(await back.land()).toMatchObject({ reason: 'DECLINED' });
    expect(r.asked).toHaveLength(1);
    expect(commits(r.session)).toHaveLength(0);
  });

  it('an asking onScreen over another onScreen asks for every call, through prepare and through call', async () => {
    const r = rig({ answer: async () => NO });
    const inner = onScreen(r.inner, { pointer: r.pointer, views });
    const asked: OnScreenAsking[] = [];
    const outer = onScreen(inner, { pointer: r.pointer, views, ask: async (asking) => (asked.push(asking), NO) });
    const prepared = await outer.prepare('viz.dispatch', PICK);
    if (prepared.status !== 'ready') throw new Error('expected ready');
    expect(await prepared.land()).toMatchObject({ ok: false, reason: 'DECLINED' });
    expect(asked).toHaveLength(1);
    expect(await outer.call('viz.dispatch', OTHER_PICK)).toMatchObject({ ok: false, reason: 'DECLINED' });
    expect(asked).toHaveLength(2);
    expect(commits(r.session)).toHaveLength(0);
    // a yes through both lands once, with the person's approval
    const yes = onScreen(inner, { pointer: r.pointer, views, ask: async () => YES });
    expect(await yes.call('viz.dispatch', PICK)).toMatchObject({ ok: true });
    expect(commits(r.session)).toHaveLength(1);
    expect(commits(r.session).at(-1)).toMatchObject({ approval: YES.approval });
  });

  it.each(['prepare', 'call'] as const)('an asking onScreen over an asking one, two and three deep, through %s: refused in words before anyone is asked, nothing lands', async (door) => {
    const r = rig();
    const asked: string[] = [];
    const asking = (inner: Port, name: string): OnScreenPort => onScreen(inner, { pointer: r.pointer, views, ask: async () => (asked.push(name), YES) });
    const two = asking(r.port, 'second');
    const three = asking(two, 'third');
    for (const outer of [two, three]) {
      if (door === 'prepare') expect(await outer.prepare('viz.dispatch', PICK)).toEqual({ status: 'refused', result: { ok: false, reason: 'PAYLOAD_INVALID', detail: ASKED_DETAIL.askedTwice } });
      else expect(await outer.call('viz.dispatch', PICK)).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: ASKED_DETAIL.askedTwice });
    }
    expect(r.asked).toHaveLength(0);
    expect(asked).toEqual([]);
    expect(commits(r.session)).toHaveLength(0);
    // the inner one alone still asks and lands
    expect(await r.port.call('viz.dispatch', PICK)).toMatchObject({ ok: true });
  });

  it.each(['prepare', 'call'] as const)('an ask inside a layer with no ask still counts: asking over no-ask over asking is refused through %s', async (door) => {
    const r = rig();
    const between = onScreen(r.port, { pointer: r.pointer, views });
    const outer = onScreen(between, { pointer: r.pointer, views, ask: async () => YES });
    const refused = door === 'prepare' ? ((await outer.prepare('viz.dispatch', PICK)) as { result: unknown }).result : await outer.call('viz.dispatch', PICK);
    expect(refused).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: ASKED_DETAIL.askedTwice });
    expect(r.asked).toHaveLength(0);
  });

  it.each(['prepare', 'call'] as const)('one asking layer with no-ask layers anywhere asks once and lands, through %s', async (door) => {
    const land = async (port: OnScreenPort): Promise<VizToolResult> => {
      if (door === 'call') return port.call('viz.dispatch', PICK);
      const prepared = await port.prepare('viz.dispatch', PICK);
      if (prepared.status !== 'ready') throw new Error('expected ready');
      return prepared.land();
    };
    // the ask at the bottom, with no-ask layers over it
    const low = rig();
    const plainOver = onScreen(onScreen(low.port, { pointer: low.pointer, views }), { pointer: low.pointer, views });
    expect(await land(plainOver)).toMatchObject({ ok: true });
    expect(low.asked).toHaveLength(1);
    expect(commits(low.session).at(-1)).toMatchObject({ approval: YES.approval });
    // the ask on top, over no-ask layers
    const high = rig();
    const asked: OnScreenAsking[] = [];
    const plainUnder = onScreen(onScreen(high.inner, { pointer: high.pointer, views }), { pointer: high.pointer, views });
    const top = onScreen(plainUnder, { pointer: high.pointer, views, ask: async (asking) => (asked.push(asking), YES) });
    expect(await land(top)).toMatchObject({ ok: true });
    expect(asked).toHaveLength(1);
    expect(commits(high.session).at(-1)).toMatchObject({ approval: YES.approval });
  });

  it('a call this onScreen handed out, held and handed back to it, is that same call', async () => {
    const r = rig();
    const shown = await r.port.prepare('viz.dispatch', PICK);
    expect(await r.port.prepare(shown)).toBe(shown);
  });

  it('a refused call is handed back as it is; anything else is read as a tool name, as before', async () => {
    const r = rig();
    const refused = await r.inner.prepare('viz.nothing_such');
    expect(refused.status).toBe('refused');
    expect(await r.port.prepare(refused)).toBe(refused);
    const asName = await r.port.prepare({ status: 'other' } as unknown as VizPrepared);
    expect(asName).toEqual(await r.inner.prepare({ status: 'other' } as unknown as string));
    expect(await r.port.prepare(null as unknown as string)).toEqual(await r.inner.prepare(null as unknown as string));
  });

  it('works with no ask: a held call is shown and landed as a prepared one is', async () => {
    const r = rig();
    const plain = onScreen(r.inner, { pointer: r.pointer, views });
    const held = await r.inner.prepare('viz.dispatch', PICK);
    const shown = await plain.prepare(held);
    if (shown.status !== 'ready') throw new Error('expected ready');
    expect(await shown.land()).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(r.asked).toHaveLength(0);
  });
});

describe('the line', () => {
  it('a second call waits while the first is asked, and goes on once it is answered', async () => {
    const first = deferred<OnScreenAnswer>();
    const answers = [first.promise, Promise.resolve(YES)];
    const r = rig({ answer: () => answers.shift()! });
    const one = r.port.call('viz.dispatch', PICK);
    const two = r.port.call('viz.dispatch', OTHER_PICK);
    await vi.waitFor(() => expect(r.asked).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(r.asked).toHaveLength(1);
    first.answer(NO);
    expect(await one).toMatchObject({ reason: 'DECLINED' });
    expect(await two).toMatchObject({ ok: true });
    expect(r.asked.map((asking) => (asking.act as { readonly value?: unknown }).value)).toEqual(['B', 'C']);
  });

  it('a late answer, after the ask ended, is not read', async () => {
    vi.useFakeTimers();
    const late = deferred<OnScreenAnswer>();
    let read = false;
    const r = rig({ askWithin: 10, answer: () => late.promise });
    const call = r.port.call('viz.dispatch', PICK);
    await vi.advanceTimersByTimeAsync(10);
    expect((await call)['shown']).toMatchObject({ status: 'not-answered' });
    late.answer(Object.defineProperty({}, 'approval', { get: () => ((read = true), YES.approval) }) as OnScreenAnswer);
    await vi.advanceTimersByTimeAsync(1);
    expect(read).toBe(false);
  });
});

/** The answer each result path gives is plain data a host can hand the model. */
describe('the result is plain data', () => {
  it('every asked end serialises with its shown', async () => {
    const ends: VizToolResult[] = [];
    for (const answer of [async () => YES, async () => NO, async () => ({}) as OnScreenAnswer]) ends.push(await rig({ answer }).port.call('viz.dispatch', PICK));
    for (const end of ends) expect(JSON.parse(JSON.stringify(end))['shown']).toEqual(end['shown']);
  });
});

describe('a list whose last item is a look, asked (a hand-built port that does not say approvable)', () => {
  const step: VizShowing = { kind: 'step', to: 'c1', direction: 'back' };
  const look: VizShowing = { kind: 'look', viewId: 'bar', field: 'category', value: 'B' };
  const nowhere: VizShowing = { kind: 'look', viewId: 'nowhere', field: 'category', value: 'B' };
  const lookAt = (): Placement => {
    const answer = placementOf({ look: { viewId: 'bar', field: 'category', value: 'B' } }, views);
    if (!answer.placed) throw new Error('expected a placement');
    return answer.placement;
  };
  const make = (ask: OnScreenOptions['ask'], signal?: AbortSignal) => {
    const log: string[] = [];
    const pointer = createPointer({ stage: recordingStage(log), where: scriptedWhere(log, () => FOUND), frames: null, reducedMotion: () => false });
    return { log, pointer, port: (shows: readonly VizShowing[]) => onScreen(handPort(log, shows), { pointer, views, ask, ...(signal !== undefined ? { signal: () => signal } : {}) }) };
  };

  it('a yes, with the host\'s signal given: the look is shown in a look\'s words, and the call lands', async () => {
    const stop = new AbortController();
    const r = make(async () => YES, stop.signal);
    expect(await r.port([step, look]).call('viz.show')).toMatchObject({ ok: true, shown: { status: 'shown', says: said.shownInPlay(lookAt().target) } });
  });

  it('the host\'s stop while asked: the look\'s stop sentence', async () => {
    const stop = new AbortController();
    const r = make(() => (stop.abort(), new Promise(() => undefined)), stop.signal);
    expect((await r.port([step, look]).call('viz.show'))['shown']).toMatchObject({ status: 'stopped', says: said.lookStopped(lookAt().target) });
  });

  it('another act while asked: the look\'s overtaken sentence', async () => {
    const holder: { pointer?: Pointer } = {};
    const r = make(() => (holder.pointer!.point(PICK_AT, 'mine'), new Promise(() => undefined)));
    holder.pointer = r.pointer;
    expect((await r.port([step, look]).call('viz.show'))['shown']).toMatchObject({ status: 'overtaken', says: said.lookOvertaken(lookAt().target) });
  });

  it('a look with no place, stopped while asked: the look\'s no-place stop sentence', async () => {
    const stop = new AbortController();
    const r = make(() => (stop.abort(), new Promise(() => undefined)), stop.signal);
    expect((await r.port([step, nowhere]).call('viz.show'))['shown']).toMatchObject({ status: 'stopped', says: said.lookStoppedWithNoPlace() });
  });
});

describe('the wait for an answer, alone (askFor)', () => {
  it('an ask that throws before it answers is no answer, and a stop given already stopped answers stopped without asking', async () => {
    const { askFor } = await import('./ask.js');
    const stop = new AbortController();
    expect(await askFor(() => { throw new Error('no'); }, { tool: 't', words: 'w' }, stop, Infinity)).toEqual({ kind: 'none', why: 'threw' });
    expect(stop.signal.aborted).toBe(true);
    const ask = vi.fn(async () => YES);
    expect(await askFor(ask, { tool: 't', words: 'w' }, stop, Infinity)).toEqual({ kind: 'none', why: 'stopped' });
    expect(ask).not.toHaveBeenCalled();
  });

  it('a rejection after the ask ended changes nothing: the first end stands', async () => {
    const { askFor } = await import('./ask.js');
    const stop = new AbortController();
    let reject!: (error: Error) => void;
    const waiting = askFor(() => new Promise((_, no) => (reject = no)), { tool: 't', words: 'w' }, stop, Infinity);
    stop.abort();
    reject(new Error('late'));
    expect(await waiting).toEqual({ kind: 'none', why: 'stopped' });
  });
});
