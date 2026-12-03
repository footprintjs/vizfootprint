/**
 * collisions.test.ts — the three collisions the design note reproduced on the
 * 32-bit check do not collide under `contentName`.
 *
 * Each is made here as the note made it: ten characters chosen by meeting in
 * the middle over the FNV-1a state (the step is invertible, so no birthday
 * search is needed), in place of one free text of a real input — a bookmark
 * label in a served answer, a definition's title, a row's label. The old check
 * is written out in `./collide.coverage.helpers.ts` (FNV-1a, 32 bits, over
 * UTF-16 units, as `../source/hash.ts` computes it), so this test does not
 * move when the callers do: it shows the two texts share the old check, and
 * differ by name.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { stableJson } from '../source/stableJson.js';
import { canonicalText } from './canonical.js';
import { contentName, contentNameOfText } from './contentName.js';
import { collide, oldCheck } from './collide.coverage.helpers.js';

describe('the old check, written out here, is FNV-1a 32', () => {
  it.each([
    ['', '811c9dc5'],
    ['a', 'e40c292c'],
    ['foobar', 'bf9cf968'],
  ])('%j gives %s', (text, check) => {
    expect(oldCheck(text)).toBe(check);
  });
});

describe('three collisions on the old check, three different content names', () => {
  it('a served answer and the same answer with a chosen bookmark label (row 1 of the note)', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
    const port = vizAsTools(session);
    await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' });
    await port.call('viz.bookmark', { label: 'quarterly!' });
    const served = JSON.parse(JSON.stringify(await port.call('viz.whats_here'))) as Record<string, unknown>;
    // the answer's content, as its name reads it: without the keys that say how one reply was delivered
    const content = Object.fromEntries(Object.entries(served).filter(([key]) => !['since', 'omitted', 'overviewCoverage'].includes(key)));
    const text = canonicalText(content);
    expect(text).toBe(stableJson(content));
    const [other] = collide(text, text.indexOf('"quarterly!"') + 1, 10);
    const otherContent = JSON.parse(other) as unknown;

    expect(other).not.toBe(text);
    expect(oldCheck(other)).toBe(oldCheck(text));
    expect(other.length).toBe(text.length);
    expect(contentName('answer', otherContent)).not.toBe(contentName('answer', content));
    expect(contentNameOfText('answer', other)).not.toBe(contentNameOfText('answer', text));
  });

  it('a definition and the same definition with a chosen title (row 2 of the note)', () => {
    const def = makeDashboardDef();
    // a definition holds functions, which only the revision's own rule writes (its pull request); the old text is stableJson's
    const text = stableJson(def);
    const meta = def.meta as { readonly title: string };
    const [other, ten] = collide(text, text.indexOf(`"title":${JSON.stringify(meta.title)}`) + '"title":"'.length, meta.title.length);
    const chosen = { ...def, meta: { ...meta, title: ten } };

    expect(stableJson(chosen)).toBe(other);
    expect(oldCheck(other)).toBe(oldCheck(text));
    expect(contentNameOfText('revision', other)).not.toBe(contentNameOfText('revision', text));
  });

  it('a landed row and the same row with a chosen label (row 5 of the note)', () => {
    const row = { id: 7, label: 'zzzzzzzzzz', price: 120 };
    // the text a growing row's digest is taken over: sorted columns, U+001F inside a column, U+001E between
    const digestText = (r: Record<string, unknown>): string =>
      Object.keys(r)
        .sort()
        .map((column) => `${column}\u001f${String(JSON.stringify(r[column]))}`)
        .join('\u001e');
    const text = digestText(row);
    const [other, ten] = collide(text, text.indexOf('"zzzzzzzzzz"') + 1, 10);
    const chosen = { ...row, label: ten };

    expect(digestText(chosen)).toBe(other);
    expect(oldCheck(other)).toBe(oldCheck(text));
    expect(contentName('row', chosen)).not.toBe(contentName('row', row));
  });
});
