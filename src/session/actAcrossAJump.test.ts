/**
 * AN ACT LANDS ONLY WHERE IT READ (`session.ts` · `heldGuard`, README "An act is bound to the position it read").
 *
 * An act reads the session, awaits the engine, then commits. If the history moved in between — a seek back, a
 * step forward, a clear, another act landing first — a commit at the new place would claim an act on a state it
 * never saw. Each test below starts an act while the engine is HELD OPEN, moves the history, lets the engine go,
 * and reads what landed: nothing, a refusal that names where the act read and where the session stands, and the
 * session exactly as the move left it. Made-up rows only (`dashboard.fixture.ts`).
 */
import { describe, expect, it } from 'vitest';
import type { DispatchAction, DispatchResult, InteractionSession } from './index.js';
import { buildDashboard } from '../def/index.js';
import { makeDashboardDef } from './dashboard.fixture.js';
import { offerStampOf } from './offers.js';
import { cause, heldDashboard, untilWaiting, type HeldDashboard } from './heldAct.coverage.helpers.js';

const pick = (value: string | null): DispatchAction => ({ verb: 'select', viewId: 'bar', field: 'category', value, cause });
const brush = (range: [number, number] | null): DispatchAction => ({ verb: 'filter', viewId: 'scatter', field: 'price', range, cause });

/** The sentence of an act the history moved under (`offers.ts` · `movedWhileRunning`), written out by hand. */
const movedSentence = (readAt: string | null, now: string | null, what = 'nothing landed'): string =>
  `the history moved while this act ran: it read the session at ${offerStampOf(readAt)}, and the session now stands at ${offerStampOf(now)}, so ${what} — run it again`;

/** Everything a half-landed act would leave behind, read at once. */
async function standing(d: HeldDashboard) {
  const s = d.s;
  const rows = await s.selectedRows();
  return {
    commits: s.log.records.length,
    head: s.head,
    cursor: s.cursor(),
    ledger: s.ledger().length,
    charts: s.charts().length,
    columns: Object.keys(rows[0] ?? {}).sort(),
    clauses: s.log.port.clauses().length,
  };
}

/** Two commits to move between: a brush, then a pick. */
async function twoCommits(s: InteractionSession): Promise<[string, string]> {
  const a = (await s.dispatch(brush([50, 140]))) as Extract<DispatchResult, { ok: true }>;
  const b = (await s.dispatch(pick('Work'))) as Extract<DispatchResult, { ok: true }>;
  return [a.commit!.id, b.commit!.id];
}

describe('an act whose provider is held open while the history is moved back', () => {
  it('lands nothing, and says where it read and where the session stands now', async () => {
    const d = heldDashboard();
    const [first, second] = await twoCommits(d.s);
    d.hold();
    const act = d.s.dispatch(pick('Party'));
    await untilWaiting(d);
    expect(d.s.seek(first).ok).toBe(true);
    const before = { commits: d.s.log.records.length, cursor: d.s.cursor(), head: d.s.head };
    await d.release();
    const answer = await act;
    expect(answer).toEqual({ ok: false, verb: 'select', intent: expect.anything(), rejection: { code: 'stale-offer', op: 'select', detail: movedSentence(second, first), target: 'bar', ts: expect.any(Number) } });
    expect({ commits: d.s.log.records.length, cursor: d.s.cursor(), head: d.s.head }).toEqual(before);
    // the one trace of the refused act is its refusal
    expect(d.s.gaps().map((g) => g.code)).toEqual(['stale-offer']);
    expect(d.s.log.records.every((r) => r.parent !== first || r.id === second)).toBe(true);
  });
});

