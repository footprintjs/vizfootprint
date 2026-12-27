/**
 * ACTS NO AGENT MADE — written once and run against two builds.
 * `declaration-runs.before.json` is what the build before the name rule
 * (`src/session/names/`) answered; `declaration-runs.test.mjs` asks the
 * current build the same acts and requires the same answers, commits, tables,
 * rows and registered analyses. The law it checks: for every sequence of acts,
 * overlapping ones included, in which no act has an agent actor, the session
 * answers as it did before the rule.
 *
 * Three parts:
 * - `sequential`: one actor's acts, one after another — a person's and the
 *   system's, and an agent's runs of declarations no agent made, AS DECLARED
 *   (an agent's run on a table it chose is refused since the rule, by design,
 *   and is not a twin).
 * - `overlapping`: seeded interleavings of a person's, the system's and the
 *   host's acts. Every provider call waits until the seeded scheduler releases
 *   it, one at a time, and the scheduler acts only when nothing else can move
 *   (`setImmediate`), so an act starts, another starts before it settles, and
 *   they settle in either order.
 * - `named`: four overlapping cases, each as its own fixed interleaving.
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
const HANDED = ROWS.map((r) => ({ ...r, cases: r.cases + 1000 }));
const rate = (name, table = 'cells') => ({ builtin: 'derive', table, name, column: { ops: 1, kind: 'row', expr: { op: 'div', args: [{ col: 'cases' }, { col: 'population' }] } } });
const share = (name) => ({ builtin: 'derive', table: 'cells', name, column: { ops: 1, kind: 'row', expr: { op: 'div', args: [{ col: 'population' }, { col: 'cases' }] } } });
const agg = (name) => ({ builtin: 'aggregate', table: 'cells', name, ops: 1, groupBy: ['region'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } }] });
/** A correlation, and rows with nothing to correlate (one population): the declaration is registered, and its run refused. */
const flatPair = { builtin: 'correlation', x: 'cases', y: 'population' };
const FLAT = Array.from({ length: 8 }, (_, i) => ({ id: `f${i}`, region: 'flat', cases: i * 3, population: 100 }));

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
const COLUMNS = ['id', 'rate', 'cluster_id', 'hostRate', 'score', 'mine', 'kv'];

/** What an act answered, as data — nothing that differs between two runs of one build. */
function answerOf(res) {
  if (res === undefined) return { returned: 'nothing' };
  return {
    ok: res.result.ok,
    commit: res.commit?.id ?? null,
    materialized: res.materialized ?? null,
    gap: res.gap === undefined ? null : { code: res.gap.code, detail: res.gap.detail },
  };
}
const thrown = (error) => ({ threw: String(error?.message ?? error) });

/** What a reader sees of a session: its commits (without the clock), tables, rows and registered analyses. */
async function seen(s) {
  const rows = await s.viewQuery({ columns: COLUMNS, limit: 10 });
  return {
    commits: s.log.records.map(({ ts, ...record }) => record),
    tables: s.tablesAt(),
    rows: rows.ok ? rows.rows : rows,
    analyses: s.analysisIds(),
  };
}

/** One actor's acts, on a fresh session, one after another. */
async function actsOf({ buildDashboard, allCalculations }, actor) {
  const s = buildDashboard(definition(), { analyses: allCalculations }).createSession();
  const as = causeOf(actor);
  const answers = [];
  const act = async (label, id, opts) => answers.push([label, answerOf(await s.declareAnalysis(id, { cause: as, ...opts }))]);
  await act('run the derive as declared', 'rate');
  await act('run it again', 'rate');
  await act('run the aggregate as declared', 'agg');
  await act('run the clustering as declared', 'clus');
  await act('fill the declared table', 'fill');
  if (actor !== 'agent') {
    await act('run the aggregate on a table the run chose', 'agg', { table: 'other' });
    await act('run the clustering on a table the run chose', 'clus', { table: 'other' });
    await act('run the derive with rows the act hands it', 'rate', { input: HANDED });
  }
  // a person's declaration, then the definition's run over the name it holds
  answers.push(['a person declares a derive under the definition\'s column name', answerOf(await s.declareAnalysis('mine', { def: rate('rate'), cause: causeOf('user') }))]);
  await act('run the derive as declared, over the person\'s column', 'rate');
  answers.push(['a person declares a column under the clustering\'s default name', answerOf(await s.declareAnalysis('cl', { def: { ...rate('cluster_id') }, cause: causeOf('user') }))]);
  await act('run the clustering as declared, over the person\'s column', 'clus');
  // the host's own declaration, run as declared
  s.registerAnalysis('hosted', rate('hostRate'));
  await act('run the host\'s derive as declared', 'hosted');
  if (actor !== 'agent') {
    await act('run the host\'s derive on a table the run chose', 'hosted', { table: 'other' });
    await act('run the clustering on a table the run chose, over the person\'s column', 'clus', { table: 'other' });
    await act('run the derive on a table the run chose, over the person\'s column', 'rate', { table: 'other' });
  }
  return { actor, answers, ...(await seen(s)) };
}

