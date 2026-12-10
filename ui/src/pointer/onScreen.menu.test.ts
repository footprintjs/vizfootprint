/**
 * EVERY TOOL ON THE MENU, THROUGH `onScreen` WITH `ask`. The rows are the port's own two columns
 * (`src/agent/heldMenu.coverage.helpers.ts`, run against the port in `src/agent/heldAnswer.test.ts`). A call is
 * asked when EITHER the port says it lands a commit (`approvable`) OR it shows an act or an item that is not a look;
 * nothing of it lands before the answer.
 *
 * | the call                                        | asked | a yes                                        | a no                                         |
 * |-------------------------------------------------|-------|----------------------------------------------|----------------------------------------------|
 * | lands a commit                                  | yes   | every commit it lands, the approval on each  | nothing moves; one `declined` gap            |
 * | lands none, and shows an act or a step          | yes   | the plain land; `says` adds the yes is recorded nowhere | nothing moves, nothing recorded; `NOT_LANDED`, `declinedNowhere` |
 * | lands none, and shows nothing or only looks     | no    | (not asked) the plain land, no approval      | (not asked)                                  |
 * | lands a commit on a session the library did not build | yes | it lands, with no approval, and says so | nothing moves, nothing recorded              |
 *
 * And for every row: a dispose while the person is asked (no place on screen) ends the ask, its signal aborted,
 * nothing moved, and the next call goes on; an answer that is not the person's (`by: 'agent'`) is no answer; a call
 * that is not asked takes `land({ approval })` to the port as an `onScreen` with no `ask` does.
 */
import { describe, expect, it, vi } from 'vitest';
import { declineAct } from '../../../src/session/approvedAct.js';
// the session is built from the same source files the rows' helpers drive, so both hold one library
import { buildDashboard } from '../../../src/agent/index.js';
import type { InteractionSession } from '../../../src/session/index.js';
import { MENU, portOf, type MenuCase } from '../../../src/agent/heldMenu.coverage.helpers.js';
import { makeDashboardDef } from '../../../src/session/dashboard.fixture.js';
import { recordingStage, scriptedWhere } from './fakes.coverage.helpers.js';
import { ASKED_DETAIL, said } from './words.js';
import { createPointer, onScreen, type OnScreenAnswer, type OnScreenAsking, type Spot } from './index.js';

const FOUND: Spot = { found: true, box: { left: 30, top: 30, width: 20, height: 20 }, from: { x: 40, y: 40 }, to: { x: 40, y: 40 } };
const YES: OnScreenAnswer = { approval: { by: 'user', approver: 'the analyst' } };
const NO: OnScreenAnswer = { decline: { by: 'user', reason: 'not now' } };

/** What must not move when nothing lands: the log, the cursor, the paths, the gaps. */
const standing = (s: InteractionSession): string => JSON.stringify({ log: s.log.records, head: s.head, cursor: s.cursor(), paths: s.paths({ includeArchived: true }), gaps: s.gaps() });

