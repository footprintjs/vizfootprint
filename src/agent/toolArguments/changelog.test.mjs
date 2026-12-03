/**
 * The CHANGELOG tells a caller what to do instead. This test runs that advice
 * AS WRITTEN: it reads the one `port.call('viz.dispatch', ...)` example out of
 * `CHANGELOG.md` and evaluates it against a real port, so the advice cannot be
 * something a caller follows and is refused for.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';

const changelog = readFileSync(new URL('../../../CHANGELOG.md', import.meta.url), 'utf8');
const examples = [...changelog.matchAll(/`(port\.call\('viz\.dispatch',[^`]+)`/g)].map((match) => match[1]);

const open = () => {
  const session = buildDashboard(makeDashboardDef()).createSession();
  return { session, port: vizAsTools(session, { as: 'agent' }) };
};

describe('the advice in the CHANGELOG, run as written', () => {
  it('the CHANGELOG holds exactly one example of the call', () => {
    expect(examples).toHaveLength(1);
  });

  it('the example lands its act, stamped with the identity and the label from the third argument, and files no gap row', async () => {
    const { session, port } = open();
    const result = await new Function('port', `return ${examples[0]};`)(port);
    expect(result).toMatchObject({ ok: true, verb: 'select' });
    expect(session.log.records).toHaveLength(1);
    expect(session.log.records[0]).toMatchObject({ agentCall: { toolCallId: 'call-1', runId: 'run-1' }, correlationId: 'turn-1' });
    expect(session.gaps()).toEqual([]);
  });

  it('`runId` and `correlationId` are optional, as it says', async () => {
    const { session, port } = open();
    expect(await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' }, { toolCallId: 'call-1' })).toMatchObject({ ok: true });
    expect(session.log.records[0].agentCall).toEqual({ toolCallId: 'call-1' });
    expect(session.gaps()).toEqual([]);
  });

  it.each([
    ['an `agentCall` field in place of the two ids', { agentCall: { toolCallId: 'call-1', runId: 'run-1' } }],
    ['a `correlationId` alone', { correlationId: 'turn-1' }],
    ['an empty object', {}],
  ])('a third argument with no `toolCallId` (%s) is refused and files a gap row, as it says', async (_what, context) => {
    const { session, port } = open();
    const result = await port.call('viz.bookmark', { label: 'kept' }, context);
    expect(result).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'agentCall must carry a non-empty toolCallId', gap: { code: 'guard-failed' } });
    expect(session.bookmarks()).toEqual([]);
    expect(session.gaps()).toHaveLength(1);
  });

  it('on the budgeted `viz.whats_here` and on `viz.selection_changes` that refusal is in their own words and files no gap row, as it says', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession();
    const position = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });
    const budgeted = vizAsTools(session, { as: 'agent', overviewMaxBytes: 16_000, readPosition: () => position });
    // its own code, and since the overview refusals say why, a sentence for the reader that holds the grant
    expect(await budgeted.call('viz.whats_here', {}, {})).toEqual({ ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE', detail: expect.stringContaining('`toolCallId`') });
    const grant = { session, revision: 'v1', reader: 'agent', allows: () => true };
    const history = vizAsTools(session, { as: 'agent', selectionHistory: () => grant });
    expect(await history.call('viz.selection_changes', {}, {})).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    expect(session.gaps()).toEqual([]);
    // the same third argument on another tool of the same ports does file its row
    expect(await history.call('viz.bookmark', { label: 'kept' }, {})).toMatchObject({ ok: false, gap: { code: 'guard-failed' } });
    expect(await budgeted.call('viz.bookmark', { label: 'kept' }, {})).toMatchObject({ ok: false, gap: { code: 'guard-failed' } });
    expect(session.gaps()).toHaveLength(2);
    expect(session.bookmarks()).toEqual([]);
  });

  it('the same ids among the tool\'s arguments are refused, and that refusal files no gap row, as it says', async () => {
    const { session, port } = open();
    const result = await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', toolCallId: 'call-1', runId: 'run-1', correlationId: 'turn-1' });
    expect(result).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    expect(result.detail).toContain('viz.dispatch does not take the arguments "toolCallId", "runId", "correlationId".');
    expect(session.log.records).toEqual([]);
    expect(session.gaps()).toEqual([]);
  });
});
