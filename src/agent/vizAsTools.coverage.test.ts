/**
 * vizAsTools.coverage.test.ts — closes the remaining statement/branch gaps in
 * vizAsTools.ts and the `toolCall/` files it composes: the object forms of
 * `why`'s target coercion, every dispatch verb's PAYLOAD_INVALID guard
 * (missing/malformed args), the annotate/navigate/
 * fork/bookmark success arms (never dispatched in the R4/Q6/Q8 suites), the
 * `viz.fork` / `viz.bookmark` dedicated tool routes, `declare_analysis`'s
 * invalid-id guard + intent pass-through, and the filter `range: null` clear
 * path. Every assertion reads a real field off a real dispatch/tool result —
 * no execute-only lines.
 */
import { describe, it, expect } from 'vitest';
import { buildDashboard, vizAsTools } from './index.js';
import { layerAddress } from '../def/index.js';
import type { DashboardDef } from '../def/index.js';
import { memoryProvider } from '../data/index.js';
import { makeDashboardDef, noSqlConnection, SAMPLE_ROWS } from '../session/dashboard.fixture.js';
import type { VizToolResult } from './index.js';
import { allCalculations } from '../calculations/index.js';

function get(result: VizToolResult, key: string): unknown {
  return (result as Record<string, unknown>)[key];
}

function freshPort() {
  return vizAsTools(buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession());
}

/**
 * A port over a table with an ISO-STRING DATE column beside the numbers — what a date filter is
 * actually aimed at.
 *
 * WHY IT EXISTS (and why the two ISO-range tests below stopped using `price`): the session's probe
 * door now refuses a clause whose values cannot address the column they name (`unaddressable-value`,
 * `../encoding/frame.ts` · `unaddressableClause`), and ISO strings on a column of NUMBERS is exactly
 * that — no row could ever have answered it. The subject of those tests is the TOOL SURFACE
 * accepting an ISO pair and recording it verbatim, which they now say about a column an ISO pair can
 * address. The memory engine types an ISO-string column as `string`, so it is judged as CATEGORIES
 * and this door declines it — refused on evidence, never on ignorance.
 */
function datedPort() {
  const rows = SAMPLE_ROWS.map((r, i) => ({ ...r, shipped: `2026-05-${String((i % 28) + 1).padStart(2, '0')}` }));
  return vizAsTools(buildDashboard(makeDashboardDef({ rows }), { analyses: allCalculations }).createSession());
}

describe('viz.why — object-form target coercion (coerceWhyTarget)', () => {
  it('{ column } coerces to a column target — identical to the string form', async () => {
    const port = freshPort();
    const byString = await port.call('viz.why', { target: 'rowCount' });
    const byObject = await port.call('viz.why', { target: { column: 'rowCount' } });
    expect(byObject).toEqual(byString);
    expect(get(byObject, 'missing')).toBe('no-such-target');
  });

  it('{ analysisId } coerces to a hypothesis target — an honest miss before the analysis ever ran', async () => {
    const port = freshPort();
    const res = await port.call('viz.why', { target: { analysisId: 'correlation' } });
    expect(res).toEqual({ ok: false, missing: 'no-such-target', target: { kind: 'hypothesis', analysisId: 'correlation' } });
  });

  it('{ kind: "selection" | "chart", viewId } coerce to the two view-shaped targets — the SAME words the library uses (R6)', async () => {
    const port = freshPort();
    // the tool is the consumer path: an agent asks in the library's own vocabulary and gets the library's own honest misses
    expect(await port.call('viz.why', { target: { kind: 'selection', viewId: 'bar' } })).toEqual({
      ok: false,
      missing: 'nothing-live',
      target: { kind: 'selection', viewId: 'bar' },
    });
    expect(await port.call('viz.why', { target: { kind: 'chart', viewId: 'scatter' } })).toEqual({
      ok: false,
      missing: 'declared-in-def',
      target: { kind: 'chart', viewId: 'scatter' },
    });
    await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', intent: 'pick' });
    const held = await port.call('viz.why', { target: { kind: 'selection', viewId: 'bar' } });
    expect(get(held, 'targetKind')).toBe('selection');
    const shown = await port.call('viz.why', { target: { kind: 'chart', viewId: 'scatter' } });
    expect(get(shown, 'targetKind')).toBe('chart');
    // the qualifier travels with the answer: the bar's pick FILTERS the scatter
    expect(get(shown, 'commits')).toEqual([{ tier: 'viz', id: 's1', kind: 'declaring', response: 'filter' }]);
    // a bare { viewId } names neither question, and the door does not guess
    expect(get(await port.call('viz.why', { target: { viewId: 'bar' } }), 'reason')).toBe('PAYLOAD_INVALID');
    // nor does an unknown kind
    expect(get(await port.call('viz.why', { target: { kind: 'picture', viewId: 'bar' } }), 'reason')).toBe('PAYLOAD_INVALID');
  });

  it('an object with neither column nor analysisId is a typed PAYLOAD_INVALID (falls through to the error arm)', async () => {
    const port = freshPort();
    const res = await port.call('viz.why', { target: {} });
    expect(res).toEqual({
      ok: false,
      reason: 'PAYLOAD_INVALID',
      detail:
        'why requires target: a column name (string), { column }, { analysisId }, { viewId, slot } for a view\'s words, ' +
        '{ kind: "selection", viewId } for what a view holds, or { kind: "chart", viewId } for what a view shows',
    });
  });

  it('null is a typed PAYLOAD_INVALID (not an object, not a string)', async () => {
    const port = freshPort();
    const res = await port.call('viz.why', { target: null });
    expect(get(res, 'reason')).toBe('PAYLOAD_INVALID');
  });

  it('a number is a typed PAYLOAD_INVALID (typeof object guard rejects a non-null non-object)', async () => {
    const port = freshPort();
    const res = await port.call('viz.why', { target: 42 });
    expect(get(res, 'reason')).toBe('PAYLOAD_INVALID');
  });
});

