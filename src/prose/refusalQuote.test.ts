/**
 * Caller text in a naming, linked-note or agent refusal
 *
 * | Case | 4.0.0 | After |
 * | --- | --- | --- |
 * | C0 | JSON escapes on all three paths | Same |
 * | DEL or C1 | Raw in a naming refusal, escaped by linked notes and agent replies | Escaped on all three |
 * | Printable text, quote, backslash, format character or lone surrogate | Existing quoted spelling | Same |
 * | Text crossing the 40- or 60-unit boundary | Each path uses its own cut and suffix | Same |
 */
import { expect, it } from 'vitest';
import { buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { canonicalText } from 'vizfootprint/def';
import { unparseLinks } from 'vizfootprint/prose';

const port = vizAsTools(buildDashboard({ data: { items: { rows: [{ name: 'spring' }] } }, actors: {} }).createSession());

async function expectRefusals(text: string, naming: string, linked = naming): Promise<void> {
  expect(() => canonicalText({ [text]: 1n })).toThrow(`$[${naming}]`);
  const refusal = unparseLinks(text, [
    { span: [0, text.length], commit: 's1' },
    { span: [1, text.length], commit: 's2' },
  ], { commits: new Map([['s1', 'first'], ['s2', 'second']]), bookmarks: new Map(), saved: new Map() });
  expect(refusal).toMatchObject({ ok: false, sentence: expect.stringContaining(linked) });
  const reply = await port.call('viz.whats_here', { [text]: true });
  expect(reply).toMatchObject({ ok: false, detail: expect.stringContaining(linked) });
}

it.each([['C0', 0, 31], ['DEL', 127, 127], ['C1', 128, 159]] as const)(
  'escapes each %s control on all three public refusal paths', async (_, first, last) => {
    for (let unit = first; unit <= last; unit++) {
      const text = `a${String.fromCharCode(unit)}b`;
      const expected = unit < 32 ? JSON.stringify(text) : `"a\\u${unit.toString(16).padStart(4, '0')}b"`;
      await expectRefusals(text, expected);
    }
  },
);

it('preserves quoted printable text and escaped nonprinting characters', async () => {
  await expectRefusals('é "雪" \\ 🦉', JSON.stringify('é "雪" \\ 🦉'));
  await expectRefusals('a\u2066b\u2028c\u2029d\ud800', '"a\\u2066b\\u2028c\\u2029d\\ud800"');
});

it('keeps each path’s UTF-16 limit and suffix when a cut splits a pair', async () => {
  const first = ' '.repeat(39);
  const middle = ' '.repeat(18);
  const text = first + '🦉' + middle + '🦉';
  await expectRefusals(text, `"${first}\\ud83e"… (61 characters)`,
    `"${first}🦉${middle}\\ud83e" (the first 60 of 61 characters)`);
});