/** A seeded generator (a linear congruential one): the same seed, the same numbers, on every build. */
function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state / 2 ** 32;
  };
}

/**
 * The scheduler: every promise a provider returns waits in `pending` until the
 * scheduler releases it. Once `open`, it passes them through.
 */
function scheduler(rand) {
  const pending = [];
  const sched = {
    open: false,
    pending,
    gate(promise) {
      if (sched.open) return promise;
      promise.catch(() => {});
      return new Promise((resolve, reject) => pending.push(() => promise.then(resolve, reject)));
    },
    releaseOne() {
      pending.splice(Math.floor(rand() * pending.length), 1)[0]();
    },
  };
  return sched;
}

/** A provider each of whose answers waits for the scheduler. */
function gated(provider, sched) {
  return new Proxy(provider, {
    get(target, key) {
      const value = Reflect.get(target, key, target);
      if (typeof value !== 'function') return value;
      return (...args) => {
        const out = value.apply(target, args);
        return out !== null && typeof out === 'object' && typeof out.then === 'function' ? sched.gate(out) : out;
      };
    },
  });
}

/** Until nothing else can move: every microtask, and every callback already due. */
const quiet = () => new Promise((resolve) => setImmediate(resolve));

/**
 * One interleaving: start each act in turn, release some of the waiting
 * provider calls between starts, then drain. Each act's answer, and the
 * session a reader sees after — and, so the registered declarations show, a
 * plain run of every analysis then in force, by the system.
 */
async function interleave({ buildDashboard, memoryProvider, allCalculations }, seed, acts) {
  const rand = random(seed);
  const sched = scheduler(rand);
  const providers = {
    cells: gated(memoryProvider(ROWS.map((r) => ({ ...r })), { tableName: 'cells' }), sched),
    other: gated(memoryProvider(OTHER.map((r) => ({ ...r })), { tableName: 'other' }), sched),
  };
  const s = buildDashboard(definition(), { analyses: allCalculations, providers }).createSession();
  const answers = acts.map(([label]) => [label, null]);
  let settled = 0;
  for (const [i, [, perform]] of acts.entries()) {
    Promise.resolve()
      .then(() => perform(s))
      .then(answerOf, thrown)
      .then((answer) => {
        answers[i][1] = answer;
        settled += 1;
      });
    await quiet();
    for (let n = Math.floor(rand() * 3); n > 0 && sched.pending.length > 0; n -= 1) {
      sched.releaseOne();
      await quiet();
    }
  }
  for (let idle = 0; settled < acts.length && idle < 50; ) {
    await quiet();
    if (sched.pending.length > 0) {
      sched.releaseOne();
      idle = 0;
    } else idle += 1;
  }
  sched.open = true;
  const after = await seen(s);
  const declared = [];
  for (const id of s.analysisIds()) {
    try {
      const res = await s.declareAnalysis(id, { cause: causeOf('system') });
      declared.push([id, answerOf(res), s.log.records.at(-1)?.value ?? null]);
    } catch (error) {
      declared.push([id, thrown(error)]);
    }
  }
  return { seed, answers, ...after, declared };
}