describe('viz.why — a marked (`narrowed`) commit rides through the tool unchanged (packet O)', () => {
  // the demo's shape (`../session/why.narrowed.test.ts`): a declared `measurements`
  // table and a histogram over a table an aggregate MINTS with two columns, so a
  // pick naming the mint's own measure narrows a view reading the parent instead
  const HIST = layerAddress('hist', 'agg');
  function exoplanets(): DashboardDef {
    return {
      meta: { title: 'radii' },
      data: {
        measurements: {
          rows: [
            { id: 'm1', planet: 'Kepler-22b', radius: 2.4 },
            { id: 'm2', planet: 'TRAPPIST-1e', radius: 0.9 },
          ],
          key: 'id',
          columns: { id: { role: 'identifier' }, planet: { role: 'dimension' }, radius: { role: 'measure' } },
        },
      },
      actors: { scatter: { actor: 'user', label: 'The scatter' }, table: { actor: 'user', label: 'The table' }, hist: { actor: 'user', label: 'The histogram' } },
      analyses: { radiiPerPlanet: { builtin: 'aggregate', table: 'measurements', name: 'radii_per_planet', ops: 1, groupBy: ['planet'], measures: [{ as: 'radii', expr: { op: 'sum', args: [{ col: 'radius' }] } }] } },
      encodings: [{ viewId: 'hist', chartKind: 'bar', channels: ['x', 'y'], layers: [{ layerId: 'agg', table: 'radii_per_planet', chartKind: 'bar', channels: ['x', 'y'], initial: { y: 'radii' } }] }],
      defaultTable: 'measurements',
    } as DashboardDef;
  }

  /** The id a `viz.dispatch` tool result carries, the same way the R6 tests above read it. */
  const commitId = (r: VizToolResult): string => {
    const commit = get(r, 'commit');
    return commit !== undefined && commit !== null && typeof commit === 'object' && 'id' in commit ? String((commit as { id: unknown }).id) : '';
  };

  it('the tool answer carries `narrowed` verbatim — no output schema strips it, no word changes', async () => {
    const port = vizAsTools(buildDashboard(exoplanets(), { analyses: allCalculations }).createSession());
    expect(get(await port.call('viz.declare_analysis', { analysisId: 'radiiPerPlanet' }), 'ok')).toBe(true);
    // a pick on the histogram's own measure reaches the scatter, whose table (`measurements`) has no `radii`
    const silent = await port.call('viz.dispatch', { verb: 'select', viewId: HIST, field: 'radii', value: 4.5, intent: 'pick' });
    const real = await port.call('viz.dispatch', { verb: 'select', viewId: 'table', field: 'planet', value: 'Kepler-22b', intent: 'pick' });
    const res = await port.call('viz.why', { target: { kind: 'chart', viewId: 'scatter' } });
    expect(get(res, 'commits')).toEqual([
      { tier: 'viz', id: commitId(real), kind: 'declaring', response: 'filter' },
      {
        tier: 'viz',
        id: commitId(silent),
        kind: 'reaching-clause',
        response: 'filter',
        narrowed: { column: 'radii', reason: 'table "measurements" has no column "radii" — a sentence about a column these rows do not have is not a claim about these rows' },
      },
    ]);
  });

  it('a MISS that names what reached it rides through the tool whole — `reached` is spread with the rest, never stripped', async () => {
    const port = vizAsTools(buildDashboard(exoplanets(), { analyses: allCalculations }).createSession());
    expect(get(await port.call('viz.declare_analysis', { analysisId: 'radiiPerPlanet' }), 'ok')).toBe(true);
    // the ONLY thing that reached the scatter is a clause its table cannot judge: no anchor, so the
    // picture is the definition's — and the agent is still told what reached it, marked
    const silent = await port.call('viz.dispatch', { verb: 'select', viewId: HIST, field: 'radii', value: 4.5, intent: 'pick' });
    expect(await port.call('viz.why', { target: { kind: 'chart', viewId: 'scatter' } })).toEqual({
      ok: false,
      missing: 'declared-in-def',
      target: { kind: 'chart', viewId: 'scatter' },
      reached: [
        {
          id: commitId(silent),
          kind: 'reaching-clause',
          response: 'filter',
          narrowed: { column: 'radii', reason: 'table "measurements" has no column "radii" — a sentence about a column these rows do not have is not a claim about these rows' },
        },
      ],
    });
  });

  /**
   * The agent surface is token-lean about the encoding plane: a view's `fits`
   * become `accepts` (the NAMES that fit, not every column's verdict), and a
   * LAYER's are reduced the same way — a layer is judged over a whole table of
   * its own, so the untrimmed list would be the larger of the two.
   */
  it("whats_here states a layer's declared bindings always, and reduces its verdicts to `accepts` once its table has columns here", async () => {
    const port = vizAsTools(buildDashboard(exoplanets(), { analyses: allCalculations }).createSession());
    const layerOf = async (): Promise<Record<string, unknown>> => {
      const views = get(await port.call('viz.whats_here'), 'views') as readonly { viewId: string; layers?: readonly Record<string, unknown>[] }[];
      return views.find((v) => v.viewId === 'hist')!.layers![0]!;
    };
    // before the act that mints `radii_per_planet`: the DECLARATION is served, and nothing is judged
    const before = await layerOf();
    expect(before).toEqual({ layerId: 'agg', table: 'radii_per_planet', chartKind: 'bar', channels: ['x', 'y'], initial: { y: 'radii' } });
    expect(get(await port.call('viz.declare_analysis', { analysisId: 'radiiPerPlanet' }), 'ok')).toBe(true);
    const after = await layerOf();
    expect(after['accepts']).toEqual({ x: ['planet'], y: ['radii'] }); // the MINTED table's two columns, each where a bar accepts it
    expect(after['fits']).toBeUndefined(); // the whole verdict list never rides the surface
  });
});

