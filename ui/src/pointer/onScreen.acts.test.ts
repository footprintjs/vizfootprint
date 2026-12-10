/**
 * EVERY KIND OF ACT AN AGENT SENDS, ASKED ON SCREEN BEFORE IT LANDS, END TO END: the port over the host's own
 * session, `onScreen` with `ask`, and the session's record. The rows are the port's (`src/agent/heldActs.coverage.helpers.ts`,
 * run against the port alone in `src/agent/heldActKinds.test.ts`); the tools that land other acts are the rows of
 * `onScreen.menu.test.ts`. No view is on screen, so every act has no place and is asked all the same.
 *
 * | the person                           | what lands                       | the record                                    |
 * |--------------------------------------|----------------------------------|-----------------------------------------------|
 * | says yes                             | the act, once                    | its commit holds `approval: { by: 'user', approver }` |
 * | says no                              | nothing                          | one `declined` gap under the act's verb and target |
 * | acts while asked, then says yes      | the person's act only            | nothing: the yes is recorded nowhere (`moved`) |
 * | …on a session the library did not build | the person's act only         | nothing (before, the act landed with no approval) |
 * | gives no answer in time              | nothing                          | nothing                                       |
 * | is asked while a dispose ends it     | nothing                          | nothing; the ask's signal aborts              |
 * | is asked about two calls in the line | both: the second is read after the first landed | each commit holds its yes          |
 * | is asked about two calls the host prepared at one position | the first only | the second is refused as moved      |
 */
import { describe, expect, it, vi } from 'vitest';
import { vizAsTools } from '../../../src/agent/index.js';
import { declineAct } from '../../../src/session/approvedAct.js';
import type { InteractionSession } from '../../../src/session/index.js';
import { ACTS, madeAct, personMoves, type ActCase } from '../../../src/agent/heldActs.coverage.helpers.js';
import { recordingStage, scriptedWhere } from './fakes.coverage.helpers.js';
import { ASKED_DETAIL } from './words.js';
import { createPointer, onScreen, type OnScreenAnswer, type OnScreenAsking, type Spot } from './index.js';

const FOUND: Spot = { found: true, box: { left: 30, top: 30, width: 20, height: 20 }, from: { x: 40, y: 40 }, to: { x: 40, y: 40 } };
const YES: OnScreenAnswer = { approval: { by: 'user', approver: 'the analyst' } };
const NO: OnScreenAnswer = { decline: { by: 'user', reason: 'not now' } };
const NEVER = (): Promise<OnScreenAnswer> => new Promise<OnScreenAnswer>(() => undefined);

/** What must not move when nothing lands: the log, the cursor, the paths, the gaps. */
const standing = (s: InteractionSession): string => JSON.stringify({ log: s.log.records, head: s.head, cursor: s.cursor(), paths: s.paths({ includeArchived: true }), gaps: s.gaps() });

