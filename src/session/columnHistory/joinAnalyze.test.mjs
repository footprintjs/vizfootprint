/**
 * The dashboard join's `analyze()` records exactly what it recorded before the
 * name rule — an agent's act — and the rule lets it through for the true
 * reason: the host's join profile fixed its table, and the door vouches for
 * it (`../names/hostDoor.ts`). The vouch is on no package entry; a field, a
 * key, a copy, a tool argument and a replayed log carry nothing; and it is
 * about the table only — rows handed to the run are refused, vouched or not.
 */
import { readFileSync } from 'node:fs';
import { expect, it, describe } from 'vitest';
import { typedEntries } from '../../../scripts/guides/entries.mjs';
import { buildDashboard } from '../../def/index.js';
import { vizAsTools } from '../../agent/vizAsTools.js';
import { takeVouch, vouchRowsFixed } from '../names/hostDoor.js';
import { joinAnalyze } from './joinAnalyze.fixture.mjs';
import { extension } from './joinCase.fixture.mjs';
import { allCalculations } from '../../calculations/index.js';

const agent = Object.freeze({ requestedBy: 'agent', computedBy: 'agent' });
/** The act the join door dispatches: the profile's analysis over the table the join adds. */
const act = () => ({ verb: 'analyze', analysisId: 'byCase', table: 'answers', cause: agent });
const joined = () => buildDashboard(extension().definition, { analyses: allCalculations }).createSession();
const RULE = 'an agent runs that analysis as declared, or not at all';

it('answers and records what the build before the name rule did, but for whose analysis it ran (main a97e185)', async () => {
  const before = JSON.parse(readFileSync(new URL('./joinAnalyze.before.test.json', import.meta.url), 'utf8'));
  const now = await joinAnalyze();
  // one word is new: the commit of an agent says whose analysis it ran
  for (const { value } of [before.answer.analysis.commit, before.records.at(-1)]) value.declaredBy = 'definition';
  expect(now).toEqual(before);
  expect(now.answer.ok).toBe(true);
  // the act is an agent's, as it always was
  expect(now.records.at(-1).cause.requestedBy).toBe('agent');
});