describe('viz.dispatch — select/filter PAYLOAD_INVALID guards', () => {
  it('select without a viewId is rejected before it ever reaches the session', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'select', field: 'category', value: 'Formal' });
    expect(res).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'select requires a string viewId' });
  });

  it('select without a field (and without the cell form) is rejected before it ever reaches the session', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'select', viewId: 'bar' });
    expect(res).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'select requires string viewId and field' });
  });

  it('filter without a field is rejected before it ever reaches the session', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', range: [1, 2] });
    expect(res).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'filter requires string viewId and field' });
  });

  it('a malformed filter.range (wrong arity) is a typed PAYLOAD_INVALID', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [1, 2, 3] });
    expect(get(res, 'reason')).toBe('PAYLOAD_INVALID');
    expect(get(res, 'detail')).toMatch(/filter\.range must be/);
  });

  it('filter range: null clears an existing filter through the dispatch tool', async () => {
    const port = freshPort();
    const set = await port.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 130] });
    expect(get(set, 'ok')).toBe(true);
    const cleared = await port.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: null });
    expect(get(cleared, 'ok')).toBe(true);
    const commit = get(cleared, 'commit') as { value: unknown };
    expect(commit.value).toBeNull();
  });
});

describe('viz.dispatch — filter FILTER-1: half-open ranges and ISO date ranges (the two closed gaps)', () => {
  it('a half-open range [lo, null] ("over $100") lands the commit verbatim — no invented ceiling', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [100, null], intent: 'over $100' });
    expect(get(res, 'ok')).toBe(true);
    const commit = get(res, 'commit') as { value: unknown };
    expect(commit.value).toEqual([100, null]);
  });

  it('a half-open range [null, hi] ("up to $100") lands the commit verbatim — no invented floor', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [null, 100] });
    expect(get(res, 'ok')).toBe(true);
    const commit = get(res, 'commit') as { value: unknown };
    expect(commit.value).toEqual([null, 100]);
  });

  it('an ISO date range [string, string] is accepted — the agent can now date-filter', async () => {
    const port = datedPort();
    const res = await port.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'shipped', range: ['2026-05-01', '2026-05-31'] });
    expect(get(res, 'ok')).toBe(true);
    const commit = get(res, 'commit') as { value: unknown };
    expect(commit.value).toEqual(['2026-05-01', '2026-05-31']);
  });

  it('an ISO date half-open range [string, null] is accepted (date + open-ended compose)', async () => {
    const port = datedPort();
    const res = await port.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'shipped', range: ['2026-05-01', null] });
    expect(get(res, 'ok')).toBe(true);
    const commit = get(res, 'commit') as { value: unknown };
    expect(commit.value).toEqual(['2026-05-01', null]);
  });

  it('both bounds null is a typed PAYLOAD_INVALID — not "open both ways", use range: null to clear', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [null, null] });
    expect(get(res, 'reason')).toBe('PAYLOAD_INVALID');
    expect(get(res, 'detail')).toMatch(/filter\.range must be/);
  });

  it('mixed-type bounds (a number and a string) are a typed PAYLOAD_INVALID — the two never mix', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [100, '2026-05-31'] });
    expect(get(res, 'reason')).toBe('PAYLOAD_INVALID');
  });

  it('a boolean bound is a typed PAYLOAD_INVALID (not a number, string, or null)', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [true, 100] });
    expect(get(res, 'reason')).toBe('PAYLOAD_INVALID');
  });
});

