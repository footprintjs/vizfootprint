/**
 * The FIRST lock, with the second removed.
 *
 * `../toolCall/ownVerb.ts` builds what `fork` and `bookmark` hand to
 * `dispatch` by name. This file puts the old spread back in its place (the
 * fault the audit found) and sends the audit's two inputs through the real
 * port: the admission of arguments alone refuses them, and nothing lands.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../toolCall/ownVerb.js', async (original) => ({
  ...(await original<typeof import('../toolCall/ownVerb.js')>()),
  forkArguments: (args: Record<string, unknown>) => ({ verb: 'fork', ...args }),
  bookmarkArguments: (args: Record<string, unknown>) => ({ verb: 'bookmark', ...args }),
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

describe('with the caller\'s arguments spread into `dispatch` again', () => {
  it.each([
    ['viz.bookmark', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', label: 'x' }],
    ['viz.fork', { verb: 'annotate', target: 'bar', note: 'hi' }],
  ])('%s %j is refused for its unlisted arguments and lands nothing', async (name, args) => {
    const session = await withOneSelection();
    const result = await vizAsTools(session).call(name, args);
    expect(result).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    expect(String(result['detail'])).toContain(`${name} does not take the arguments "verb"`);
    expect(session.log.records).toHaveLength(1);
    expect(session.bookmarks()).toEqual([]);
    expect(session.gaps()).toEqual([]);
  });

  it('the spread really is back here: a `verb` among the arguments replaces the tool\'s own, and listed arguments still do the tool\'s act', async () => {
    const { bookmarkArguments, forkArguments } = await import('../toolCall/ownVerb.js');
    expect(bookmarkArguments({ verb: 'select', label: 'x' })).toEqual({ verb: 'select', label: 'x' });
    expect(forkArguments({ verb: 'annotate' })).toEqual({ verb: 'annotate' });
    const session = await withOneSelection();
    expect(await vizAsTools(session).call('viz.bookmark', { label: 'x' })).toMatchObject({ ok: true, verb: 'bookmark' });
  });
});
