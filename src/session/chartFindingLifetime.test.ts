import { describe, expect, it, vi } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { vizAsTools } from '../agent/vizAsTools.js';
import { makeDashboardDef } from './dashboard.fixture.js';
import { findingsByView } from '../log/chartFinding.js';
import type { DispatchAction } from './types.js';

const session = () => buildDashboard(makeDashboardDef()).createSession();
const cause = { requestedBy: 'agent', computedBy: 'agent' } as const;
const finding = { kind: 'marks', label: 'Known group', field: 'category', value: 'Formal' } as const;
const add = { verb: 'annotate', target: 'bar', note: '', finding, cause } as const;

describe('one addressed chart finding', () => {
  it('refuses malformed declarations, carries an agent add to a branch, and never promotes a person’s record to an agent finding', async () => {
    const s = session();
    const plain = { verb: 'annotate', target: 'bar', note: 'A note', cause } as const;
    expect(await s.dispatch({ ...plain, note: null } as unknown as DispatchAction)).toMatchObject({ ok: false });
    expect(await s.dispatch({ ...add, finding: {} } as unknown as DispatchAction)).toMatchObject({ ok: false });
    const seed = await s.dispatch(plain);
    const original = await s.dispatch(add);
    if (!seed.ok || !seed.commit || !original.ok || !original.commit) throw Error('Missing fixture commits');
    expect(findingsByView([{ ...original.commit, viewId: 'annotation:user', cause: { requestedBy: 'user', computedBy: 'user' } }]).size).toBe(0);
    expect(s.newPathAt(seed.commit.id, 'another').ok).toBe(true);
    expect(await s.bringOver(original.commit.id, { as: 'agent' })).toMatchObject({ ok: true, recipe: { apply: 'annotation', finding } });
    const copied = s.log.records.at(-1)!;
    expect(copied.id).not.toBe(original.commit.id);
    const remove = await s.dispatch({ ...plain, finding: { kind: 'remove', id: copied.id } });
    if (!remove.ok || !remove.commit) throw Error('Could not remove the copy');
    expect(s.newPathAt(copied.id, 'retained-copy').ok).toBe(true);
    expect(await s.bringOver(remove.commit.id, { as: 'user' })).toMatchObject({ ok: true, recipe: { apply: 'annotation', finding: { kind: 'remove', id: copied.id } } });
    expect((await s.overview()).views.find(v => v.viewId === 'bar')!.annotations).toBeUndefined();
  });

  it.each(['cursor', 'table'] as const)('refuses publication when the %s changes during the read', async change => {
    const s = session();
    // Hold the real row read exactly where the view's own provider is consulted.
    const rt = (s as unknown as { runtime: { sources: Record<string, { version: string }>, providerFor(t: string): { evaluate(...args: unknown[]): Promise<unknown> } } }).runtime;
    const provider = rt.providerFor('data'), evaluate = provider.evaluate.bind(provider);
    vi.spyOn(provider, 'evaluate').mockImplementationOnce(async (...args) => {
      if (change === 'cursor') await s.dispatch({ verb: 'annotate', target: 'bar', note: 'Other act', cause });
      else rt.sources.data = { version: 'replacement' };
      return evaluate(...args);
    });
    expect(await s.dispatch(add)).toMatchObject({ ok: false });
    expect(s.log.records.map(c => c.value)).toEqual(change === 'cursor' ? ['Other act'] : []);
  });

  it('preserves the agent call correlation in the add commit', async () => {
    const s = session();
    const tools = vizAsTools(s, { annotations: true });
    const result = await tools.call('viz.annotate', { viewId: 'bar', finding }, { toolCallId: 'call-1', correlationId: 'review-7' });
    expect(result.ok).toBe(true);
    expect(s.log.records.at(-1)?.correlationId).toBe('review-7');
  });
});