describe('viz.dispatch — annotate (an inert note; never validated against a declared view)', () => {
  it('a well-formed annotate lands and echoes {target, note} verbatim', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'annotate', target: 'scatter', note: 'watch this cluster' });
    expect(get(res, 'ok')).toBe(true);
    expect(get(res, 'annotated')).toEqual({ target: 'scatter', note: 'watch this cluster' });
  });

  it('annotate missing note is a typed PAYLOAD_INVALID', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'annotate', target: 'scatter' });
    expect(res).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'annotate requires string target and note' });
  });

  it('annotate missing target is a typed PAYLOAD_INVALID', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'annotate', note: 'no target here' });
    expect(res).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'annotate requires string target and note' });
  });
});

describe('viz.dispatch — navigate', () => {
  it('navigating to a declared view succeeds and echoes navigatedTo', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'navigate', viewId: 'bar' });
    expect(get(res, 'ok')).toBe(true);
    expect(get(res, 'navigatedTo')).toBe('bar');
  });

  it('navigate without a viewId is a typed PAYLOAD_INVALID', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'navigate' });
    expect(res).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'navigate requires a string viewId' });
  });

  it('a declared-view navigate with field/value present still succeeds — RP-1 contract unchanged, they are ignored (no commit)', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'navigate', viewId: 'bar', field: 'preset', value: 'focus' });
    expect(res).toEqual({ ok: true, verb: 'navigate', intent: 'optional-interaction', navigatedTo: 'bar' });
  });
});

describe('viz.dispatch — navigate on "layout:<scope>" (LY-2 root fix: field/value now reach the session, no demo-side shim needed)', () => {
  it('a well-formed layout navigate (field+value) lands a REAL fold-carried commit through the tool alone', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', {
      verb: 'navigate',
      viewId: 'layout:dashboard',
      field: 'preset',
      value: 'focus',
      intent: 'layout = focus',
    });
    expect(get(res, 'ok')).toBe(true);
    expect(get(res, 'navigatedTo')).toBe('layout:dashboard');
    const commit = get(res, 'commit') as { field: string; value: unknown; cause: { intent?: string } };
    expect(commit.field).toBe('preset');
    expect(commit.value).toBe('focus');
    expect(commit.cause.intent).toBe('layout = focus');
  });

  it('a bad layout navigate (missing field) surfaces the SESSION\'s typed guard-failed gap through the tool result', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'navigate', viewId: 'layout:dashboard' });
    expect(get(res, 'ok')).toBe(false);
    expect((get(res, 'gap') as { code: string; op: string }).code).toBe('guard-failed');
    expect((get(res, 'gap') as { code: string; op: string }).op).toBe('navigate');
  });

  it('a non-string value (e.g. a number) on a layout navigate is ALSO an honest guard-failed gap, not a silent coercion', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 42 });
    expect(get(res, 'ok')).toBe(false);
    expect((get(res, 'gap') as { code: string }).code).toBe('guard-failed');
  });

  it('a bare "layout:" scope (empty) is a typed guard-failed gap', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'navigate', viewId: 'layout:', field: 'preset', value: 'focus' });
    expect(get(res, 'ok')).toBe(false);
    expect((get(res, 'gap') as { code: string }).code).toBe('guard-failed');
  });
});