/** A session the library did not build: it has no door to record a decline, so its calls have no place for a yes or a no. */
const foreign = (built: InteractionSession): InteractionSession =>
  new Proxy(built, {
    has: (target, key) => key !== declineAct && Reflect.has(target, key),
    get: (target, key) => {
      const value = Reflect.get(target, key, target) as unknown;
      return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });

/** The row's session, made ready, and the port over it shown by `onScreen` with an `ask` that notes what had moved when it was asked. */
async function made(row: MenuCase, answer: OnScreenAnswer | 'never' | 'no ask', wrap: (s: InteractionSession) => InteractionSession = (s) => s) {
  const session: InteractionSession = buildDashboard(makeDashboardDef()).createSession();
  await row.setup?.(session);
  const before = session.log.records.length;
  const still = standing(session);
  const asked: { readonly asking: OnScreenAsking; readonly movedBefore: boolean }[] = [];
  const pointer = createPointer({ stage: recordingStage(), where: scriptedWhere([], () => FOUND), frames: null, reducedMotion: () => false });
  // no view is on screen: every act has no place, and the ask still happens
  const port = onScreen(portOf(wrap(session)), {
    pointer,
    views: () => undefined,
    ...(answer === 'no ask'
      ? {}
      : {
          ask: async (asking: OnScreenAsking): Promise<OnScreenAnswer> => {
            asked.push({ asking, movedBefore: standing(session) !== still });
            return answer === 'never' ? new Promise<OnScreenAnswer>(() => undefined) : answer;
          },
        }),
  });
  const prepared = await port.prepare(row.tool, row.args, { toolCallId: 'call-7' });
  if (prepared.status !== 'ready') throw new Error(`expected a ready call: ${row.what}`);
  // what the call shows says it may land something: an act, or an item that is not a look
  const shows = prepared.act !== undefined || prepared.shows?.some((item) => item.kind !== 'look') === true;
  return { session, before, still, asked, prepared, shows, pointer, port };
}

describe('every tool on the menu, through onScreen with ask', () => {
  for (const row of MENU) {
    it(`${row.what}: asked exactly when it lands a commit or shows something that may; a yes lands it, and nothing moves before the answer`, async () => {
      const { session, before, asked, prepared, shows } = await made(row, YES);
      const result = await prepared.land();
      expect(asked.length, 'asked').toBe(row.lands > 0 || shows ? 1 : 0);
      for (const one of asked) expect(one.movedBefore, 'something moved before the yes').toBe(false);
      expect(result).not.toHaveProperty('reason', 'NOTHING_TO_APPROVE');
      const landed = session.log.records.slice(before);
      expect(landed).toHaveLength(row.lands);
      // the yes is on every commit the call lands; a call that lands none carries none, and says so when it was asked
      expect(landed.map((record) => record.approval)).toEqual(landed.map(() => YES.approval));
      if (row.lands === 0 && asked.length === 1) expect(String((result['shown'] as { says: string }).says)).toContain(said.yesRecordedNowhere());
    });

    it(`${row.what}: a no stops it: nothing moves, and the no is a declined gap only where the call lands a commit`, async () => {
      const { session, still, asked, prepared, shows } = await made(row, NO);
      const gaps = session.gaps().length;
      const result = await prepared.land();
      if (row.lands === 0 && !shows) {
        // not asked: it lands as it always did
        expect(asked).toHaveLength(0);
        return;
      }
      expect(asked).toHaveLength(1);
      expect(session.log.records.length).toBe(JSON.parse(still).log.length);
      if (row.lands > 0) {
        expect(result).toMatchObject({ ok: false, reason: 'DECLINED', shown: { status: 'declined' } });
        expect(session.gaps().slice(gaps).map((gap) => gap.code)).toEqual(['declined']);
      } else {
        expect(result).toMatchObject({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.declinedNowhere, shown: { status: 'declined' } });
        expect(standing(session)).toBe(still);
      }
    });
  }

  it('the two columns are both reached: some rows asked for their commits, some for what they show, some not asked', async () => {
    const kinds = new Set<string>();
    for (const row of MENU) {
      const { shows } = await made(row, YES);
      kinds.add(row.lands > 0 ? 'commit' : shows ? 'shows' : 'none');
    }
    expect([...kinds].sort()).toEqual(['commit', 'none', 'shows']);
  });
});

describe('every tool on the menu: a dispose, an answer not the person\'s, a land that states an approval', () => {
  for (const row of MENU) {
    it(`${row.what}: a dispose while the person is asked ends the ask: its signal aborts, nothing moves, and the next call goes on`, async () => {
      const { session, still, asked, prepared, shows, pointer, port } = await made(row, 'never');
      if (row.lands === 0 && !shows) return;
      const landing = prepared.land();
      await vi.waitFor(() => expect(asked).toHaveLength(1));
      pointer.dispose();
      expect(await landing).toMatchObject({ ok: false, reason: 'NOT_LANDED', shown: { status: 'stopped' } });
      expect(asked[0]!.asking.signal.aborted).toBe(true);
      expect(standing(session)).toBe(still);
      // the line is let go: a read after it answers
      expect(await port.call('viz.whats_here', {})).not.toHaveProperty('reason', 'NOT_LANDED');
    });

    it(`${row.what}: a yes or a no that is not the person's is no answer: nothing moves, nothing recorded`, async () => {
      for (const answer of [{ approval: { by: 'agent' } }, { decline: { by: 'agent', reason: 'not now' } }] as const) {
        const { session, still, asked, prepared, shows } = await made(row, answer as OnScreenAnswer);
        const result = await prepared.land();
        if (row.lands === 0 && !shows) continue;
        expect(asked).toHaveLength(1);
        expect(result).toMatchObject({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.notAnswered, shown: { status: 'not-answered' } });
        expect(String((result['shown'] as { says: string }).says)).toContain("the answer was not the person's");
        expect(standing(session)).toBe(still);
      }
    });

    it(`${row.what}: land({ approval }) is refused as one source only when the call is asked; otherwise it reaches the port as with no ask`, async () => {
      const asking = await made(row, YES);
      const plain = await made(row, 'no ask');
      const approval = { approval: { by: 'user', approver: 'the analyst' } } as const;
      const result = await asking.prepared.land(approval);
      if (row.lands > 0 || asking.shows) {
        expect(result).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: ASKED_DETAIL.oneSource });
        return;
      }
      expect(asking.asked).toHaveLength(0);
      expect(result).toEqual(await plain.prepared.land(approval));
      expect(standing(asking.session)).toBe(standing(plain.session));
    });
  }
});

describe('a session the library did not build: approvable still says what lands', () => {
  for (const row of MENU.filter((one) => one.lands > 0)) {
    it(`${row.what}: asked; a yes lands it with no approval and says so; a no moves nothing and is recorded nowhere`, async () => {
      const yes = await made(row, YES, foreign);
      expect(yes.prepared.approvable).toBe(true);
      const landed = await yes.prepared.land();
      expect(yes.asked).toHaveLength(1);
      expect(yes.session.log.records.length - yes.before).toBe(row.lands);
      expect(JSON.stringify(yes.session.log.records)).not.toContain('approval');
      expect(String((landed['shown'] as { says: string }).says)).toContain(said.yesRecordedNowhere());
      const no = await made(row, NO, foreign);
      expect(await no.prepared.land()).toMatchObject({ ok: false, reason: 'NOT_LANDED', detail: ASKED_DETAIL.declinedNowhere, shown: { status: 'declined' } });
      expect(standing(no.session)).toBe(no.still);
    });
  }
});
