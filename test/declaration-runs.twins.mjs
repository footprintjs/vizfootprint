/**
 * RUNS OF DECLARATIONS NO AGENT MADE, by every actor — the acts a host that
 * uses no agent declaration performs, written once and run against two builds.
 * `declaration-runs.before.json` is what the build before the name rule
 * (`src/session/declarationOwnership.ts`) answered; `declaration-runs.test.mjs`
 * asks the current build the same acts and requires the same answers and the
 * same commits.
 *
 * Every declaration here is the definition's, the host's or a person's. Every
 * run is by an agent, a person or the system: as declared, again, over a name
 * another non-agent declaration holds, and — for a person and the system, and
 * for an agent where the name there is free or the analysis's own — on a table
 * the run chose. An agent's run on a table it chose over a name a person's
 * analysis holds is refused since the rule, by design, and is not a twin.
 */
const ROWS = [
  { id: 'a', region: 'north', cases: 120, population: 1000 },
  { id: 'b', region: 'north', cases: 30, population: 600 },
  { id: 'c', region: 'south', cases: 45, population: 900 },
];
const OTHER = [
  { id: 'x', region: 'west', cases: 5, population: 50 },
  { id: 'y', region: 'west', cases: 500, population: 5000 },
  { id: 'z', region: 'east', cases: 7, population: 70 },
];
const rate = (name, table = 'cells') => ({ builtin: 'derive', table, name, column: { ops: 1, kind: 'row', expr: { op: 'div', args: [{ col: 'cases' }, { col: 'population' }] } } });
const agg = (name) => ({ builtin: 'aggregate', table: 'cells', name, ops: 1, groupBy: ['region'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } }] });

export function definition() {
  return {
    data: {
      cells: { rows: ROWS.map((r) => ({ ...r })), key: 'id' },
      other: { rows: OTHER.map((r) => ({ ...r })), key: 'id' },
      stats: { filledBy: 'fill', columns: { region: { role: 'dimension' }, count: { role: 'measure' } } },
    },
    actors: { grid: { actor: 'user', label: 'The grid' } },
    analyses: {
      rate: rate('rate'),
      agg: agg('by_region'),
      clus: { builtin: 'clustering', column: 'cases', k: 2, table: 'cells' },
      fill: { builtin: 'groupBy', by: 'region', measure: 'cases' },
    },
    defaultTable: 'cells',
  };
}

const causeOf = (actor) => ({ requestedBy: actor, computedBy: actor === 'user' ? 'user' : 'system', intent: 'a twin' });

/** What an act answered, as data — nothing that differs between two runs of one build. */
function answerOf(res) {
  return {
    ok: res.result.ok,
    commit: res.commit?.id ?? null,
    materialized: res.materialized ?? null,
    gap: res.gap === undefined ? null : { code: res.gap.code, detail: res.gap.detail },
  };
}

/** One actor's acts, on a fresh session: the answers, the log's commits, and what a reader sees. */
async function actsOf(buildDashboard, actor) {
  const s = buildDashboard(definition()).createSession();
  const as = causeOf(actor);
  const answers = [];
  const act = async (label, id, opts) => answers.push([label, answerOf(await s.declareAnalysis(id, { cause: as, ...opts }))]);
  await act('run the derive as declared', 'rate');
  await act('run it again', 'rate');
  await act('run the aggregate as declared', 'agg');
  await act('run the clustering as declared', 'clus');
  await act('fill the declared table', 'fill');
  // the run's own table, where the name is the analysis's own or free
  await act('run the aggregate on a table the run chose', 'agg', { table: 'other' });
  await act('run the clustering on a table the run chose', 'clus', { table: 'other' });
  // a person's declaration, then the definition's run over the name it holds
  answers.push(['a person declares a derive under the definition\'s column name', answerOf(await s.declareAnalysis('mine', { def: rate('rate'), cause: causeOf('user') }))]);
  await act('run the derive as declared, over the person\'s column', 'rate');
  answers.push(['a person declares a column under the clustering\'s default name', answerOf(await s.declareAnalysis('cl', { def: { ...rate('cluster_id') }, cause: causeOf('user') }))]);
  await act('run the clustering as declared, over the person\'s column', 'clus');
  // the host's own declaration, run as declared and on a table the run chose
  s.registerAnalysis('hosted', rate('hostRate'));
  await act('run the host\'s derive as declared', 'hosted');
  await act('run the host\'s derive on a table the run chose', 'hosted', { table: 'other' });
  if (actor !== 'agent') {
    await act('run the clustering on a table the run chose, over the person\'s column', 'clus', { table: 'other' });
    await act('run the derive on a table the run chose, over the person\'s column', 'rate', { table: 'other' });
  }
  const rows = await s.viewQuery({ columns: ['id', 'rate', 'cluster_id', 'hostRate'], limit: 10 });
  return {
    actor,
    answers,
    commits: s.log.records.map(({ ts, ...record }) => record),
    tables: s.tablesAt(),
    rows: rows.ok ? rows.rows : rows,
  };
}

export async function runDeclarationRuns(buildDashboard) {
  const out = [];
  for (const actor of ['agent', 'user', 'system']) out.push(await actsOf(buildDashboard, actor));
  return out;
}
