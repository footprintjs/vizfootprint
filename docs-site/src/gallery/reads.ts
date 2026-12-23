/** What the agent is told, as short lines. Every word comes from the library's own context. */
import type { DashboardContext, SessionViewState } from 'vizfootprint/ui';

export interface Line {
  readonly key: string;
  readonly name: string;
  readonly says: string;
}
/** The lines that change while a part is used. They never push the page: each keeps to one line. */
export const CHANGING: readonly string[] = ['open', 'marks', 'beside', 'picked', 'filters', 'step', 'why'];
export interface Told {
  readonly key: string;
  readonly title: string;
  readonly lines: readonly Line[];
}

type Chart = ReturnType<DashboardContext['read']>['charts'][number];

const some = (names: readonly unknown[]) => names.slice(0, 4).join(', ') + (names.length > 4 ? ` and ${names.length - 4} more` : '');
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : word === 'box' ? 'es' : 's'}`;
const worth = (value: unknown): string => (Array.isArray(value) ? value.map(worth).join(' to ') : typeof value === 'number' ? String(Math.round(value * 100) / 100) : typeof value === 'object' && value ? Object.values(value).map(worth).join(', ') : String(value));

/** A network counts what is drawn, and on a map of boxes it says which box is open. A drawing that does not count what is picked says it by name. */
function networkLines(details: NonNullable<Chart['details']>, byName: Line): Line[] {
  const n = (name: string) => Number(details[name] ?? 0);
  const listed = (of: readonly (readonly [count: number, word: string])[]) => of.filter(([count]) => count > 0).map(([count, word]) => plural(count, word)).join(', ');
  return [
    ...('edgesPerKind' in details ? [{ key: 'kinds', name: 'of each', says: String(details.edgesPerKind) }] : []),
    ...('openMap' in details ? [{ key: 'open', name: 'open', says: String(details.openMap) }] : []),
    { key: 'marks', name: 'drawn', says: listed([[n('boxes'), 'box'], [n('nodes'), 'node'], [n('edges') + n('lines'), 'edge']]) },
    ...('openMap' in details ? [{ key: 'beside', name: 'beside', says: n('beside') ? `${n('beside')} from outside` : 'none' }] : []),
    'nodesSelected' in details || 'edgesSelected' in details ? { ...byName, says: listed([[n('nodesSelected'), 'node'], [n('edgesSelected'), 'edge']]) || 'none' } : byName,
  ];
}

function chartLines(chart: Chart): Line[] {
  const lines: Line[] = [{ key: 'chart', name: 'chart', says: chart.kind }];
  for (const [key, channel] of Object.entries(chart.channels)) {
    if (!channel) continue;
    const { field, label, unit, domain, scale } = channel;
    const range = !domain ? '' : scale === 'band' || typeof domain[0] === 'string' ? some(domain) : (scale === 'date' ? domain.map((at) => new Date(Number(at)).toISOString().slice(0, 10)) : domain).map(worth).join(' to ');
    lines.push({ key, name: key, says: [[label ?? field, unit && `(${unit})`].filter(Boolean).join(' '), range].filter(Boolean).join(': ') });
  }
  const values = chart.outline?.values ?? [];
  const picked = { key: 'picked', name: 'picked', says: values.length ? (chart.outline!.exclude ? 'all but ' : '') + values.map(worth).join(', ') : 'none' };
  if (chart.kind === 'network' && chart.details) return [...lines, ...networkLines(chart.details, picked)];
  if (chart.marks !== undefined) lines.push({ key: 'marks', name: 'drawn', says: plural(chart.marks, 'mark') + (chart.omitted ? `, ${chart.omitted} left out` : '') });
  return [...lines, picked];
}

/** A set holds one value or another. Only an interval goes from one to another. */
function setWords({ values, exclude }: { readonly values: readonly unknown[]; readonly exclude?: boolean }): string {
  const each = values.length > 4 ? `${values.length} values` : values.map(worth).join(exclude ? ' and ' : ' or ');
  return exclude ? `all but ${each}` : each;
}
/** What a walk asked. */
const ASKED: Readonly<Record<string, (seed: unknown) => string>> = { downstream: (seed) => `what ${seed} reaches`, upstream: (seed) => `what leads to ${seed}`, ego: (seed) => `around ${seed}` };

type Pick = SessionViewState['selections'][number];
/** One pick in words. A walk is a question with an answer, so it says both. */
function pickWords({ kind, field, value }: Pick): string {
  if (kind === 'match') return `${field} = ${setWords(value as Parameters<typeof setWords>[0])}`;
  // a cell has a side for each of its two columns, and a side can be an interval
  if (kind === 'cell') return `${field} = ${(value as readonly unknown[]).map(worth).join(', ')}`;
  if (kind !== 'neighbourhood') return `${field} = ${worth(value)}`;
  const { seed, derivation, ids } = value as { readonly seed: unknown; readonly derivation: string; readonly ids: readonly unknown[] };
  return `${ASKED[derivation]?.(seed) ?? `${derivation} from ${seed}`}: ${plural(ids.length - 1, 'thing')}`;
}

/** Each chart on the screen, then what is picked and the last step. A line with nothing in it says so, and keeps its place. */
export function told(context: DashboardContext, state: SessionViewState): readonly Told[] {
  const charts = context.read().charts.map((chart) => ({ key: chart.viewId, title: chart.title ?? chart.viewId, lines: chartLines(chart) }));
  const picks = state.selections.filter(({ value }) => value !== null);
  const step = state.commits.find(({ id }) => id === state.cursor);
  return [
    ...charts,
    {
      key: 'session',
      title: 'The session',
      lines: [
        { key: 'filters', name: 'filters', says: picks.map(pickWords).join(', ') || 'none' },
        { key: 'step', name: 'step', says: !step ? 'none yet' : `${step.id}, by ${step.actor === 'agent' ? 'the agent' : 'a person'}` },
        { key: 'why', name: 'reason', says: (step?.actor === 'agent' && step.intent) || 'none given' },
      ],
    },
  ];
}