const by = (actor) => causeOf(actor);
/** The acts an interleaving draws from: a person's, the system's and the host's. */
const POOL = [
  ['a person declares a derive "mine" writing "score"', (s) => s.declareAnalysis('mine', { def: rate('score'), cause: by('user') })],
  ['the system declares "mine" writing "score" the other way', (s) => s.declareAnalysis('mine', { def: share('score'), cause: by('system') })],
  ['a person declares "mine2" writing "score" too', (s) => s.declareAnalysis('mine2', { def: share('score'), cause: by('user') })],
  ['a person declares "mine" as an aggregate', (s) => s.declareAnalysis('mine', { def: agg('mine_table'), cause: by('user') })],
  ['a person declares a derive "kv"', (s) => s.declareAnalysis('kv', { def: rate('kv'), cause: by('user') })],
  ['the system declares the derive "kv" anew', (s) => s.declareAnalysis('kv', { def: share('kv'), cause: by('system') })],
  ['a person declares a derive over the definition\'s column name', (s) => s.declareAnalysis('over', { def: rate('rate'), cause: by('user') })],
  ['a person runs the definition\'s derive', (s) => s.declareAnalysis('rate', { cause: by('user') })],
  ['the system runs the definition\'s derive', (s) => s.declareAnalysis('rate', { cause: by('system') })],
  ['a person runs the aggregate', (s) => s.declareAnalysis('agg', { cause: by('user') })],
  ['a person runs the aggregate on a table the run chose', (s) => s.declareAnalysis('agg', { cause: by('user'), table: 'other' })],
  ['the system runs the clustering on a table the run chose', (s) => s.declareAnalysis('clus', { cause: by('system'), table: 'other' })],
  ['a person runs the derive with rows the act hands it', (s) => s.declareAnalysis('rate', { cause: by('user'), input: HANDED })],
  ['the system fills the declared table', (s) => s.declareAnalysis('fill', { cause: by('system') })],
  ['a person runs "mine"', (s) => s.declareAnalysis('mine', { cause: by('user') })],
  ['the host registers "hosted"', (s) => s.registerAnalysis('hosted', rate('hostRate'))],
  ['the host registers "mine"', (s) => s.registerAnalysis('mine', rate('hostMine'))],
  ['a person runs "hosted"', (s) => s.declareAnalysis('hosted', { cause: by('user') })],
  ['a person declares a correlation its run refuses', (s) => s.declareAnalysis('bad', { def: flatPair, input: FLAT, cause: by('user') })],
  ['a person declares a column over the table\'s own "region"', (s) => s.declareAnalysis('src', { def: rate('region'), cause: by('user') })],
];

/** The four cases a review proved against the first build of the rule, each its own fixed interleaving. */
export const NAMED = {
  'overlapping runs of one record analysis: the first to commit lands, the others are refused as moved': [
    ['a person declares the derive "kv"', (s) => s.declareAnalysis('kv', { def: rate('kv'), cause: by('user') })],
    ['the system declares the same record', (s) => s.declareAnalysis('kv', { def: rate('kv'), cause: by('system') })],
    ['a person runs it', (s) => s.declareAnalysis('kv', { cause: by('user') })],
  ],
  'two person analyses landing one column at once: the first to commit lands, the other is refused as moved': [
    ['a person declares "p1" writing "score"', (s) => s.declareAnalysis('p1', { def: rate('score'), cause: by('user') })],
    ['a person declares "p2" writing "score"', (s) => s.declareAnalysis('p2', { def: share('score'), cause: by('user') })],
  ],
  'a refused def stays registered': [
    ['a person declares a correlation its run refuses', (s) => s.declareAnalysis('bad', { def: flatPair, input: FLAT, cause: by('user') })],
    ['a person declares a derive meanwhile', (s) => s.declareAnalysis('mine', { def: rate('score'), cause: by('user') })],
  ],
  'registerAnalysis during a person\'s act does not throw': [
    ['a person declares "mine"', (s) => s.declareAnalysis('mine', { def: rate('score'), cause: by('user') })],
    ['the host registers "mine" while it runs', (s) => s.registerAnalysis('mine', rate('hostMine'))],
    ['the host registers "hosted" while it runs', (s) => s.registerAnalysis('hosted', rate('hostRate'))],
  ],
};
/** Each named case runs under these seeds: the acts settle in different orders. */
const NAMED_SEEDS = [1, 2, 3, 4, 5, 6];
const INTERLEAVINGS = 40;
const ACTS_PER_INTERLEAVING = 6;

export async function runDeclarationRuns(lib) {
  const sequential = [];
  for (const actor of ['agent', 'user', 'system']) sequential.push(await actsOf(lib, actor));
  const overlapping = [];
  for (let seed = 1; seed <= INTERLEAVINGS; seed += 1) {
    const pick = random(seed * 7919);
    const acts = Array.from({ length: ACTS_PER_INTERLEAVING }, () => POOL[Math.floor(pick() * POOL.length)]);
    overlapping.push(await interleave(lib, seed, acts));
  }
  const named = {};
  for (const [name, acts] of Object.entries(NAMED)) {
    named[name] = [];
    for (const seed of NAMED_SEEDS) named[name].push(await interleave(lib, seed, acts));
  }
  return { sequential, overlapping, named };
}
