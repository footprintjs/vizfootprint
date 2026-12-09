/**
 * THE BACK / FORWARD RULE, MOVED BELOW THE SCREEN, ANSWERS AS IT DID.
 *
 * `oldBack` / `oldForward` below are the rule as the UI adapter wrote it
 * (`ui/src/adapter/stepNav.ts` before the move), kept word for word as the
 * oracle. Seeded generated histories — trees of up to 40 commits in append
 * order, a random head, every commit and "no cursor" as the cursor — must give
 * the same answer from both, and a real session must move along the rule.
 *
 * | case                         | back            | forward                                       |
 * |------------------------------|-----------------|-----------------------------------------------|
 * | no cursor (null or '')       | null            | null                                          |
 * | the root                     | null            | its child on the active path, else the first  |
 * | a leaf                       | its parent      | null                                          |
 * | one child                    | its parent      | that child                                    |
 * | several children, one active | its parent      | the active one                                |
 * | several, none active         | its parent      | the earliest-created                          |
 */
import { describe, expect, it } from 'vitest';
import { stepBackTarget, stepForwardTarget, type StepNode } from './stepTargets.js';
import { buildDashboard } from '../def/index.js';
import { makeDashboardDef } from './dashboard.fixture.js';

// ── the oracle: the UI adapter's rule before the move, unchanged ─────────────────
function oldPathToRoot<T extends StepNode>(records: readonly T[], id: string | null): T[] {
  if (!id) return [];
  const byId = new Map(records.map((r) => [r.id, r]));
  const chain: T[] = [];
  const seen = new Set<string>();
  let cur: string | null = id;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const rec = byId.get(cur);
    if (!rec) break;
    chain.push(rec);
    cur = rec.parent;
  }
  return chain.reverse();
}
function oldBack<T extends StepNode>(records: readonly T[], cursor: string | null): string | null {
  if (!cursor) return null;
  return records.find((r) => r.id === cursor)?.parent ?? null;
}
function oldForward<T extends StepNode>(records: readonly T[], cursor: string | null, head: string | null): string | null {
  if (!cursor) return null;
  const children = records.filter((r) => r.parent === cursor);
  if (children.length === 0) return null;
  if (children.length === 1) return children[0]!.id;
  const active = new Set(oldPathToRoot(records, head).map((r) => r.id));
  const onActive = children.find((c) => active.has(c.id));
  return (onActive ?? children[0]!).id;
}

/** A small seeded generator (mulberry32), so a failure names the seed that made it. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A tree in append order: each commit's parent is an earlier commit, or (rarely) none — a second root. */
function history(next: () => number): StepNode[] {
  const size = Math.floor(next() * 40);
  const records: StepNode[] = [];
  for (let i = 0; i < size; i++) {
    const parent = i === 0 || next() < 0.05 ? null : records[Math.floor(next() * i)]!.id;
    records.push({ id: `s${i + 1}`, parent });
  }
  return records;
}

describe('the moved rule equals the old one over generated histories', () => {
  it('for every cursor and a random head, on 500 seeded trees', () => {
    let compared = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const next = random(seed);
      const records = history(next);
      const heads = [null, '', ...(records.length ? [records[Math.floor(next() * records.length)]!.id] : []), 'not-in-the-log'];
      for (const head of heads) {
        for (const cursor of [null, '', 'not-in-the-log', ...records.map((r) => r.id)]) {
          expect(stepBackTarget(records, cursor), `seed ${seed}, back from ${cursor}`).toBe(oldBack(records, cursor));
          expect(stepForwardTarget(records, cursor, head), `seed ${seed}, forward from ${cursor}, head ${head}`).toBe(oldForward(records, cursor, head));
          compared++;
        }
      }
    }
    // the generator really did make trees with branches to choose between
    expect(compared).toBeGreaterThan(20_000);
  });

  it('the generated trees include the cases the table names', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 500; seed++) {
      const next = random(seed);
      const records = history(next);
      for (const r of records) {
        const children = records.filter((c) => c.parent === r.id).length;
        seen.add(children === 0 ? 'leaf' : children === 1 ? 'one child' : 'several children');
        if (r.parent === null && r !== records[0]) seen.add('a second root');
      }
    }
    expect([...seen].sort()).toEqual(['a second root', 'leaf', 'one child', 'several children']);
  });
});

describe('a session moves along the rule with seek', () => {
  it('back to the parent, forward along the active path after a branch, and nothing past either end', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession();
    const cause = { requestedBy: 'user', computedBy: 'user' } as const;
    const select = (value: string) => session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value, cause }, { as: 'user' });
    await select('Work');
    await select('Party');
    await select('Formal');
    const [first, second, third] = session.log.records.map((r) => r.id);
    const back = () => stepBackTarget(session.log.records, session.cursor());
    const forward = () => stepForwardTarget(session.log.records, session.cursor(), session.head);

    expect(back()).toBe(second);
    expect(session.seek(back()!, 'user').ok).toBe(true);
    expect(session.seek(back()!, 'user').ok).toBe(true);
    expect(session.cursor()).toBe(first);
    expect(back()).toBe(null);
    // branch from the first step: the new commit becomes the head, and forward from the first follows it
    await select('Summer');
    const branched = session.log.records.at(-1)!.id;
    expect(session.seek(first!, 'user').ok).toBe(true);
    expect(forward()).toBe(branched);
    expect(session.seek(forward()!, 'user').ok).toBe(true);
    expect(forward()).toBe(null);
    // the old lineage stays a leaf the same way: nothing forward of its tip
    expect(session.seek(third!, 'user').ok).toBe(true);
    expect(forward()).toBe(null);
    expect(back()).toBe(second);
  });
});