describe('the vouch', () => {
  it('lets the door\'s act run over the rows the profile fixed; the same act without it is refused before any row is read', async () => {
    const vouched = await joined().dispatch(vouchRowsFixed(act()));
    expect(vouched).toMatchObject({ ok: true, analysis: { commit: { cause: { requestedBy: 'agent' } } } });
    const s = joined();
    const plain = await s.dispatch(act());
    expect(plain).toMatchObject({ ok: false, rejection: { code: 'guard-failed' } });
    expect(plain.rejection.detail).toContain(RULE);
    expect(s.log.records).toEqual([]);
  });

  it('is spent once, and the vouched object is frozen', async () => {
    const s = joined();
    const vouched = vouchRowsFixed(act());
    expect(Object.isFrozen(vouched)).toBe(true);
    expect((await s.dispatch(vouched)).ok).toBe(true);
    const again = await s.dispatch(vouched);
    expect(again.ok).toBe(false);
    expect(again.rejection.detail).toContain(RULE);
    expect(takeVouch(vouched)).toBe(false);
  });

  it.each([
    ['a string key', () => ({ ...act(), rowsFixedByHostDoor: true, vouched: true, fixedByHostDoor: true })],
    ['a JSON field, or a JSON copy of a vouched act', () => JSON.parse(JSON.stringify({ ...vouchRowsFixed(act()), rowsFixedByHostDoor: true }))],
    ['a Symbol.for key', () => ({ ...act(), [Symbol.for('vizfootprint.rowsFixedByHostDoor')]: true, [Symbol.for('rowsFixed')]: true })],
    ['a spread copy of a vouched act', () => ({ ...vouchRowsFixed(act()) })],
    ['a structuredClone of a vouched act', () => structuredClone(vouchRowsFixed(act()))],
  ])('is not forged through %s: the act is refused', async (_channel, forged) => {
    const s = joined();
    const res = await s.dispatch(forged());
    expect(res.ok).toBe(false);
    expect(res.rejection.detail).toContain(RULE);
    expect(s.log.records).toEqual([]);
  });

  it('is not forged through a tool argument: a name the tool does not list is refused by name, and without it the rule refuses', async () => {
    const s = joined();
    const port = vizAsTools(s);
    for (const extra of [{ vouch: true }, { rowsFixedByHostDoor: true }]) {
      const res = await port.call('viz.declare_analysis', { analysisId: 'byCase', table: 'answers', ...extra });
      expect(res).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    }
    const plain = await port.call('viz.declare_analysis', { analysisId: 'byCase', table: 'answers' });
    expect(plain.ok).toBe(false);
    expect(plain.gap.detail).toContain(RULE);
    expect(s.log.records).toEqual([]);
  });

  it('is not carried by a replayed log: the door\'s own replays, one that names a vouch is refused, and a live act after either is refused', async () => {
    const made = joined();
    expect((await made.dispatch(vouchRowsFixed(act()))).ok).toBe(true);
    const forged = JSON.parse(JSON.stringify(made.log.records));
    forged[0].rowsFixedByHostDoor = true;
    forged[0].value.rowsFixedByHostDoor = true;
    for (const [log, replays] of [[made.log.records, true], [forged, false]]) {
      const fresh = joined();
      expect((await fresh.replay(JSON.stringify(log))).ok).toBe(replays);
      const live = await fresh.dispatch(act());
      expect(live.ok).toBe(false);
      expect(live.rejection.detail).toContain(RULE);
    }
  });

  it('is about the table only: a vouched act that hands the run its own rows is refused before any row is read', async () => {
    const s = joined();
    const res = await s.dispatch(vouchRowsFixed({ ...act(), input: [{ caseId: 'c1', score: 1 }] }));
    expect(res.ok).toBe(false);
    expect(res.rejection.detail).toContain(`${RULE} — it handed the run its own rows`);
    expect(s.log.records).toEqual([]);
  });

  it('holds the table it vouched for: the frozen act cannot name another afterwards, and nothing nested is covered', async () => {
    const vouched = vouchRowsFixed({ ...act(), def: { builtin: 'groupBy', by: 'caseId', measure: 'score' } });
    expect(() => { vouched.table = 'cells'; }).toThrow(TypeError);
    expect(() => { vouched.input = []; }).toThrow(TypeError);
    // the freeze is shallow: a nested value edited after the vouch is judged as it stands at dispatch
    vouched.def.measure = 'caseId';
    const res = await joined().dispatch(vouched);
    expect(res.ok).toBe(false);
    expect(res.rejection.detail).toContain('is the dashboard\'s own');
  });

  it('is about the table only: a vouched act still may not take an id or a name it could not take without it', async () => {
    const def = { builtin: 'groupBy', by: 'caseId', measure: 'score' };
    const over = await joined().dispatch(vouchRowsFixed({ ...act(), def: { ...def, measure: 'caseId' } }));
    expect(over.ok).toBe(false);
    expect(over.rejection.detail).toContain('is the dashboard\'s own');
    const alike = await joined().dispatch(vouchRowsFixed({ ...act(), analysisId: 'BYCASE', def }));
    expect(alike.ok).toBe(false);
    expect(alike.rejection.detail).toContain('reads like analysis "byCase"');
  });
});

// Check the named exports and one level of their own data, including
// namespace objects and symbol keys. Never evaluate a consumer getter.
function exposesVouch(name, value) {
  const matches = (key, item) => /vouch/i.test(String(key)) || item === vouchRowsFixed || item === takeVouch;
  if (matches(name, value)) return true;
  if (value === null || (typeof value !== 'object' && typeof value !== 'function')) return false;
  for (const key of Reflect.ownKeys(value)) {
    const entry = Object.getOwnPropertyDescriptor(value, key);
    if (entry?.enumerable && 'value' in entry && matches(key, entry.value)) return true;
  }
  return false;
}

it('finds renamed helpers on exported objects without invoking getters or scanning prototypes', () => {
  expect(exposesVouch('openRows', takeVouch)).toBe(true);
  expect(exposesVouch('screenHelpers', { open: takeVouch })).toBe(true);
  expect(exposesVouch('screenHelpers', { [Symbol('open')]: vouchRowsFixed })).toBe(true);
  expect(exposesVouch('screenHelpers', { renamedVouch: true })).toBe(true);
  const helpers = Object.create({ inherited: takeVouch });
  Object.defineProperty(helpers, 'open', { enumerable: true, get() { throw new Error('getter invoked'); } });
  expect(exposesVouch('screenHelpers', helpers)).toBe(false);
});

it('is on no package entry: no barrel the exports map names hands it out', async () => {
  const pkg = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
  // The UMD bundle has the same source as ./ui. The remaining untyped entries are assets.
  const untyped = Object.keys(pkg.exports).filter(key => !pkg.exports[key].types);
  expect(untyped.sort()).toEqual(['./package.json', './ui/styles.css', './ui/umd']);
  const entries = typedEntries(pkg);
  expect(entries.length).toBeGreaterThan(10);
  for (const { path } of entries) {
    const module = await import(new URL('../../../' + path, import.meta.url).href);
    for (const [name, value] of Object.entries(module)) {
      expect(exposesVouch(name, value), path + ' · ' + name).toBe(false);
    }
  }
});
