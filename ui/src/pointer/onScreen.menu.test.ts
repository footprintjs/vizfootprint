/**
 * EVERY TOOL ON THE MENU, THROUGH `onScreen` WITH `ask`. The rows are the port's own two columns
 * (`src/agent/heldMenu.coverage.helpers.ts`, run against the port in `src/agent/heldAnswer.test.ts`): a call that
 * lands a commit is asked, whatever it shows, and nothing of it lands before the yes; a call that lands none is not
 * asked, and lands as it always did.
 *
 * | the call                 | asked | a yes                                   | a no                                          |
 * |--------------------------|-------|-----------------------------------------|-----------------------------------------------|
 * | lands a commit           | yes   | every commit it lands, the approval on each | nothing lands; one `declined` gap         |
 * | lands none               | no    | (not asked) the plain land, no approval | (not asked)                                   |
 */
import { describe, expect, it } from 'vitest';
// the session is built from the same source files the rows' helpers drive, so both hold one library
import { buildDashboard } from '../../../src/agent/index.js';
import type { InteractionSession } from '../../../src/session/index.js';
import { MENU, portOf, type MenuCase } from '../../../src/agent/heldMenu.coverage.helpers.js';
import { makeDashboardDef } from '../../../src/session/dashboard.fixture.js';
import { recordingStage, scriptedWhere } from './fakes.coverage.helpers.js';
import { createPointer, onScreen, type OnScreenAnswer, type OnScreenAsking, type Spot } from './index.js';

const FOUND: Spot = { found: true, box: { left: 30, top: 30, width: 20, height: 20 }, from: { x: 40, y: 40 }, to: { x: 40, y: 40 } };
const YES: OnScreenAnswer = { approval: { by: 'user', approver: 'the analyst' } };
const NO: OnScreenAnswer = { decline: { by: 'user', reason: 'not now' } };

/** The row's session, made ready, and the port over it shown by `onScreen` with an `ask` that notes what had landed when it was asked. */
async function made(row: MenuCase, answer: OnScreenAnswer) {
  const session: InteractionSession = buildDashboard(makeDashboardDef()).createSession();
  await row.setup?.(session);
  const before = session.log.records.length;
  const asked: { readonly asking: OnScreenAsking; readonly landedBefore: number }[] = [];
  const pointer = createPointer({ stage: recordingStage(), where: scriptedWhere([], () => FOUND), frames: null, reducedMotion: () => false });
  // no view is on screen: every act has no place, and the ask still happens
  const port = onScreen(portOf(session), {
    pointer,
    views: () => undefined,
    ask: async (asking) => {
      asked.push({ asking, landedBefore: session.log.records.length - before });
      return answer;
    },
  });
  return { session, before, asked, port };
}

describe('every tool on the menu, through onScreen with ask', () => {
  for (const row of MENU) {
    if (row.lands > 0) {
      it(`${row.what}: asked, nothing lands before the yes, and the yes is on each of its ${row.lands} commit${row.lands === 1 ? '' : 's'}`, async () => {
        const { session, before, asked, port } = await made(row, YES);
        const result = await port.call(row.tool, row.args, { toolCallId: 'call-7' });
        expect(asked).toHaveLength(1);
        expect(asked[0]!.landedBefore).toBe(0);
        expect(asked[0]!.asking.tool).toBe(row.tool.slice('viz.'.length));
        expect(result).not.toHaveProperty('reason');
        const landed = session.log.records.slice(before);
        expect(landed).toHaveLength(row.lands);
        expect(landed.map((record) => record.approval)).toEqual(landed.map(() => YES.approval));
      });

      it(`${row.what}: a no lands nothing and is recorded as one declined gap`, async () => {
        const { session, before, asked, port } = await made(row, NO);
        const gaps = session.gaps().length;
        expect(await port.call(row.tool, row.args, { toolCallId: 'call-7' })).toMatchObject({ ok: false, reason: 'DECLINED', shown: { status: 'declined' } });
        expect(asked).toHaveLength(1);
        expect(session.log.records.length).toBe(before);
        expect(session.gaps().slice(gaps).map((gap) => gap.code)).toEqual(['declined']);
      });
    } else {
      it(`${row.what}: not asked, and it lands as it always did, with no approval`, async () => {
        const { session, before, asked, port } = await made(row, YES);
        const result = await port.call(row.tool, row.args, { toolCallId: 'call-7' });
        expect(asked).toHaveLength(0);
        expect(result).not.toHaveProperty('reason', 'NOTHING_TO_APPROVE');
        expect(session.log.records.length).toBe(before);
        expect(JSON.stringify(session.log.records)).not.toContain('approval');
      });
    }
  }
});
