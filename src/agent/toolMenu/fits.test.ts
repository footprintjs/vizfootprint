/**
 * WHAT VIZ TAKES, ITS TOOLS SAY. A host that checks a call against the schema of its tool must not turn away one that the
 * session would have carried out. So every call that lands here has to fit the schema an assistant reads.
 */
import { describe, expect, it } from 'vitest';
import { seeded } from '../admitDelta.generated.coverage.helpers.js';
import { anyCall, MENU_OF_ANY_CALL, WORLDS } from '../anyCall.coverage.helpers.js';
import { ACTS } from '../heldActs.coverage.helpers.js';
import { vizAsTools, vizToolDescriptors } from '../index.js';

interface Schema {
  readonly type?: string | readonly string[];
  readonly enum?: readonly unknown[];
  readonly properties?: Readonly<Record<string, Schema>>;
  readonly required?: readonly string[];
  readonly items?: Schema;
}

const typeOf = (value: unknown): string => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value);

/** Every place in `value` that the schema does not allow. */
function misfits(value: unknown, schema: Schema, at = ''): string[] {
  const type = typeOf(value);
  if (schema.type !== undefined && ![schema.type].flat().includes(type)) return [`${at} is ${type}`];
  if (schema.enum !== undefined && !schema.enum.includes(value)) return [`${at} is ${JSON.stringify(value)}`];
  if (type === 'array') return (value as unknown[]).flatMap((each, i) => misfits(each, schema.items ?? {}, `${at}[${i}]`));
  if (type !== 'object') return [];
  const given = value as Record<string, unknown>;
  const missing = (schema.required ?? []).filter((name) => !(name in given)).map((name) => `${at}.${name} is missing`);
  return [...missing, ...Object.entries(given).flatMap(([name, part]) => misfits(part, schema.properties?.[name] ?? {}, `${at}.${name}`))];
}

const schemas = new Map(vizToolDescriptors(MENU_OF_ANY_CALL).map((tool) => [tool.name, tool.inputSchema as Schema]));
const unfit = (tool: string, args: unknown): string[] => misfits(args, schemas.get(tool)!, tool);

describe('a call that lands fits the schema of its tool', () => {
  it('a link whose target follows the source, which no other kind of link can say', async () => {
    const link = { verb: 'link', source: 'scatter', kind: 'encoding', target: 'bar', response: 'follow' };
    expect(await vizAsTools(WORLDS['one table']!.fresh()).call('viz.dispatch', link)).toMatchObject({ ok: true });
    expect(unfit('viz.dispatch', link)).toEqual([]);
  });

  it.each(ACTS)('$what', ({ args }) => {
    expect(unfit('viz.dispatch', args)).toEqual([]);
  });

  it.each(Object.keys(WORLDS))('and so does any other one: %s', async (name) => {
    const [world, random] = [WORLDS[name]!, seeded(7)];
    const found = new Set<string>();
    let landed = 0;
    for (let session = world.fresh(), n = 0; n < 600; n += 1) {
      if (n % 60 === 0) session = world.fresh();
      const [tool, args] = anyCall(random, session, world);
      const { ok } = await vizAsTools(session, MENU_OF_ANY_CALL).call(tool, args);
      if (ok !== true) continue;
      landed += 1;
      unfit(tool, args).forEach((place) => found.add(place));
    }
    expect([...found]).toEqual([]);
    expect(landed).toBeGreaterThan(100);
  });
});
