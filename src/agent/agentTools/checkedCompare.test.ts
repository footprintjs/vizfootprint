/** `outputSchemas: ['compare']`: the tool says what shape its answer has, and an answer that has another one is not given. */
import { describe, expect, it, vi } from 'vitest';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import { buildDashboard, checkVizResult, VIZ_TOOL_OUTPUT_SCHEMAS, vizAsTools, vizToolNames } from '../index.js';
import { vizAgentTools } from './index.js';

const CHECKED = { outputSchemas: ['compare'] } as const;
const BROKE = { ok: false, reason: 'BROKE_OFF', detail: 'The call broke off. Look how the dashboard stands before you repeat it.' };

/** Two steps, the second one a pick of a cell, so that the comparison has something in it. */
async function twoSteps() {
  const def = makeDashboardDef();
  const session = buildDashboard({
    ...def,
    actors: { ...def.actors, heatmap: { actor: 'user' } },
    capabilities: [{ viewId: 'heatmap', canProbe: true, encodings: ['cell'] }],
  }).createSession();
  const port = vizAsTools(session);
  const first = await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' });
  const cell = await port.call('viz.dispatch', { verb: 'select', viewId: 'heatmap', fields: ['price', 'category'], values: [[100, 150], 'Formal'] });
  expect([first, cell]).toMatchObject([{ ok: true }, { ok: true }]);
  return { session, port, input: { a: (cell['commit'] as { id: string }).id, b: (first['commit'] as { id: string }).id } };
}

describe('the menu', () => {
  it.each(['dotted', 'api-safe'] as const)('only compare says a shape, and only when the app asks for it: %s names', async (style) => {
    const { session } = await twoSteps();
    const namespace = 'store.viz';
    const name = vizToolNames({ namespace, style }).encode(namespace + '.compare');
    const plain = vizAgentTools(session, { namespace, names: style }).tools;
    const said = vizAgentTools(session, { namespace, names: style, ...CHECKED }).tools;
    expect(plain.filter((tool) => 'outputSchema' in tool)).toStrictEqual([]);
    expect(said).toStrictEqual(plain.map((tool) => (tool.name === name ? { ...tool, outputSchema: VIZ_TOOL_OUTPUT_SCHEMAS.compare } : tool)));
    expect(vizAgentTools(session, { outputSchemas: [] }).tools.some((tool) => 'outputSchema' in tool)).toBe(false);
  });

  it('gives each app a copy of the shape', async () => {
    const { session } = await twoSteps();
    const compare = () => vizAgentTools(session, CHECKED).tools.find(({ name }) => name === 'viz.compare')!;
    Object.assign(compare().outputSchema!, { type: 'array' });
    expect(compare().outputSchema).toMatchObject({ type: 'object' });
  });
});

describe('the answer', () => {
  it('is the ordinary one, for a comparison and for a refusal', async () => {
    const { session, input } = await twoSteps();
    const calls = [input, { a: 'ghost', b: 'main' }, { a: 'main' }].map((ask) => ({ name: 'viz.compare', input: ask }));
    const answers = await vizAgentTools(session, CHECKED).turn(calls);
    expect(answers).toStrictEqual(await vizAgentTools((await twoSteps()).session).turn(calls));
    expect(answers).toMatchObject([{ ok: true, onlyA: [{ value: { clause: { fields: ['price', 'category'] } } }] }, { ok: false, gap: { op: 'compare' } }, { ok: false, reason: 'PAYLOAD_INVALID' }]);
    for (const answer of answers) expect(checkVizResult('compare', answer).ok).toBe(true);
  });

  it('is not given when it has another shape, and the app hears why', async () => {
    const { session, input } = await twoSteps();
    const real = await session.compare(input.a, input.b);
    vi.spyOn(session, 'compare').mockResolvedValue({ ...real, extra: 'inert fixture' } as never);
    const onFault = vi.fn();
    const call = { name: 'viz.compare', input };
    expect(await vizAgentTools(session, { ...CHECKED, onFault }).turn([call])).toStrictEqual([BROKE]);
    expect(onFault).toHaveBeenCalledExactlyOnceWith(new Error('The answer does not fit its schema: RESULT_INVALID.'));
    expect(await vizAgentTools(session).turn([call])).toMatchObject([{ ok: true, extra: 'inert fixture' }]); // nobody asked for the check
  });

  it.each([{ fields: ['price'] }, { fields: ['price', 5] }, { fields: ['price', 'category', 'extra'] }])('a pair of columns that is none does not fit: $fields', async ({ fields }) => {
    const { port, input } = await twoSteps();
    const result = structuredClone(await port.call('viz.compare', input)) as { onlyA: { value: { clause: { fields: unknown } } }[] };
    result.onlyA[0]!.value.clause.fields = fields;
    expect(checkVizResult('compare', result as never)).toEqual({ ok: false, problems: ['RESULT_INVALID'] });
  });
});