describe('viz.dispatch — analyze without an analysisId', () => {
  it('a raw analyze dispatch missing analysisId is a typed PAYLOAD_INVALID', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'analyze' });
    expect(res).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'analyze requires a string analysisId' });
  });
});

describe('viz.dispatch — reencode PAYLOAD_INVALID guard', () => {
  it('reencode missing field is a typed PAYLOAD_INVALID', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'reencode', viewId: 'scatter', channel: 'x' });
    expect(res).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'reencode requires string viewId, channel, and field — or bindings for several channels at once' });
  });
});

describe('viz.dispatch — fork / bookmark (never dispatched by the R4/Q6/Q8 suites)', () => {
  it('fork without fromCommitId is a typed PAYLOAD_INVALID', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'fork' });
    expect(res).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'fork requires a string fromCommitId' });
  });

  it('a well-formed fork through viz.dispatch moves the cursor and succeeds', async () => {
    const port = freshPort();
    const sel = await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' });
    const commit = get(sel, 'commit') as { id: string };
    const res = await port.call('viz.dispatch', { verb: 'fork', fromCommitId: commit.id });
    expect(res).toEqual({ ok: true, verb: 'fork', intent: expect.any(String) });
  });

  it('bookmark without a label is a typed PAYLOAD_INVALID', async () => {
    const port = freshPort();
    const res = await port.call('viz.dispatch', { verb: 'bookmark' });
    expect(res).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'bookmark requires a string label' });
  });

  it('a well-formed bookmark through viz.dispatch bookmarks the cursor and echoes the label — and there must be a moment to bookmark', async () => {
    const port = freshPort();
    const early = await port.call('viz.dispatch', { verb: 'bookmark', label: 'too early' });
    expect(get(early, 'ok')).toBe(false); // nothing to bookmark yet
    await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' });
    const res = await port.call('viz.dispatch', { verb: 'bookmark', label: 'my-bookmark' });
    expect(get(res, 'ok')).toBe(true);
    expect(get(res, 'bookmark')).toMatchObject({ label: 'my-bookmark' });
  });
});

describe('viz.fork / viz.bookmark — the dedicated tool routes (distinct switch arms from viz.dispatch)', () => {
  it('viz.fork routes to the fork verb and succeeds given a real commit id', async () => {
    const port = freshPort();
    const sel = await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Work' });
    const commit = get(sel, 'commit') as { id: string };
    const res = await port.call('viz.fork', { fromCommitId: commit.id });
    expect(res).toEqual({ ok: true, verb: 'fork', intent: expect.any(String) });
  });

  it('viz.fork without fromCommitId is a typed PAYLOAD_INVALID (same guard, dedicated route)', async () => {
    const port = freshPort();
    const res = await port.call('viz.fork', {});
    expect(res).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'fork requires a string fromCommitId' });
  });

  it('viz.bookmark routes to the bookmark verb and bookmarks the cursor', async () => {
    const port = freshPort();
    await port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' });
    const res = await port.call('viz.bookmark', { label: 'via-dedicated-tool' });
    expect(get(res, 'ok')).toBe(true);
    expect(get(res, 'bookmark')).toMatchObject({ label: 'via-dedicated-tool' });
  });

  it('viz.bookmark without a label is a typed PAYLOAD_INVALID (same guard, dedicated route)', async () => {
    const port = freshPort();
    const res = await port.call('viz.bookmark', {});
    expect(res).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'bookmark requires a string label' });
  });
});

