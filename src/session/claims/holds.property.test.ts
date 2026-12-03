/**
 * PROPERTY: `holds` implies that an INDEPENDENT recount at the cited position
 * equals the claim's value. Seeded: each seed acts at random (pick a category
 * or clear it, filter a price range or clear it, step back and branch), then
 * writes claims on commits of its lineage, some true and some off by one. The
 * oracle is plain JavaScript over the fixture's rows and the state each
 * commit was made in — it shares no code with the reader.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../../def/index.js';
import { CATEGORIES, makeDashboardDef, SAMPLE_ROWS } from '../dashboard.fixture.js';
import type { Cause } from '../../cause/index.js';
import type { ProseRef } from '../../prose/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user' };
interface State { readonly category: string | null; readonly range: readonly [number, number] | null }
const recount = (s: State): number =>
  SAMPLE_ROWS.filter((r) => (s.category === null || r.category === s.category) && (s.range === null || ((r.price as number) >= s.range[0] && (r.price as number) <= s.range[1]))).length;

/** mulberry32: a small seeded generator, so a failing seed can be run again by its number. */
function seeded(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

describe('holds implies an independent recount at that position equals the value', () => {
  it.each(SEEDS)('seed %i', async (seed) => {
    const pick = seeded(seed);
    const s = buildDashboard(makeDashboardDef()).createSession();
    const stateAt = new Map<string, State>();
    let here: State = { category: null, range: null };
    for (let step = 0; step < 12; step++) {
      const move = pick(5);
      if (move === 0 && stateAt.size > 0) {
        const ids = [...stateAt.keys()];
        const back = ids[pick(ids.length)]!;
        s.seek(back); // the next act branches off here
        here = stateAt.get(back)!;
        continue;
      }
      if (move <= 2) {
        const category = pick(6) === 0 ? null : CATEGORIES[pick(CATEGORIES.length)]!;
        const r = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: category, cause });
        if (!r.ok) throw new Error(JSON.stringify(r));
        here = { ...here, category };
        stateAt.set(r.commit!.id, here);
      } else {
        const lo = 50 + pick(80);
        const range = pick(6) === 0 ? null : ([lo, lo + pick(60)] as const);
        const r = await s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range, cause });
        if (!r.ok) throw new Error(JSON.stringify(r));
        here = { ...here, range };
        stateAt.set(r.commit!.id, here);
      }
    }
    const lineage = s.commits('path').map((c) => c.id).filter((id) => stateAt.has(id));
    if (lineage.length === 0) return; // a seed that only stepped back has nothing to cite
    const refs: ProseRef[] = [];
    let text = '';
    for (let k = 0; k < 1 + pick(6); k++) {
      const at = lineage[pick(lineage.length)]!;
      const value = Math.max(0, recount(stateAt.get(at)!) + (pick(3) - 1)); // true, or off by one
      const start = text.length;
      text += `${value} `;
      refs.push({ span: [start, start + String(value).length], commit: at, claim: { measure: 'rows', value } });
    }
    const r = await s.dispatch({ verb: 'describe', viewId: 'note:p', slot: 'caption', record: { text, author: { kind: 'human' }, refs }, cause });
    if (!r.ok) throw new Error(JSON.stringify(r));
    const served = (await s.overview()).notes[0]!.prose[0]!.refs;
    for (const [i, ref] of served.entries()) {
      const truth = recount(stateAt.get(refs[i]!.commit!)!);
      expect(ref.check?.at).toBe(refs[i]!.commit);
      if (ref.check?.status === 'holds') expect([truth, ref.check.recorded]).toEqual([refs[i]!.claim!.value, truth]);
      else expect([ref.check?.status, ref.check?.recorded, truth === refs[i]!.claim!.value]).toEqual(['differs', truth, false]);
    }
  });
});
