/**
 * The SECOND lock, with the first removed.
 *
 * `../toolArguments` refuses an unlisted argument before any tool runs, so
 * through the port nobody can see what `fork` and `bookmark` would do with
 * one. This file takes that admission away (every argument is let through, as
 * before the fix) and sends the audit's two inputs through the real port: what
 * each tool hands to `dispatch` is still its own verb and its own listed
 * arguments, because `ownVerb.ts` builds it by name.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../toolArguments/admission.js', () => ({
  argumentAdmission: () => (_name: string, raw: unknown) => ({ args: (raw ?? {}) as Record<string, unknown> }),
}));

const { buildDashboard, vizAsTools } = await import('../index.js');
const { makeDashboardDef } = await import('../../session/dashboard.fixture.js');

/** A session holding one human selection, so there is a commit to bookmark and to fork from. */
async function withOneSelection() {
  const session = buildDashboard(makeDashboardDef()).createSession();
  const landed = await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Casual', cause: { requestedBy: 'user', computedBy: 'user' } }, { as: 'user' });
  expect(landed.ok).toBe(true);
  return session;
}

describe('with the admission of arguments removed', () => {
  it('the audit\'s bookmark input lands a bookmark, never the selection its `verb` asked for', async () => {
    const session = await withOneSelection();
    const result = await vizAsTools(session).call('viz.bookmark', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', label: 'x' });
    expect(result).toMatchObject({ ok: true, verb: 'bookmark', bookmark: { label: 'x' } });
    expect(session.log.records).toHaveLength(1);
    expect(session.bookmarks()).toHaveLength(1);
  });

  it('the audit\'s fork input is a fork with nothing to start from, never the annotation its `verb` asked for', async () => {
    const session = await withOneSelection();
    const result = await vizAsTools(session).call('viz.fork', { verb: 'annotate', target: 'bar', note: 'hi' });
    expect(result).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'fork requires a string fromCommitId' });
    expect(session.log.records).toHaveLength(1);
  });

  it('the admission really is removed here: `dispatch` takes an unlisted name again', async () => {
    const session = await withOneSelection();
    const result = await vizAsTools(session).call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', bogus: 1 });
    expect(result).toMatchObject({ ok: true, verb: 'select' });
    expect(session.log.records).toHaveLength(2);
  });
});