describe('viz.declare_analysis — the invalid-id guard and the intent pass-through', () => {
  it('a missing analysisId is a typed PAYLOAD_INVALID (never reaches the session)', async () => {
    const port = freshPort();
    const res = await port.call('viz.declare_analysis', {});
    expect(res).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'declare_analysis requires a string analysisId' });
  });

  it('a non-string analysisId is a typed PAYLOAD_INVALID', async () => {
    const port = freshPort();
    const res = await port.call('viz.declare_analysis', { analysisId: 42 });
    expect(res).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'declare_analysis requires a string analysisId' });
  });

  it('an intent passed to declare_analysis rides through to the landed commit cause', async () => {
    const port = freshPort();
    const res = await port.call('viz.declare_analysis', { analysisId: 'clustering', intent: 'why does price cluster like this' });
    expect(get(res, 'ok')).toBe(true);
    const analysis = get(res, 'analysis') as { commit?: { cause: { intent?: string } } };
    expect(analysis.commit?.cause.intent).toBe('why does price cluster like this');
  });
});

describe('viz.declare_analysis — projectAnalysis omits absent commit/gap fields, includes present ones', () => {
  it('a backend rejection (an engine whose connection never opens) is REFUSED, with the gap as the sentence', async () => {
    const session = buildDashboard(makeDashboardDef({ engine: 'wasm' }), { analyses: allCalculations, ...noSqlConnection }).createSession();
    const port = vizAsTools(session);
    const res = await port.call('viz.declare_analysis', { analysisId: 'correlation' });
    // Nothing landed — no commit, no fold moved — so the answer says so. An `ok`
    // here would tell the agent the opposite of the truth (session README, law 1).
    expect(get(res, 'ok')).toBe(false);
    expect(get(res, 'gap')).toMatchObject({ code: 'needs-backend-data', op: 'declareAnalysis' });
    // and it is on the ledger exactly once, filed where the refusal happened
    expect(session.gaps().at(-1)).toMatchObject({ code: 'needs-backend-data', op: 'declareAnalysis' });
  });

  it('a DEGENERATE fit lands nothing and files nothing — no commit key, no gap key', async () => {
    // three rows is under the regression's honesty floor: the pre-run gate
    // short-circuits, so there is no commit and nothing to file either
    const session = buildDashboard(makeDashboardDef({ rows: SAMPLE_ROWS.slice(0, 3) }), { analyses: allCalculations }).createSession();
    const res = await vizAsTools(session).call('viz.declare_analysis', { analysisId: 'regression' });
    expect(get(res, 'ok')).toBe(true);
    const analysis = get(res, 'analysis') as VizToolResult;
    expect(get(analysis, 'result')).toEqual({ ok: false, reason: 'degenerate-fit', n: 3, fitDegenerate: true });
    expect('commit' in analysis).toBe(false);
    expect('gap' in analysis).toBe(false);
  });

  it('an analysis whose engine turned the write down carries BOTH the commit and the gap', async () => {
    // nobody can know that before it is tried: the act happened, the write did not
    const provider = memoryProvider([...SAMPLE_ROWS], { tableName: 'data' });
    provider.materializeColumn = async () => { throw new Error('the engine went away'); };
    const session = buildDashboard(makeDashboardDef(), { analyses: allCalculations, providers: { data: provider } }).createSession();
    const res = await vizAsTools(session).call('viz.declare_analysis', { analysisId: 'clustering' });
    expect(get(res, 'ok')).toBe(true);
    const analysis = get(res, 'analysis') as VizToolResult;
    expect('commit' in analysis).toBe(true);
    expect(get(analysis, 'materialized')).toEqual([]);
    expect(get(analysis, 'gap')).toMatchObject({ code: 'effect-failed', target: 'cluster_id' });
  });

  it('an analysis that can leave nothing behind is answered no, with the reason, and no step stands for it', async () => {
    const base = makeDashboardDef();
    const session = buildDashboard({ ...base, analyses: { ...base.analyses, overPrice: { builtin: 'formula', expression: 'price * 2', name: 'price' } } }, { analyses: allCalculations }).createSession();
    const res = await vizAsTools(session).call('viz.declare_analysis', { analysisId: 'overPrice' });
    expect([get(res, 'ok'), 'analysis' in res]).toEqual([false, false]);
    expect(get(res, 'gap')).toMatchObject({ code: 'guard-failed', target: 'price', detail: expect.stringContaining('a computed column may not take a source column\'s name') });
    expect(session.log.records).toHaveLength(0);
    // on the ledger once, where the refusal happened
    expect(session.gaps().map((gap) => gap.op)).toEqual(['declareAnalysis']);
  });
});

describe('viz.paths list — the no-active-path arm (BR-1)', () => {
  it('a fresh session lists no paths and a null current (main is unborn until the first commit)', async () => {
    const port = freshPort();
    const listed = await port.call('viz.paths', { action: 'list' });
    expect(listed).toEqual({ ok: true, current: null, paths: [], archived: 0 });
  });
});