describe('each kind of move refuses the act', () => {
  type Move = (d: HeldDashboard, commits: readonly [string, string]) => Promise<void>;
  const moves: [string, Move, boolean][] = [
    ['a seek back', async (d, [first]) => { d.s.seek(first); }, false],
    ['a step forward', async (d, [, second]) => { d.s.seek(second); }, true],
    ['a clear', async (d) => { await d.s.dispatch(brush(null)); }, false],
    ['another act landing first', async (d) => { await d.s.dispatch(pick('Formal')); }, false],
  ];
  it.each(moves)('%s', async (_name, move, fromThePast) => {
    const d = heldDashboard();
    const commits = await twoCommits(d.s);
    if (fromThePast) d.s.seek(commits[0]); // a step forward needs a step to take
    const readAt = d.s.cursor();
    d.hold();
    const act = d.s.dispatch(pick('Party'));
    await untilWaiting(d);
    // a clear and another act read the engine too: they go through while the first act waits
    d.stopHolding();
    await move(d, commits);
    expect(d.waiting()).toBe(1);
    await d.release();
    const after = { commits: d.s.log.records.length, cursor: d.s.cursor() };
    const answer = await act;
    expect(answer.ok).toBe(false);
    expect((answer as Extract<DispatchResult, { ok: false }>).rejection).toMatchObject({ code: 'stale-offer', detail: movedSentence(readAt, d.s.cursor()) });
    expect({ commits: d.s.log.records.length, cursor: d.s.cursor() }).toEqual(after);
  });

  it('two acts read at one position: the one that lands first stands, the other is refused', async () => {
    const d = heldDashboard();
    const [, second] = await twoCommits(d.s);
    d.hold();
    const one = d.s.dispatch(pick('Party'));
    const two = d.s.dispatch(brush([70, 90]));
    await untilWaiting(d, 2);
    await d.release();
    const [a, b] = await Promise.all([one, two]);
    expect(a).toMatchObject({ ok: true, commit: { parent: second } });
    expect(b).toMatchObject({ ok: false, rejection: { code: 'stale-offer', detail: movedSentence(second, (a as { commit: { id: string } }).commit.id) } });
    expect(d.s.log.records.length).toBe(3);
  });

  it('a history moved away and back to the very position the act read: it lands there', async () => {
    const d = heldDashboard();
    const [first, second] = await twoCommits(d.s);
    d.hold();
    const act = d.s.dispatch(pick('Party'));
    await untilWaiting(d);
    d.s.seek(first);
    d.s.seek(second);
    await d.release();
    expect(await act).toMatchObject({ ok: true, commit: { parent: second } });
  });
});

describe('every act that reads before its commit is bound to the position it read', () => {
  /** An act, and what the session must still say after it was refused. */
  type Case = [string, (s: InteractionSession) => Promise<unknown>, (answer: unknown) => unknown];
  const refusedDispatch = (answer: unknown) => (answer as Extract<DispatchResult, { ok: false }>).rejection;
  const cases: Case[] = [
    ['a point select', (s) => s.dispatch(pick('Party')), refusedDispatch],
    ['a match select', (s) => s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', values: ['Party', 'Work'], cause }), refusedDispatch],
    ['a brush', (s) => s.dispatch(brush([70, 90])), refusedDispatch],
    ['a re-encode', (s) => s.dispatch({ verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category', cause }), refusedDispatch],
    ['a re-encode of several channels', (s) => s.dispatch({ verb: 'reencode', viewId: 'scatter', bindings: { x: 'rating', y: 'price' }, cause }), refusedDispatch],
    ['words on a view', (s) => s.dispatch({ verb: 'describe', viewId: 'scatter', slot: 'caption', record: { text: 'the words', author: { kind: 'human' } }, cause } as DispatchAction), refusedDispatch],
    ['proposed words', (s) => s.dispatch({ verb: 'describe', viewId: 'scatter', slot: 'caption', proposal: true, record: { text: 'proposed words', author: { kind: 'human' } }, cause } as DispatchAction), refusedDispatch],
    ['a window', (s) => s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 70] }, cause } as DispatchAction), refusedDispatch],
    ['an analysis that writes a column', (s) => s.declareAnalysis('clustering', { cause }), (answer) => (answer as { gap: unknown }).gap],
    ['a test that spends the budget', (s) => s.declareAnalysis('correlation', { cause }), (answer) => (answer as { gap: unknown }).gap],
    ['an analysis through the act door', (s) => s.dispatch({ verb: 'analyze', analysisId: 'clustering', cause }), refusedDispatch],
    ['a chart proposal', (s) => s.proposeChart({ id: 'c1', spec: { mark: 'point', encoding: { x: { field: 'price' }, y: { field: 'rating' } } } }), (answer) => (answer as { gap: unknown }).gap],
  ];
  it.each(cases)('%s: nothing of it lands — no commit, no column, no budget row, no chart', async (_name, run, refusalOf) => {
    const d = heldDashboard();
    const [first, second] = await twoCommits(d.s);
    d.hold();
    const act = run(d.s);
    await untilWaiting(d);
    d.s.seek(first);
    await d.release();
    const answer = await act;
    expect(refusalOf(answer)).toMatchObject({ code: 'stale-offer', detail: movedSentence(second, first) });
    expect(await standing(d)).toEqual(await standingAfterSeek(first));
    expect(d.s.gaps().map((g) => g.code)).toEqual(['stale-offer']);
  });

  /** What a session that never ran the act stands at after the same two commits and the same seek. */
  async function standingAfterSeek(to: string) {
    const d = heldDashboard();
    await twoCommits(d.s);
    d.s.seek(to);
    return standing(d);
  }
});

