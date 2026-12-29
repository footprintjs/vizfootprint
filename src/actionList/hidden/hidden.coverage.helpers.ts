/** A dashboard with two columns to hide. Their values look like nothing else, so a search through any answer finds them. */
import { clustering, correlation, formula, groupBy } from '../../calculations/index.js';
import { buildDashboard } from '../../def/index.js';
import type { VizToolsOptions } from '../../agent/index.js';

const [DAYS, PAYS] = [['Qzmon', 'Qztue', 'Qzwed'], [918271, 918272.5, 918274]] as const;
export const [DAY, PAY] = [DAYS[0], PAYS[0]];
export const HIDDEN = ['day', 'pay'];

const rows = Array.from({ length: 9 }, (_, i) => ({ id: `d${i}`, day: DAYS[i % 3]!, pay: PAYS[(i * 2) % 3]!, cups: 40 + i }));
export const dashboard = () => buildDashboard({
  data: { sales: { rows, key: 'id' } },
  defaultTable: 'sales',
  actors: { bars: { actor: 'user', label: 'Bars' }, dots: { actor: 'user', label: 'Dots' } },
  encodings: [
    { viewId: 'bars', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'day', y: 'cups' } },
    { viewId: 'dots', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'pay', y: 'cups' } },
  ],
  capabilities: ['bars', 'dots'].map((viewId) => ({ viewId, canProbe: true, encodings: ['point', 'interval', 'cell'] })),
}, { analyses: [clustering, correlation, formula, groupBy] }).createSession();

const cause = { requestedBy: 'user', computedBy: 'user', intent: 'a click' } as const;
/** A person's click on a bar. */
export const click = (field: string, value: string) => ({ verb: 'select', viewId: 'bars', field, value, cause }) as const;
/** What a person does, on the hidden columns too. */
export async function personPlays(session: ReturnType<typeof dashboard>): Promise<void> {
  await session.dispatch(click('day', DAY));
  await session.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', record: { text: 'Many cups.', author: { kind: 'human' } }, cause });
  await session.dispatch({ verb: 'filter', viewId: 'dots', field: 'pay', range: [PAY, 918273], cause });
  await session.dispatch({ verb: 'select', viewId: 'bars', fields: ['day', 'cups'], values: [DAY, [40, 44]], cause });
  await session.declareAnalysis('groups', { def: { builtin: 'clustering', table: 'sales', column: 'pay', k: 2 }, cause });
  session.saveSelection('mine', { live: 'all' }, 'user');
}

export const ALL_TOOLS: Omit<VizToolsOptions, 'as'> = { gestures: ['step', 'clear_all', 'rows', 'open', 'hover'], notes: true, chartKinds: true, selectionActors: true };

/** Whether a value of a hidden column stands anywhere in it, under whatever name. */
export const tells = (answer: unknown): boolean => /Qz(mon|tue|wed)|91827\d/.test(JSON.stringify(answer) ?? '');
