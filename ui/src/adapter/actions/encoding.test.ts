// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { createSessionView, sessionSource } from '../sessionView.js';

// ── the LIVE end-to-end integration (UI-0 landed: real buildDashboard session) ──
describe('createSessionView — REAL InteractionSession (UI-0 reencode end-to-end)', () => {
  async function liveView() {
    // test-only value import of the real L5 grammar (production ui code stays type-only)
    const { buildDashboard } = await import('vizfootprint/agent');
    const rows = [
      { id: 'a', category: 'Casual', price: 20, rating: 3 },
      { id: 'b', category: 'Formal', price: 120, rating: 5 },
      { id: 'c', category: 'Party', price: 60, rating: 4 },
    ];
    const dashboard = buildDashboard({
      meta: { title: 'ui integration' },
      data: { data: { rows } },
      actors: { scatter: { actor: 'user', label: 'Scatter' } },
      encodings: [{ viewId: 'scatter', chartKind: 'point', channels: ['x', 'y', 'color'], initial: { x: 'price', y: 'rating' } }],
      defaultTable: 'data',
    });
    const session = dashboard.createSession({ as: 'user' });
    return createSessionView(sessionSource(session), { as: 'user' });
  }

  it('projects the declared initial encodings + columns into state', async () => {
    const view = await liveView();
    await view.refresh();
    const s = view.getState();
    expect(s.encodings['scatter']).toEqual({ x: 'price', y: 'rating' });
    const scatter = s.views.find((v) => v.viewId === 'scatter')!;
    expect(scatter.encoding).toEqual({ x: 'price', y: 'rating' });
    expect(s.columns['data']!.map((c) => c.field)).toContain('rating'); // the table's list, stated once
    view.dispose();
  });

  it('reencode lands a cause-tagged commit and the fold updates the channel map', async () => {
    const view = await liveView();
    await view.refresh();
    await view.reencode('scatter', 'x', 'rating');
    const s = view.getState();
    // the encoding fold moved
    expect(s.encodings['scatter']).toEqual({ x: 'rating', y: 'rating' });
    // and it landed as a REAL commit in the provenance log (R1)
    const encCommit = s.commits.find((c) => c.viewId === 'encoding:scatter');
    expect(encCommit).toBeTruthy();
    expect(encCommit!.actor).toBe('user');
    expect(encCommit!.field).toBe('x'); // field carries the channel
    expect(encCommit!.value).toBe('rating'); // value carries the target field
    view.dispose();
  });

  it('seeking back in time restores the OLD encoding (branch-scoped fold)', async () => {
    const view = await liveView();
    await view.refresh();
    // land a first commit to seek back to
    await view.emit('scatter', { rawValue: [10, 100], encoding: { kind: 'interval', field: 'price' } }, 'brush');
    const firstCommit = view.getState().commits[0]!.id;
    await view.reencode('scatter', 'x', 'rating');
    expect(view.getState().encodings['scatter']!['x']).toBe('rating');
    // seek to before the reencode → the initial map is restored
    await view.seek(firstCommit);
    expect(view.getState().encodings['scatter']!['x']).toBe('price');
    view.dispose();
  });

  it('a seek the session refuses comes back as the SESSION\'s sentence, with nothing moved', async () => {
    const view = await liveView();
    await view.refresh();
    await view.emit('scatter', { rawValue: [10, 100], encoding: { kind: 'interval', field: 'price' } }, 'brush');
    const landed = view.getState().commits[0]!.id;
    expect(await view.seek(landed)).toEqual({ ok: true });
    const cursor = view.getState().cursor;
    // the session judges first and moves nothing (session README, law 1) — the adapter carries its words out
    expect(await view.seek('no-such-commit')).toEqual({ ok: false, sentence: 'no commit "no-such-commit" to seek to' });
    expect(view.getState().cursor).toBe(cursor);
    view.dispose();
  });

  it('an invalid channel is an honest typed gap, never a silent drop', async () => {
    const view = await liveView();
    await view.refresh();
    await view.reencode('scatter', 'theta', 'price'); // 'theta' not in the declared channels
    const s = view.getState();
    expect(s.encodings['scatter']).toEqual({ x: 'price', y: 'rating' }); // unchanged
    expect(s.gaps.some((g) => g.op === 'reencode')).toBe(true); // filed, not dropped
    view.dispose();
  });

  it('a press with no reason given records none: the step says itself, and a path it starts is named by its value', async () => {
    const view = await liveView();
    await view.refresh();
    const press = (category: string) => view.emit('scatter', { rawValue: category, encoding: { kind: 'point', field: 'category' } });
    await press('Formal');
    const first = view.getState().commits[0]!;
    expect(first).toMatchObject({ actor: 'user', label: 'category = Formal' });
    expect(first.intent).toBeUndefined();
    await press('Party');
    await view.seek(first.id);
    await press('Casual');
    expect(view.getState().paths.list.map((p) => p.name)).toEqual(['main', 'category-casual']);
    view.dispose();
  });

  it('BR-2 full loop: fork-on-act names a path; rename/switch/compare/bringOver/undo all land end to end', async () => {
    const view = await liveView();
    await view.refresh();

    // two commits on the first lineage
    await view.emit('scatter', { rawValue: [10, 100], encoding: { kind: 'interval', field: 'price' } }, 'opening brush');
    const first = view.getState().commits[0]!.id;
    await view.emit('scatter', { rawValue: [10, 50], encoding: { kind: 'interval', field: 'price' } }, 'narrower');
    expect(view.getState().paths.list.map((p) => p.name)).toEqual(['main']); // the root birth named the default path

    // seek back (detaches) then act → the fork auto-creates a SECOND named path
    await view.seek(first);
    expect(view.getState().paths.current).toBeNull();
    expect(view.getState().paths.detachedAt).toBe(first);
    await view.emit('scatter', { rawValue: [80, 100], encoding: { kind: 'interval', field: 'price' } }, 'premium end');
    const afterFork = view.getState();
    expect(afterFork.paths.list).toHaveLength(2);
    const forkName = afterFork.paths.current!;
    expect(forkName).not.toBe('main');
    expect(afterFork.paths.events.some((e) => e.type === 'create' && e.auto)).toBe(true);

    // rename the fork, then switch back to main and verify the pill-facing state
    await view.renamePath(forkName, 'premium');
    expect(view.getState().paths.current).toBe('premium');
    await view.switchPath('main');
    expect(view.getState().paths.current).toBe('main');

    // compare the two named paths — a real structured diff with row counts
    const diff = await view.compare('main', 'premium');
    expect(diff.ok).toBe(true);
    if (diff.ok) {
      expect(diff.ancestor).toBe(first);
      expect(diff.changed).toHaveLength(1); // the same scatter selection key, two different brushes
      expect(diff.changed[0]!.kind).toBe('selection');
      expect(typeof diff.a.rows).toBe('number');
    }

    // bring the premium brush over to main → an ordinary commit tagged replayedFrom
    const premiumTip = view.getState().paths.list.find((p) => p.name === 'premium')!.tip;
    await view.bringOver(premiumTip);
    const brought = view.getState().commits.at(-1)!;
    expect(brought.replayedFrom).toBe(premiumTip);

    // undo that step → an ordinary commit tagged revertOf
    await view.undo(brought.id);
    expect(view.getState().commits.at(-1)!.revertOf).toBe(brought.id);
    view.dispose();
  });
});