describe('an accept of proposed words', () => {
  it('read before the history moved: lands nothing', async () => {
    const d = heldDashboard();
    const [, second] = await twoCommits(d.s);
    const proposed = (await d.s.dispatch({ verb: 'describe', viewId: 'scatter', slot: 'caption', proposal: true, record: { text: 'proposed words', author: { kind: 'human' } }, cause } as DispatchAction)) as Extract<DispatchResult, { ok: true }>;
    const readAt = d.s.cursor();
    d.hold();
    const act = d.s.dispatch({ verb: 'describe', viewId: 'scatter', slot: 'caption', accept: proposed.commit!.id, cause } as DispatchAction);
    await untilWaiting(d);
    d.s.seek(second);
    const commits = d.s.log.records.length;
    await d.release();
    expect(await act).toMatchObject({ ok: false, rejection: { code: 'stale-offer', op: 'describe', detail: movedSentence(readAt, second) } });
    expect(d.s.log.records.length).toBe(commits);
  });
});

describe('a step brought over or undone, and a saved selection applied', () => {
  /** A side path holding one pick, and the session back at the main path's tip. */
  async function sidePick(s: InteractionSession): Promise<{ readonly first: string; readonly second: string; readonly side: string }> {
    const [first, second] = await twoCommits(s);
    s.seek(first);
    const side = ((await s.dispatch(pick('Party'))) as Extract<DispatchResult, { ok: true }>).commit!.id;
    s.seek(second);
    return { first, second, side };
  }

  it('a bring-over whose plan was read before the history moved lands nothing, under its own name', async () => {
    const d = heldDashboard();
    const { first, second, side } = await sidePick(d.s);
    const commits = d.s.log.records.length;
    const act = d.s.bringOver(side, { as: 'user' });
    d.s.seek(first); // the plan was read at `second`; the move lands before its act is sent
    const answer = await act;
    expect(answer).toMatchObject({ ok: false, gap: { code: 'stale-offer', op: 'bringOver', target: 'bar', detail: movedSentence(second, first) } });
    expect(d.s.log.records.length).toBe(commits);
  });

  it('an undo read before the history moved lands nothing, under its own name', async () => {
    const d = heldDashboard();
    const [first, second] = await twoCommits(d.s);
    const act = d.s.undo(second);
    d.s.seek(first);
    expect(await act).toMatchObject({ ok: false, gap: { code: 'stale-offer', op: 'undo', detail: movedSentence(second, first) } });
    expect(d.s.log.records.length).toBe(2);
  });

  it('a bring-over left alone lands where it read, as before', async () => {
    const d = heldDashboard();
    const { second, side } = await sidePick(d.s);
    expect(await d.s.bringOver(side, { as: 'user' })).toMatchObject({ ok: true, commit: { parent: second } });
  });

  /** A saved picture of a pick and a brush, and the session cleared of both and carrying one other brush. */
  async function savedPicture(s: InteractionSession): Promise<void> {
    await s.dispatch(pick('Work'));
    await s.dispatch(brush([60, 120]));
    expect(s.saveSelection('picture', { live: 'all' }).ok).toBe(true);
    await s.dispatch(pick(null));
    await s.dispatch(brush(null));
  }

  it('a saved selection judged before the history moved: refused whole, and nothing cleared or applied', async () => {
    const d = heldDashboard();
    await savedPicture(d.s);
    const readAt = d.s.cursor();
    const back = d.s.log.records[1]!.id;
    d.hold();
    const act = d.s.applySaved('picture', cause);
    await untilWaiting(d);
    d.s.seek(back);
    const commits = d.s.log.records.length;
    await d.release();
    expect(await act).toEqual({ ok: false, rejected: movedSentence(readAt, back) });
    expect(d.s.log.records.length).toBe(commits);
  });

  it('…and one that would clear first is refused before its first clear', async () => {
    const d = heldDashboard();
    await d.s.dispatch(pick('Work'));
    expect(d.s.saveSelection('only the bar', { viewId: 'bar' }).ok).toBe(true);
    await d.s.dispatch(brush([60, 120])); // live on a view the picture does not name: a replace clears it first
    const back = d.s.cursor()!; // the brush is still live here
    await d.s.dispatch({ verb: 'annotate', target: 'bar', note: 'a note', cause });
    const readAt = d.s.cursor();
    d.hold();
    const act = d.s.applySaved('only the bar', cause);
    await untilWaiting(d);
    d.s.seek(back);
    await d.release();
    expect(await act).toEqual({ ok: false, rejected: movedSentence(readAt, back) });
    expect(d.s.log.records.length).toBe(3);
  });

  it('the history moves after its first act: that one stays landed, the rest is not sent, and the answer says so', async () => {
    const d = heldDashboard();
    await savedPicture(d.s);
    const real = d.s.dispatch.bind(d.s);
    let armed = true;
    (d.s as { dispatch: InteractionSession['dispatch'] }).dispatch = async (action, options) => {
      const answer = await real(action, options);
      if (armed && answer.ok) {
        armed = false;
        await real(pick('Party')); // a person's act, between the apply's two
      }
      return answer;
    };
    const answer = await d.s.applySaved('picture', cause, { mode: 'layer' });
    const person = d.s.log.records.at(-1)!;
    expect(person.value).toBe('Party');
    expect(answer).toMatchObject({ ok: true, applied: [{ viewId: 'bar' }], cleared: [], refused: [{ viewId: 'scatter', rejected: movedSentence(person.parent, person.id, 'the rest of the saved selection was not applied') }] });
  });

  it('the history moves while its last act reads the engine: that act is refused in its own words', async () => {
    const d = heldDashboard();
    await savedPicture(d.s);
    const real = d.s.dispatch.bind(d.s);
    let armed = true;
    (d.s as { dispatch: InteractionSession['dispatch'] }).dispatch = async (action, options) => {
      const answer = await real(action, options);
      if (armed && answer.ok) { armed = false; d.hold(); }
      return answer;
    };
    const act = d.s.applySaved('picture', cause, { mode: 'layer' });
    await untilWaiting(d);
    const readAt = d.s.cursor();
    d.s.seek(d.s.log.records[0]!.id);
    await d.release();
    const answer = await act;
    expect(answer).toMatchObject({ ok: true, applied: [{ viewId: 'bar' }], refused: [{ viewId: 'scatter', rejected: movedSentence(readAt, d.s.log.records[0]!.id) }] });
  });
});