/** A session the library did not build: it has no door to record a decline, so its port has no place for a yes. */
const foreign = (built: InteractionSession): InteractionSession =>
  new Proxy(built, {
    has: (target, key) => key !== declineAct && Reflect.has(target, key),
    get: (target, key) => {
      const value = Reflect.get(target, key, target) as unknown;
      return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });

/** The row's session, and the port over it shown by `onScreen` with an `ask` that answers as `answer` does. */
async function shown(row: ActCase, answer: (session: InteractionSession) => Promise<OnScreenAnswer>, askWithin?: number, wrap: (s: InteractionSession) => InteractionSession = (s) => s) {
  const history = await madeAct(row);
  const session = history.session;
  const [before, still] = [session.log.records.length, standing(session)];
  const asked: { readonly asking: OnScreenAsking; readonly movedBefore: boolean }[] = [];
  const pointer = createPointer({ stage: recordingStage(), where: scriptedWhere([], () => FOUND), frames: null, reducedMotion: () => false });
  const port = onScreen(vizAsTools(wrap(session)), {
    pointer,
    views: () => undefined,
    ...(askWithin !== undefined ? { askWithin } : {}),
    ask: (asking: OnScreenAsking): Promise<OnScreenAnswer> => {
      asked.push({ asking, movedBefore: standing(session) !== still });
      return answer(session);
    },
  });
  return { history, session, before, still, asked, pointer, port };
}

describe('every kind of act, asked on screen before it lands', () => {
  for (const row of ACTS) {
    it(`${row.what}: a yes — asked once with nothing landed before the answer, then it lands once with who approved`, async () => {
      const { session, before, asked, port } = await shown(row, async () => YES);
      const result = await port.call('viz.dispatch', row.args, { toolCallId: 'call-1' });
      expect(result).toMatchObject({ ok: true });
      expect(asked).toHaveLength(1);
      expect(asked[0]!.movedBefore).toBe(false);
      const landed = session.log.records.slice(before);
      expect(landed).toHaveLength(1);
      expect(landed[0]!.approval).toEqual(YES.approval);
    });

    it(`${row.what}: a no — nothing lands, and the session files it as declined`, async () => {
      const { session, before, asked, port } = await shown(row, async () => NO);
      const gaps = session.gaps().length;
      expect(await port.call('viz.dispatch', row.args)).toMatchObject({ ok: false, reason: 'DECLINED', shown: { status: 'declined' } });
      expect(asked).toHaveLength(1);
      expect(session.log.records).toHaveLength(before);
      expect(session.gaps().slice(gaps).map(({ code, op, target }) => ({ code, op, target }))).toEqual([{ code: 'declined', op: row.op, target: row.target }]);
    });

    it(`${row.what}: the person acts while asked, then says yes — only the person's act lands; the yes is not landed and recorded nowhere`, async () => {
      const { session, before, port } = await shown(row, async (s) => {
        await personMoves(s);
        return YES;
      });
      const gaps = session.gaps().length;
      // one rule with a place on screen or none: a placed act's press is not drawn, an act with no place is not landed
      const result = await port.call('viz.dispatch', row.args);
      expect(result).toMatchObject({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.sessionMoved, shown: { status: 'moved' } });
      expect(session.log.records).toHaveLength(before + 1);
      expect(JSON.stringify(session.log.records)).not.toContain('approval');
      expect(session.gaps()).toHaveLength(gaps);
    });

    it(`${row.what}: on a session the library did not build, the person acts while asked, then says yes — nothing of the call lands`, async () => {
      const { session, before, port } = await shown(row, async (s) => {
        await personMoves(s);
        return YES;
      }, undefined, foreign);
      const gaps = session.gaps().length;
      // its port has no place for the yes (NOTHING_TO_APPROVE), so a plain land after the move would land the act
      // with no approval; the move is judged first, and nothing is landed
      expect(await port.call('viz.dispatch', row.args)).toMatchObject({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.sessionMoved, shown: { status: 'moved' } });
      expect(session.log.records).toHaveLength(before + 1);
      expect(session.gaps()).toHaveLength(gaps);
    });

    it(`${row.what}: no answer in time — nothing lands, nothing is recorded, and the answer says so`, async () => {
      const { session, still, asked, port } = await shown(row, NEVER, 5);
      expect(await port.call('viz.dispatch', row.args)).toMatchObject({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.notAnswered, shown: { status: 'not-answered' } });
      expect(asked[0]!.asking.signal.aborted).toBe(true);
      expect(standing(session)).toBe(still);
    });

    it(`${row.what}: a dispose while asked — nothing lands, nothing is recorded, and the ask's signal aborts`, async () => {
      const { session, still, asked, pointer, port } = await shown(row, NEVER);
      const landing = port.call('viz.dispatch', row.args);
      await vi.waitFor(() => expect(asked).toHaveLength(1));
      pointer.dispose();
      expect(await landing).toMatchObject({ ok: false, reason: 'NOT_LANDED', shown: { status: 'stopped' } });
      expect(asked[0]!.asking.signal.aborted).toBe(true);
      expect(standing(session)).toBe(still);
    });

    it(`${row.what}: two calls in the line, a yes to each — the second is read once the first has landed, so both land, each with its yes`, async () => {
      const { session, before, asked, port } = await shown(row, async () => YES);
      const [first, second] = await Promise.all([
        port.call('viz.dispatch', row.args),
        port.call('viz.dispatch', { verb: 'annotate', target: 'scatter', note: 'and this one' }),
      ]);
      expect(asked).toHaveLength(2);
      expect([first, second]).toMatchObject([{ ok: true }, { ok: true }]);
      expect(session.log.records.slice(before).map((record) => record.approval)).toEqual([YES.approval, YES.approval]);
    });

    it(`${row.what}: two calls the host prepared at one position, a yes to each — the first lands, the second is refused as moved`, async () => {
      const { session, before, asked, port } = await shown(row, async () => YES);
      const one = await port.prepare('viz.dispatch', row.args);
      const other = await port.prepare('viz.dispatch', { verb: 'annotate', target: 'scatter', note: 'and this one' });
      if (one.status !== 'ready' || other.status !== 'ready') throw new Error('expected two ready calls');
      const [first, second] = await Promise.all([one.land(), other.land()]);
      expect(asked).toHaveLength(2);
      expect(first).toMatchObject({ ok: true });
      expect(second).toMatchObject({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.sessionMoved, shown: { status: 'moved' } });
      const landed = session.log.records.slice(before);
      expect(landed).toHaveLength(1);
      expect(landed[0]!.approval).toEqual(YES.approval);
    });
  }
});
