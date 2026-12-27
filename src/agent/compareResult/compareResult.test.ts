import { describe, expect, it } from 'vitest';
import { buildDashboard, checkVizResult, VIZ_TOOL_OUTPUT_SCHEMAS, vizAsTools } from '../index.js';
import { groupByAnalysis } from '../../calculations/index.js';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';

function fixture(value: unknown) {
  return {
    ok: true,
    a: { ref: 'left', tip: 'c1', rows: 2 },
    b: { ref: 'right', tip: 'c2', rows: null },
    ancestor: null,
    changed: [],
    onlyA: [{ key: 'analysis:counts', value: { kind: 'analysis', analysisId: 'counts', field: 'result', value, commitId: 'c1' } }],
    onlyB: [],
  };
}

async function nativeAnalysisDiff(value: unknown) {
  const session = buildDashboard(makeDashboardDef()).createSession();
  const common = { actorMeta: { actor: 'system' }, kind: 'point', cause: { requestedBy: 'system', computedBy: 'system' } } as const;
  session.log.commit({ ...common, id: 'base', parent: null, viewId: 'annotation:base', field: 'note', value: 'base' });
  session.log.commit({ ...common, id: 'analysis', parent: 'base', viewId: 'analysis:counts', field: 'result', value });
  return vizAsTools(session).call('viz.compare', { a: 'analysis', b: 'base' });
}

const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;
const prefix = '/onlyA/0/value/value';
const fixed = ['/a/ref', '/b/ref', '/onlyA/0/key', '/onlyA/0/value/analysisId'];