describe('an act with no await between its read and its commit', () => {
  it('lands at once, where it read, with the engine held: nothing could move in between', async () => {
    const d = heldDashboard();
    const [, second] = await twoCommits(d.s);
    d.hold();
    const noted = await d.s.dispatch({ verb: 'annotate', target: 'scatter', note: 'a note', cause });
    expect(noted).toMatchObject({ ok: true, commit: { parent: second } });
    const laid = await d.s.dispatch({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'grid', cause } as DispatchAction);
    expect(laid).toMatchObject({ ok: true, commit: { parent: (noted as { commit: { id: string } }).commit.id } });
    expect(d.waiting()).toBe(0);
  });
});

describe('replay', () => {
  it('re-performs the log in order, a refused act leaves nothing to replay, and its own walk refuses nothing', async () => {
    const d = heldDashboard();
    const [first] = await twoCommits(d.s);
    expect(await d.s.declareAnalysis('clustering', { cause })).toMatchObject({ commit: { viewId: 'analysis:clustering' } });
    d.hold();
    const refused = d.s.dispatch(pick('Party'));
    await untilWaiting(d);
    d.s.seek(first);
    await d.release();
    expect(await refused).toMatchObject({ ok: false, rejection: { code: 'stale-offer' } });
    const fresh = heldDashboard();
    expect(await fresh.s.replay(d.s.log.records)).toMatchObject({ ok: true, reran: 1, filed: 0 });
    expect(fresh.s.log.records.map((r) => [r.id, r.parent, r.viewId])).toEqual(d.s.log.records.map((r) => [r.id, r.parent, r.viewId]));
    expect(fresh.s.gaps()).toEqual([]);
  });
});

