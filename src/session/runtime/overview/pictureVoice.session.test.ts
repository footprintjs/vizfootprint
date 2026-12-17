/**
 * A PICTURE VIEW MAKES NO SELECTION — its voice is empty, everywhere it is read.
 *
 * A picture draws a declared resource (`../../../def/pictures.ts`), not rows, so no
 * clause can be about it. The one owner of "what can this view emit"
 * (`../../../links/voice.ts` · `voiceOf`) answers nothing for it, and every door that
 * reads a voice says so:
 *
 * | case                                                   | before the fix                     | after                                                            |
 * |--------------------------------------------------------|------------------------------------|------------------------------------------------------------------|
 * | a point / match / interval / cell / walk on it         | landed, as on any undeclared view  | refused `guard-failed`, in the picture's sentence; nothing lands |
 * | the overview row (what an agent's whats_here reads)    | assumed voice, `canProbe: true`    | `selectionKinds: []`, `canProbe: false`, `silent.reason 'picture'` |
 * | a declared `canProbe: false` with its own words        | `silent.reason: 'declared'`        | `'picture'`, the declaration's words echoed                      |
 * | the link graph                                         | default edges out of and into it   | voice `[]`, `picture: true`, no table; no edge either way; no offer |
 * | the link verb naming it                                | accepted                           | refused in the picture's words                                   |
 * | the def's feature card                                 | the assumed voice                  | voice `[]`                                                       |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, defFeatures, pictureSelectionRefusal } from '../../../def/index.js';
import type { DashboardDef } from '../../../def/index.js';
import type { Cause } from '../../../cause/index.js';
import { makeDashboardDef } from '../../dashboard.fixture.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user' };
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const PICTURE = { viewId: 'cell', resource: 'micrograph', type: 'png', alt: 'A dividing cell, stained blue', source: 'Example lab, 2026' } as const;

function pictureDef(extra: Partial<DashboardDef> = {}): DashboardDef {
  const base = makeDashboardDef();
  return {
    ...base,
    actors: { ...base.actors, cell: { actor: 'user', label: 'Micrograph' } },
    resources: { micrograph: { format: 'bytes', via: 'inline', at: PNG } },
    pictures: [PICTURE],
    ...extra,
  } as DashboardDef;
}

describe('a picture view has no voice', () => {
  it.each([
    ['a point', { verb: 'select', viewId: 'cell', field: 'category', value: 'Formal' }],
    ['a match', { verb: 'select', viewId: 'cell', field: 'category', values: ['Formal', 'Party'] }],
    ['an interval', { verb: 'filter', viewId: 'cell', field: 'price', range: [30, 120] }],
    ['a cell', { verb: 'select', viewId: 'cell', fields: ['price', 'rating'], values: [1, 2] }],
    ['a walk', { verb: 'select', viewId: 'cell', field: 'category', value: 'Formal', walk: { hops: 1 } }],
  ])('%s selection on it is refused in the picture\'s words, and nothing lands', async (_case, act) => {
    const session = buildDashboard(pictureDef()).createSession({ as: 'user' });
    const before = await session.overview();
    const res = await session.dispatch({ ...act, cause } as Parameters<typeof session.dispatch>[0]);
    expect(res.ok).toBe(false);
    expect(!res.ok && res.rejection).toMatchObject({ code: 'guard-failed', detail: 'view "cell" draws a picture — a picture has no rows, so no selection can be made on it' });
    const after = await session.overview();
    expect([after.activeSelections, after.asOf]).toEqual([[], before.asOf]); // no clause, and the cursor did not move
  });

  it('the refusal quotes the view id with the shared quote', () => {
    expect(pictureSelectionRefusal('ce​ll')).toBe('view "ce\\u200bll" draws a picture — a picture has no rows, so no selection can be made on it');
  });

  it('the overview says it makes no selections, and why — the row an agent\'s whats_here reads', async () => {
    const ov = await buildDashboard(pictureDef()).createSession({ as: 'user' }).overview();
    const cell = ov.views.find((v) => v.viewId === 'cell')!;
    expect(cell).toMatchObject({ selectionKinds: [], canProbe: false, silent: { reason: 'picture' } });
    expect(cell.silent).not.toHaveProperty('words');
    // a view beside it keeps its own voice
    expect(ov.views.find((v) => v.viewId === 'bar')!.selectionKinds.length).toBeGreaterThan(0);
  });

  it('a picture view that declares canProbe: false keeps its own words, under the picture reason', async () => {
    const base = makeDashboardDef();
    const ov = await buildDashboard(pictureDef({ capabilities: [...base.capabilities!, { viewId: 'cell', canProbe: false, silentBecause: 'a photograph of the sample' }] })).createSession({ as: 'user' }).overview();
    expect(ov.views.find((v) => v.viewId === 'cell')!.silent).toEqual({ reason: 'picture', words: 'a photograph of the sample' });
  });

  it('the link graph gives it an empty voice: no edge leaves it, and no offer names it', async () => {
    const dashboard = buildDashboard(pictureDef());
    const ov = await dashboard.createSession({ as: 'user' }).overview();
    expect(ov.links.views.find((v) => v.viewId === 'cell')!.voice).toEqual([]);
    // a picture reads no rows either, so no default edge is minted into it, and the map says why
    expect(ov.links.edges.filter((e) => e.source === 'cell' || e.target === 'cell')).toEqual([]);
    expect(ov.links.views.find((v) => v.viewId === 'cell')).toMatchObject({ picture: true });
    expect(ov.links.views.find((v) => v.viewId === 'cell')).not.toHaveProperty('table');
    // and the link verb refuses an edge naming it, in the same words as the def door
    const session = dashboard.createSession({ as: 'user' });
    const linked = await session.dispatch({ verb: 'link', source: 'scatter', kind: 'point', target: 'cell', response: 'filter', cause });
    expect(!linked.ok && linked.rejection.detail).toContain('"cell" draws a picture — it has no rows, so no edge can carry a selection to or from it');
    expect(ov.offers.filter((o) => o.viewId === 'cell')).toEqual([]);
    expect(defFeatures(dashboard).views.find((v) => v.viewId === 'cell')!.voice).toEqual([]);
  });
});