describe('opt-in compare output checker', () => {
  it('checks native missing-ref and bad-payload results with text addresses and detaches records', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession();
    const port = vizAsTools(session);
    const missing = await port.call('viz.compare', { a: 'missing/a', b: 'missing~b' });
    const bad = await port.call('viz.compare', { a: 'main' });
    expect(checkVizResult('compare', missing)).toEqual({ ok: true, value: missing, personText: ['/gap/detail', '/gap/target'] });
    expect(checkVizResult('compare', bad)).toEqual({ ok: true, value: bad, personText: ['/detail'] });
    expect(checkVizResult('why', missing)).toEqual({ ok: false, problems: ['UNSUPPORTED_TOOL'] });
  });

  it('marks a descriptive analysis ID produced by native declaration and compare', async () => {
    const analysisId = 'Average price by category / monthly ~ review';
    const def = makeDashboardDef();
    const session = buildDashboard({
      ...def,
      analyses: { [analysisId]: groupByAnalysis({ id: analysisId, by: 'category', measure: 'price' }) },
    }).createSession();
    const port = vizAsTools(session);
    expect(await port.call('viz.dispatch', {
      verb: 'select', viewId: 'bar', field: 'category', value: 'Formal',
    })).toMatchObject({ ok: true });
    const base = session.log.records.at(-1)!.id;
    expect(await port.call('viz.declare_analysis', { analysisId })).toMatchObject({ ok: true });
    const tip = session.log.records.at(-1)!;
    expect(tip.viewId).toBe('analysis:' + analysisId);
    const result = await port.call('viz.compare', { a: tip.id, b: base });
    expect(result).toMatchObject({ ok: true, onlyA: [{ value: { kind: 'analysis', analysisId } }] });
    expect(checkVizResult('compare', result)).toMatchObject({
      ok: true, value: result, personText: expect.arrayContaining(['/onlyA/0/value/analysisId']),
    });
  });

  it('preserves arbitrary open names as own JSON data and records exact escaped pointers', () => {
    const open = JSON.parse('{"a~/é":[{"__proto__":"label"}],"ordinary":false}');
    const input = fixture(open);
    const answer = checkVizResult('compare', input);
    expect(answer).toEqual({ ok: true, value: input, personText: [...fixed, prefix + '/a~0~1é/0/__proto__'] });
    if (!answer.ok) throw new Error('Fixture refused');
    expect(answer.value).not.toBe(input);
    expect(answer.value.ok && answer.value.onlyA).not.toBe(input.onlyA);
    open['a~/é'][0].__proto__ = 'changed input';
    expect(JSON.stringify(answer.value)).toContain('"__proto__":"label"');
    expect(Object.isFrozen(VIZ_TOOL_OUTPUT_SCHEMAS.compare)).toBe(true);
    expect(() => Object.assign(VIZ_TOOL_OUTPUT_SCHEMAS.compare.oneOf[0]!, { additionalProperties: true })).toThrow();
    expect(checkVizResult('compare', { ...input, unexpected: 'ignored?' })).toEqual({ ok: false, problems: ['RESULT_INVALID'] });
  });

  it('copies nested negative zero as JSON positive zero and leaves the source intact', () => {
    const source = { readings: [{ zero: -0, positive: 0, negative: -2.5 }] };
    const input = fixture(source);
    const checked = checkVizResult('compare', input, { maxBytes: bytes(input) });
    if (!checked.ok || !checked.value.ok) throw new Error('Expected a successful compare');
    const entry = checked.value.onlyA[0]!.value;
    if (entry.kind !== 'analysis') throw new Error('Expected a folded analysis');
    const detached = entry.value as typeof source;
    expect(detached).not.toBe(source);
    expect(Object.is(source.readings[0]!.zero, -0)).toBe(true);
    expect(Object.is(detached.readings[0]!.zero, 0)).toBe(true);
    expect(detached.readings[0]).toEqual({ zero: 0, positive: 0, negative: -2.5 });
    expect(JSON.stringify(checked.value)).toBe(JSON.stringify(input));
  });

  it('bounds compact checked value and decoded string bytes independently', () => {
    const value = fixture({ message: 'é'.repeat(16) });
    const measured = bytes(value);
    expect(checkVizResult('compare', value, { maxBytes: measured, maxString: 32 }).ok).toBe(true);
    expect(checkVizResult('compare', value, { maxBytes: measured - 1 })).toEqual({ ok: false, problems: ['RESULT_LIMIT'] });
    expect(checkVizResult('compare', value, { maxBytes: measured, maxString: 31 })).toEqual({ ok: false, problems: ['RESULT_LIMIT'] });
    expect(checkVizResult('compare', value, { maxBytes: 0 })).toEqual({ ok: false, problems: ['INVALID_LIMITS'] });
    expect(checkVizResult('compare', fixture({ message: undefined }))).toEqual({ ok: false, problems: ['RESULT_INVALID'] });
    const read = { count: 0 };
    const accessor = Object.defineProperty({}, 'message', { enumerable: true, get() { read.count += 1; return 'text'; } });
    expect(checkVizResult('compare', fixture(accessor))).toEqual({ ok: false, problems: ['RESULT_INVALID'] });
    expect(read.count).toBe(0);
  });

  it('refuses malformed closed fields and still accepts a plain null-prototype object', () => {
    const good = fixture(null);
    const bad = [
      { ...good, changed: {} },
      { ...good, ancestor: [] },
      { ...good, a: { tip: 'c1', rows: 2 } },
      { ...good, a: { ...good.a, extra: true } },
      { ...good, a: { ...good.a, rows: -1 } },
      { ok: false, gap: { code: 'wrong', op: 'compare', detail: 'missing', ts: 0 } },
      { ...good, onlyA: [{ key: 'link:one', value: { kind: 'link', edgeId: 'one', commitId: 'c1',
        link: { source: 'a', target: 'b', kind: 'unknown', response: 'highlight' } } }] },
    ];
    for (const value of bad) expect(checkVizResult('compare', value)).toEqual({ ok: false, problems: ['RESULT_INVALID'] });
    const bare = Object.assign(Object.create(null) as Record<string, string>, { label: 'ordinary' });
    expect(checkVizResult('compare', fixture(bare))).toEqual({
      ok: true, value: fixture({ label: 'ordinary' }), personText: [...fixed, prefix + '/label'],
    });
  });

  it('refuses non-JSON containers and cyclic references without reading private properties', () => {
    class ForeignArray extends Array<number> {}
    const cycle: { next?: object } = {};
    cycle.next = cycle;
    const malformed = [new ForeignArray(1), new Date(0), { [Symbol('not a JSON key')]: true }, cycle];
    for (const value of malformed) {
      expect(checkVizResult('compare', fixture(value))).toEqual({ ok: false, problems: ['RESULT_INVALID'] });
    }
  });

  it('refuses wide arrays, wide objects, and deeply nested open values', () => {
    const width = 8_193;
    const many = Array.from({ length: width }, (_, index) => [String(index), null]);
    let deep: unknown = null;
    for (let index = 0; index < 65; index++) deep = [deep];
    for (const value of [Array(width).fill(null), Object.fromEntries(many), deep]) {
      expect(checkVizResult('compare', fixture(value))).toEqual({ ok: false, problems: ['RESULT_LIMIT'] });
    }
  });

  it('covers folded analysis, encoding, link and prose records from the existing history owner', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession();
    const common = { actorMeta: { actor: 'system' }, kind: 'point', cause: { requestedBy: 'system', computedBy: 'system' } } as const;
    session.log.commit({ ...common, id: 'base', parent: null, viewId: 'annotation:base', field: 'note', value: 'base' });
    session.log.commit({ ...common, id: 'encoded', parent: 'base', viewId: 'encoding:bar', field: 'x', value: 'category' });
    session.log.commit({ ...common, id: 'prose', parent: 'encoded', viewId: 'prose:bar', field: 'title', value: { text: 'Human title', options: ['compact', { emphasized: false }] } });
    session.log.commit({ ...common, id: 'linked', parent: 'prose', viewId: 'link:bar:encoding→scatter', field: 'response',
      value: { source: 'bar', kind: 'encoding', target: 'scatter', response: 'follow', channels: [{ from: 'x', to: 'y' }], fold: 'Compare the matching rows.' } });
    session.log.commit({ ...common, id: 'analysis', parent: 'base', viewId: 'analysis:counts', field: 'result', value: { tag: 'counted' } });
    const result = await vizAsTools(session).call('viz.compare', { a: 'linked', b: 'analysis' });
    const answer = checkVizResult('compare', result);
    expect(answer).toMatchObject({ ok: true, value: result });
    if (!answer.ok || !answer.value.ok) throw new Error('Expected a successful compare');
    expect(answer.value.onlyA.map((row) => row.value.kind)).toEqual(['encoding', 'link', 'prose']);
    expect(answer.value.onlyB.map((row) => row.value.kind)).toEqual(['analysis']);
    expect(answer.personText).toEqual(expect.arrayContaining([
      '/onlyA/1/value/link/fold', '/onlyA/2/value/record/text',
      '/onlyA/2/value/record/options/0', '/onlyB/0/value/analysisId', '/onlyB/0/value/value/tag',
    ]));
  });

  it('charges exact escaped JSON pointer bytes on a native served result', async () => {
    const first = 'a'.repeat(2028);
    for (const [length, accepted] of [[1755, true], [1756, false]] as const) {
      const last = 'b'.repeat(length);
      const value = await nativeAnalysisDiff({ [first]: Array(31).fill('x'), [last]: 'x' });
      const expected = [...fixed, ...Array.from({ length: 31 }, (_, i) => prefix + '/' + first + '/' + i), prefix + '/' + last];
      expect(bytes(expected)).toBe(accepted ? 65_536 : 65_537);
      expect(bytes(value)).toBeLessThan(64 * 1024);
      const result = checkVizResult('compare', value);
      expect(result).toEqual(accepted
        ? { ok: true, value, personText: expected }
        : { ok: false, problems: ['PERSON_TEXT_LIMIT'] });
    }
  });

  it('enforces the independent pointer count on native served results', async () => {
    for (const n of [1020, 1021]) {
      const list = Array(n).fill('x');
      const value = await nativeAnalysisDiff({ list });
      const expected = [...fixed, ...list.map((_, i) => prefix + '/list/' + i)];
      expect(expected).toHaveLength(n === 1020 ? 1024 : 1025);
      expect(bytes(expected)).toBeLessThan(64 * 1024);
      const result = checkVizResult('compare', value);
      expect(result).toEqual(n === 1020
        ? { ok: true, value, personText: expected }
        : { ok: false, problems: ['PERSON_TEXT_LIMIT'] });
    }
    expect(checkVizResult('compare', fixture([...Array(1020).fill('x'), 100])).ok).toBe(true);
  });
});