describe('the property: no landed commit stands on a position its act did not read', () => {
  /** A small seeded generator (mulberry32), so a failing seed replays. */
  function generator(seed: number) {
    let a = seed >>> 0;
    const next = (): number => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const int = (lo: number, hi: number): number => lo + Math.floor(next() * (hi - lo + 1));
    return { int, pick: <T,>(xs: readonly T[]): T => xs[int(0, xs.length - 1)]! };
  }
  const acts: (() => DispatchAction)[] = [
    () => pick('Party'),
    () => pick('Work'),
    () => pick(null),
    () => brush([60, 90]),
    () => brush(null),
    () => ({ verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category', cause }),
    () => ({ verb: 'describe', viewId: 'scatter', slot: 'caption', record: { text: 'words', author: { kind: 'human' } }, cause } as DispatchAction),
  ];

  it('over 150 generated interleavings of held acts, moves and releases', async () => {
    let landed = 0;
    let refused = 0;
    for (let seed = 1; seed <= 150; seed += 1) {
      const g = generator(seed);
      const d = heldDashboard();
      await twoCommits(d.s);
      d.hold();
      const started: { readonly readAt: string | null; readonly answer: Promise<DispatchResult> }[] = [];
      for (let step = 0; step < 12; step += 1) {
        const op = g.int(0, 5);
        if (op <= 1) {
          // an act starts: it reads the session now
          started.push({ readAt: d.s.cursor(), answer: d.s.dispatch(g.pick(acts)()) });
          await Promise.resolve();
        } else if (op === 2) {
          d.s.seek(g.pick(d.s.log.records).id); // a seek, back or forward
        } else if (op === 3) {
          await d.s.dispatch({ verb: 'annotate', target: 'bar', note: `note ${step}`, cause }); // an act with no read lands at once
        } else {
          await d.releaseOne();
        }
      }
      await d.release();
      for (const { readAt, answer } of started) {
        const a = await answer;
        // the oracle: what the test itself recorded the act read, never what the session says of it
        if (a.ok) {
          landed += 1;
          expect(a.commit?.parent, `seed ${seed}`).toBe(readAt);
        } else {
          refused += 1;
          expect(a.rejection.code, `seed ${seed}`).toBe('stale-offer');
          expect(a.rejection.detail.startsWith(`the history moved while this act ran: it read the session at ${offerStampOf(readAt)},`), `seed ${seed}`).toBe(true);
        }
      }
    }
    // the generator reached both sides of the law
    expect(landed).toBeGreaterThan(50);
    expect(refused).toBeGreaterThan(50);
  });
});

describe('an act the history did not move under is not moved by a single tick', () => {
  /** Measured on the base build (deb334c) with this exact fixture: the tick its commit landed at, and the tick it settled at. */
  const BASE = {
    point: { committedAt: 6, settledAt: 10 },
    interval: { committedAt: 6, settledAt: 10 },
    reencode: { committedAt: 4, settledAt: 8 },
    window: { committedAt: 3, settledAt: 5 },
    analysis: { committedAt: 18, settledAt: 28 },
    chart: { committedAt: 3, settledAt: 6 },
    bringOver: { committedAt: 7, settledAt: 13 },
    applySaved: { committedAt: 9, settledAt: 24 },
  };

  async function ticks(run: (s: InteractionSession) => Promise<unknown>, before?: (s: InteractionSession) => Promise<unknown>) {
    const s = buildDashboard(makeDashboardDef()).createSession(); // the plain memory engine, as measured
    if (before !== undefined) await before(s);
    const commits = s.log.records.length;
    let settled = false;
    let committedAt = -1;
    let tick = 0;
    void run(s).then(() => { settled = true; });
    while (!settled) {
      await Promise.resolve();
      tick += 1;
      if (committedAt < 0 && s.log.records.length > commits) committedAt = tick;
    }
    return { committedAt, settledAt: tick };
  }

  it('commits and settles at the microtask each act did before it was bound to its position', async () => {
    expect({
      point: await ticks((s) => s.dispatch(pick('Work'))),
      interval: await ticks((s) => s.dispatch(brush([60, 80]))),
      reencode: await ticks((s) => s.dispatch({ verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category', cause })),
      window: await ticks((s) => s.dispatch({ verb: 'navigate', viewId: 'scatter', window: { x: [60, 80] }, cause } as DispatchAction)),
      analysis: await ticks((s) => s.declareAnalysis('clustering', { cause })),
      chart: await ticks((s) => s.proposeChart({ id: 'c1', spec: { mark: 'point', encoding: { x: { field: 'price' }, y: { field: 'rating' } } } })),
      bringOver: await ticks((s) => s.bringOver(s.log.records[0]!.id), async (s) => {
        const a = (await s.dispatch(pick('Work'))) as Extract<DispatchResult, { ok: true }>;
        s.newPathAt(a.commit!.id, 'side');
        s.switchPath('main');
        s.seek(a.commit!.id);
        await s.dispatch(pick(null));
      }),
      applySaved: await ticks((s) => s.applySaved('p', cause), async (s) => {
        await s.dispatch(pick('Work'));
        await s.dispatch(brush([60, 80]));
        s.saveSelection('p', { live: 'all' });
        await s.dispatch(pick(null));
      }),
    }).toEqual(BASE);
  });
});
