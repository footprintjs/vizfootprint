/**
 * A PHRASE CAN CARRY A CLAIM, AND EVERY READ SAYS WHETHER THE RECORD HOLDS IT —
 * through the real path: `buildDashboard` → session → `describe` → `overview()`.
 *
 * "today" is 3.1.0 (`43f6d6c`): a ref had no claim, and a read served the refs
 * as stored. The fixture has 40 rows, 8 per category.
 *
 * | # | ref kind | claim                | target state                                        | stored bytes        | check (after)                                  |
 * |---|----------|----------------------|-----------------------------------------------------|---------------------|------------------------------------------------|
 * | 1 | any      | none on the record   | every target held (on any path, or later on this one) | as today          | none: the refs are served as stored (bytes test) |
 * | 1b| any      | none on the record   | one target the session no longer holds              | as today            | every ref: `cites` / `not-held`, never `off-branch` — a broken link is said |
 * | 1c| commit   | rows 8, declared     | a commit that descends from the cursor              | as declared         | judged there: `holds`; a sibling ref `cites` |
 * | 2 | commit   | none, a sibling has one | held on the words' lineage                       | as today            | `cites`, `at`                                  |
 * | 3 | commit   | rows 8               | held, count 8 there                                 | the ref + its claim | `holds`, `recorded: 8`, `at`                   |
 * | 4 | commit   | rows 9               | held, count 8 there                                 | the ref + its claim | `differs`, `recorded: 8`, `at`                 |
 * | 5 | commit   | rows 8               | filtered differently at a later commit              | unchanged           | `holds` at its own position                    |
 * | 6 | bookmark | rows 8               | held                                                | refused at the door, naming the commit the bookmark marks | — (citing that commit instead: `holds`) |
 * | 6b| bookmark | rows 8, at the def door | —                                                | refused at build    | —                                              |
 * | 7 | bookmark | none, a sibling has one | held / forgotten by another session              | as today            | `cites`, `at` the bookmark's commit / `not-held` |
 * | 7b| bookmark | rows 8, in a log from another build or written by hand | held, or minted again after a replay | unchanged | `not-checked`, `claim-not-read`, never read at any bookmark |
 * | 8 | bookmark | none                 | marks a commit on another branch                    | as today            | `off-branch`, `at`                             |
 * | 9 | saved    | none                 | held / forgotten                                    | as today            | `cites` / `not-held` (no `at`)                 |
 * |10 | saved    | rows                 | —                                                   | refused at the door | —                                              |
 * |11 | commit   | rows                 | the source was replaced since (refresh)             | unchanged           | `not-checked`, `data-replaced`                 |
 * |12 | commit   | rows on a 2nd table with a file source | the commit stamps every table; then the same record with no stamp for it (a 3.x log), replayed | the ref + its claim | `holds`; then `not-checked`, `version-unknown` |
 * |13 | commit   | rows                 | a clause there names a column an act computed       | the ref + its claim | `not-checked`, `computed`                      |
 * |13b| commit   | rows on a table an aggregate cut | the table is held (on some branch)      | the ref + its claim | `not-checked`, `computed` (never `table-missing`) |
 * |14 | commit   | rows                 | the engine gives no count                           | —                   | `not-checked`, `unreadable` (./checkClaims.test.ts) |
 * |15 | commit   | rows                 | the 17th claim in one read (past CLAIMS_PER_READ)   | the ref + its claim | `not-checked`, `limit`                         |
 * |16 | commit   | rows on a growing source | a later reading appended rows                   | —                   | read at the recorded extent (./checkClaims.test.ts) |
 */
import { describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildDashboard, buildDashboardAsync, validateDashboardDef } from '../../def/index.js';
import type { DashboardDef } from '../../def/index.js';
import { fileSource } from '../../source/file.js';
import { makeDashboardDef, SAMPLE_ROWS } from '../dashboard.fixture.js';
import type { Cause } from '../../cause/index.js';
import type { InteractionSession } from '../index.js';
import type { ProseRecord, ServedRef } from '../../prose/index.js';
import { CLAIMS_PER_READ } from './checkClaims.js';
import { allCalculations } from '../../calculations/index.js';

const person = (intent = 'act'): Cause => ({ requestedBy: 'user', computedBy: 'user', intent });

async function act(s: InteractionSession, action: Parameters<InteractionSession['dispatch']>[0]): Promise<string> {
  const r = await s.dispatch(action);
  if (!r.ok || r.commit === undefined) throw new Error(`act refused: ${JSON.stringify(r)}`);
  return r.commit.id;
}
const pickFormal = (s: InteractionSession) => act(s, { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: person('formal') });

/** Write a note and read its refs back from a fresh overview. */
async function noteRefs(s: InteractionSession, record: ProseRecord, id = 'n1'): Promise<readonly ServedRef[]> {
  const r = await s.dispatch({ verb: 'describe', viewId: `note:${id}`, slot: 'caption', record, cause: person('write') });
  if (!r.ok) throw new Error(`describe refused: ${!r.ok && r.rejection.detail}`);
  return (await s.overview()).notes.find((n) => n.id === id)!.prose.find((p) => p.slot === 'caption')!.refs;
}
const human = { kind: 'human' } as const;

describe('rows 2–5: a claim on a commit is read at the commit it cites', () => {
  it('holds, differs and cites — and the stored record carries the claim as written', async () => {
    const s = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    const pick = await pickFormal(s);
    const refs = await noteRefs(s, { text: '8 formal, 9 formal, see it.', author: human, refs: [{ span: [0, 8], commit: pick, claim: { measure: 'rows', value: 8 } }, { span: [10, 18], commit: pick, claim: { measure: 'rows', value: 9 } }, { span: [20, 26], commit: pick }] });
    expect(refs.map((r) => r.check)).toEqual([
      { status: 'holds', recorded: 8, at: pick },
      { status: 'differs', recorded: 8, at: pick },
      { status: 'cites', at: pick },
    ]);
    const stored = s.log.records.at(-1)!.value as ProseRecord;
    expect(stored.refs).toEqual([{ span: [0, 8], commit: pick, claim: { measure: 'rows', value: 8 } }, { span: [10, 18], commit: pick, claim: { measure: 'rows', value: 9 } }, { span: [20, 26], commit: pick }]); // the check is never stored
  });

  it('the describe reply carries the same checks a later read serves', async () => {
    const s = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    const pick = await pickFormal(s);
    const r = await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', record: { text: '8 formal', author: human, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 8 } }] }, cause: person() });
    expect(r.ok && r.described?.refs[0]!.check).toEqual({ status: 'holds', recorded: 8, at: pick });
  });

  it('row 5: filtered differently at a later commit, the old claim still holds at its own position — and the cursor reads its own count', async () => {
    const s = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    const pick = await pickFormal(s);
    await noteRefs(s, { text: 'There are 8 formal dresses.', author: human, refs: [{ span: [10, 11], commit: pick, claim: { measure: 'rows', value: 8 } }] });
    await act(s, { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90], cause: person('cheap') });
    const o = await s.overview();
    expect(o.selectedRowCount).not.toBe(8); // the cursor's count moved…
    expect(o.notes[0]!.prose[0]!.refs[0]!.check).toEqual({ status: 'holds', recorded: 8, at: pick }); // …the claim is about its own position
  });

  it('a claim on a view caption and on the dashboard caption is checked too', async () => {
    const s = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    const pick = await pickFormal(s);
    await act(s, { verb: 'describe', viewId: 'bar', slot: 'caption', record: { text: '8 formal', author: human, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 8 } }] }, cause: person() });
    await act(s, { verb: 'describe', viewId: 'dashboard', slot: 'title', record: { text: '7 formal', author: human, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 7 } }] }, cause: person() });
    const o = await s.overview();
    expect(o.views.find((v) => v.viewId === 'bar')!.prose[0]!.refs[0]!.check).toEqual({ status: 'holds', recorded: 8, at: pick });
    expect(o.dashboard.prose[0]!.refs[0]!.check).toEqual({ status: 'differs', recorded: 8, at: pick });
  });
});

describe('the digit rule through describe: every script\'s digits are numbers', () => {
  it.each([['٣ formal'], ['۳ formal'], ['３ formal']])('%j claiming 8 is refused — those words say 3; claiming 3 is read and differs from the 8 the record holds', async (text) => {
    const s = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    const pick = await pickFormal(s);
    const refused = await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', record: { text, author: human, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 8 } }] }, cause: person() });
    expect(!refused.ok && refused.rejection.detail).toContain('claims 8, but no number in its span is 8');
    const refs = await noteRefs(s, { text, author: human, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 3 } }] });
    expect(refs[0]!.check).toEqual({ status: 'differs', recorded: 8, at: pick });
  });
});

describe('rows 6–9: a claim is made about a commit, never about a bookmark; bookmarks and saved selections without one are cited', () => {
  it('row 6: a claim on a bookmark is refused, naming the commit it marks — and citing that commit, as the sentence says, holds', async () => {
    const s = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    const pick = await pickFormal(s);
    const b = s.bookmark('formal');
    if (!b.ok) throw new Error('bookmark');
    await act(s, { verb: 'select', viewId: 'bar', field: 'category', value: 'Party', cause: person('party') });
    const before = s.log.records.length;
    const r = await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', record: { text: 'The mark held 8.', author: human, refs: [{ span: [14, 15], bookmark: b.bookmark.id, claim: { measure: 'rows', value: 8 } }] }, cause: person('write') });
    expect(r.ok).toBe(false);
    const detail = !r.ok ? r.rejection.detail : '';
    expect(detail).toContain(`"note:n1".caption.refs[0] carries a claim but cites a bookmark, a name that can move — a claim is made about a commit: cite the commit this bookmark marks, ${pick}, in place of the bookmark`);
    expect(s.log.records.length).toBe(before); // nothing landed
    // follow the advice: the commit the sentence names, in place of the bookmark
    const named = /marks, (\S+), in place of the bookmark/.exec(detail)![1]!;
    const refs = await noteRefs(s, { text: 'The mark held 8.', author: human, refs: [{ span: [14, 15], commit: named, claim: { measure: 'rows', value: 8 } }] });
    expect(refs[0]!.check).toEqual({ status: 'holds', recorded: 8, at: pick });
  });

  it('row 6b: a claim on a bookmark in the definition\'s prose is refused at build', () => {
    const def = makeDashboardDef();
    expect(() => buildDashboard({ ...def, prose: [{ viewId: 'dashboard', slots: { title: { text: '40 dresses', author: human, refs: [{ span: [0, 2], bookmark: 'b1', claim: { measure: 'rows', value: 40 } }] } } }] }, { analyses: allCalculations })).toThrow(
      'carries a claim but cites a bookmark, a name that can move — a claim is made about a commit: cite the commit the bookmark marks in place of the bookmark',
    );
  });

  it('row 7: a bookmark ref with no claim, beside a claimed one, cites the commit it marks; forgotten by another session it is not held', async () => {
    const dash = buildDashboard(makeDashboardDef(), { analyses: allCalculations });
    const s = dash.createSession();
    const pick = await pickFormal(s);
    const b = s.bookmark('formal');
    if (!b.ok) throw new Error('bookmark');
    await act(s, { verb: 'select', viewId: 'bar', field: 'category', value: 'Party', cause: person('party') });
    const refs = await noteRefs(s, { text: '8 formal; the mark.', author: human, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 8 } }, { span: [14, 18], bookmark: b.bookmark.id }] });
    expect(refs.map((r) => r.check)).toEqual([{ status: 'holds', recorded: 8, at: pick }, { status: 'cites', at: pick }]);
    // the session that wrote the words refuses to forget a linked bookmark; one standing where the note does not exist may
    expect(dash.createSession().forgetBookmark('formal').ok).toBe(true);
    expect((await s.overview()).notes[0]!.prose[0]!.refs[1]!.check).toEqual({ status: 'not-held' });
  });

  it('row 7b: a stored claim on a bookmark (another build, a hand-written log) is never read — before or after the id is minted again, or restored', async () => {
    const s = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    const wide = await act(s, { verb: 'filter', viewId: 'scatter', field: 'price', range: [0, 1000], cause: person('everything') });
    const pick = await pickFormal(s);
    const b = s.bookmark('formal', pick);
    if (!b.ok) throw new Error('bookmark');
    await noteRefs(s, { text: '8 formal at the mark', author: human, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 8 } }] });
    // the log as another build would have written it: the same claim, on the bookmark
    const log = JSON.parse(JSON.stringify(s.log.records)) as { value: ProseRecord }[];
    const note = log.at(-1)!.value as unknown as { refs: Record<string, unknown>[] };
    delete note.refs[0]!['commit'];
    note.refs[0]!['bookmark'] = b.bookmark.id;
    const NOT_READ = { status: 'not-checked', reason: 'claim-not-read' };
    const fresh = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    expect((await fresh.replay(JSON.stringify(log))).ok).toBe(true);
    expect((await fresh.overview()).notes[0]!.prose[0]!.refs[0]!.check).toEqual(NOT_READ);
    const minted = fresh.bookmark('everything', wide); // a fresh store mints the cited id again, at another moment
    expect(minted.ok && minted.bookmark.id).toBe(b.bookmark.id);
    expect((await fresh.overview()).notes[0]!.prose[0]!.refs[0]!.check).toEqual(NOT_READ);
    // and in the session that holds the bookmark the log names, at the commit it names
    const held = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    expect((await held.replay(JSON.stringify(log))).ok).toBe(true);
    expect(held.bookmark('formal', pick).ok).toBe(true);
    expect((await held.overview()).notes[0]!.prose[0]!.refs[0]!.check).toEqual(NOT_READ);
  });

  it('row 8: a bookmark that marks a commit on another branch is off-branch', async () => {
    const s = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    const pick = await pickFormal(s);
    const party = await act(s, { verb: 'select', viewId: 'bar', field: 'category', value: 'Party', cause: person('party') });
    const elsewhere = s.bookmark('party', party);
    if (!elsewhere.ok) throw new Error('bookmark');
    s.seek(pick);
    await act(s, { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90], cause: person('a new branch') });
    const refs = await noteRefs(s, { text: '8 formal, see there.', author: human, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 8 } }, { span: [10, 19], bookmark: elsewhere.bookmark.id }] });
    expect(refs[1]!.check).toEqual({ status: 'off-branch', at: party });
  });

  it('a saved selection is cited (it has no position) and, forgotten, not held', async () => {
    const dash = buildDashboard(makeDashboardDef(), { analyses: allCalculations });
    const s = dash.createSession();
    const pick = await pickFormal(s);
    const saved = s.saveSelection('formal', { viewId: 'bar' });
    if (!saved.ok) throw new Error('save');
    const refs = await noteRefs(s, { text: '8 formal; the picture.', author: human, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 8 } }, { span: [14, 21], saved: saved.saved.id }] });
    expect(refs[1]!.check).toEqual({ status: 'cites' });
    expect(dash.createSession().forgetSaved('formal').ok).toBe(true);
    expect((await s.overview()).notes[0]!.prose[0]!.refs[1]!.check).toEqual({ status: 'not-held' });
  });
});

describe('row 1b: a record with no claim says which link is broken', () => {
  it('served as stored while every ref reaches its target; a bookmark and a saved selection let go are not held, and the held refs say they cite', async () => {
    const dash = buildDashboard(makeDashboardDef(), { analyses: allCalculations });
    const s = dash.createSession();
    const pick = await pickFormal(s);
    const b = s.bookmark('formal');
    const saved = s.saveSelection('formal', { viewId: 'bar' });
    if (!b.ok || !saved.ok) throw new Error('bookmark, save');
    const refs = await noteRefs(s, { text: 'formal, the mark, the picture', author: human, refs: [{ span: [0, 6], commit: pick }, { span: [8, 16], bookmark: b.bookmark.id }, { span: [18, 29], saved: saved.saved.id }] });
    expect(refs.map((r) => r.check)).toEqual([undefined, undefined, undefined]);
    // another session, standing where the note does not exist, lets both go
    expect(dash.createSession().forgetBookmark('formal').ok).toBe(true);
    const after = (await s.overview()).notes[0]!.prose[0]!.refs;
    expect(after.map((r) => r.check)).toEqual([{ status: 'cites', at: pick }, { status: 'not-held' }, { status: 'cites' }]);
    expect(dash.createSession().forgetSaved('formal').ok).toBe(true);
    expect((await s.overview()).notes[0]!.prose[0]!.refs.map((r) => r.check)).toEqual([{ status: 'cites', at: pick }, { status: 'not-held' }, { status: 'not-held' }]);
  });

  it('a broken record with no claim and a record with a claim are served together, each by its own rule', async () => {
    const dash = buildDashboard(makeDashboardDef(), { analyses: allCalculations });
    const s = dash.createSession();
    const pick = await pickFormal(s);
    const b = s.bookmark('formal');
    if (!b.ok) throw new Error('bookmark');
    await noteRefs(s, { text: 'the mark', author: human, refs: [{ span: [4, 8], bookmark: b.bookmark.id }] }, 'n1');
    await noteRefs(s, { text: '8 formal', author: human, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 8 } }] }, 'n2');
    expect(dash.createSession().forgetBookmark('formal').ok).toBe(true);
    const notes = (await s.overview()).notes;
    expect(notes.map((n) => [n.id, n.prose[0]!.refs.map((r) => r.check)])).toEqual([
      ['n1', [{ status: 'not-held' }]],
      ['n2', [{ status: 'holds', recorded: 8, at: pick }]],
    ]);
  });

  it('declared words with no claim citing a LATER commit, seen from an earlier cursor, are served as stored — never another path', async () => {
    const def = makeDashboardDef();
    const s = buildDashboard({ ...def, prose: [{ viewId: 'bar', slots: { caption: { text: 'see the party pick', author: human, refs: [{ span: [8, 18], commit: 's2' }] } } }] }, { analyses: allCalculations }).createSession();
    const first = await pickFormal(s);
    const second = await act(s, { verb: 'select', viewId: 'bar', field: 'category', value: 'Party', cause: person('party') });
    expect(second).toBe('s2');
    s.seek(first);
    const caption = (await s.overview()).views.find((v) => v.viewId === 'bar')!.prose.find((p) => p.slot === 'caption')!;
    expect(caption.refs.map((r) => r.check)).toEqual([undefined]);
  });

  it('declared words WITH a claim on a commit that descends from the cursor are judged there, never another path', async () => {
    const def = makeDashboardDef();
    const s = buildDashboard({ ...def, prose: [{ viewId: 'bar', slots: { caption: { text: '8 party, see', author: human, refs: [{ span: [0, 1], commit: 's2', claim: { measure: 'rows', value: 8 } }, { span: [9, 12], commit: 's2' }] } } }] }, { analyses: allCalculations }).createSession();
    const first = await pickFormal(s);
    await act(s, { verb: 'select', viewId: 'bar', field: 'category', value: 'Party', cause: person('party') });
    s.seek(first);
    const caption = (await s.overview()).views.find((v) => v.viewId === 'bar')!.prose.find((p) => p.slot === 'caption')!;
    expect(caption.refs.map((r) => r.check)).toEqual([{ status: 'holds', recorded: 8, at: 's2' }, { status: 'cites', at: 's2' }]);
  });

  it('a record with no claim is judged only for a target the session no longer holds: a bookmark on another path still cites', async () => {
    const s = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    const pick = await pickFormal(s);
    const party = await act(s, { verb: 'select', viewId: 'bar', field: 'category', value: 'Party', cause: person('party') });
    const elsewhere = s.bookmark('party', party);
    if (!elsewhere.ok) throw new Error('bookmark');
    s.seek(pick);
    await act(s, { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90], cause: person('a new branch') });
    const refs = await noteRefs(s, { text: 'formal, see there', author: human, refs: [{ span: [0, 6], commit: pick }, { span: [12, 17], bookmark: elsewhere.bookmark.id }] });
    expect(refs.map((r) => r.check)).toEqual([undefined, undefined]); // held: served as stored, no lineage asked
  });
});

describe('rows 11–13: a position that cannot be read again is not checked, and says why', () => {
  it('row 11: after the source is replaced, the old count cannot be reproduced — data-replaced, never holds or differs', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'vf-claim-'));
    try {
      const file = join(dir, 'data.csv');
      await writeFile(file, 'id,price,rating,category\n1,40,3,Formal\n2,160,5,Formal\n3,220,2,Party\n');
      const def: DashboardDef = { ...makeDashboardDef(), data: { data: { source: { format: 'csv', via: 'file', at: file }, key: 'id' } } };
      const dash = await buildDashboardAsync(def, { analyses: allCalculations, sources: [fileSource] });
      const s = dash.createSession();
      const pick = await pickFormal(s);
      const before = await noteRefs(s, { text: '2 formal', author: human, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 2 } }] });
      expect(before[0]!.check).toEqual({ status: 'holds', recorded: 2, at: pick });
      await writeFile(file, 'id,price,rating,category\n1,40,3,Formal\n2,160,5,Formal\n4,90,4,Formal\n5,95,4,Formal\n');
      expect((await dash.refresh()).tables.data).toMatchObject({ changed: true });
      expect(await s.compare(pick, pick)).toMatchObject({ a: { rows: 4 } }); // the probe: a read at the old commit now counts the NEW rows
      expect((await s.overview()).notes[0]!.prose[0]!.refs[0]!.check).toEqual({ status: 'not-checked', at: pick, reason: 'data-replaced' });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('row 12: a commit stamps every table, so a second table read from a file is checked; a record holding no stamp for it (a 3.x log) is version-unknown', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'vf-claim-'));
    try {
      const file = join(dir, 'stock.csv');
      await writeFile(file, 'sku,qty\na,1\nb,2\n');
      const base = makeDashboardDef();
      const def: DashboardDef = { ...base, data: { ...base.data, stock: { source: { format: 'csv', via: 'file', at: file } } } };
      const s = (await buildDashboardAsync(def, { analyses: allCalculations, sources: [fileSource] })).createSession();
      const pick = await pickFormal(s);
      const note = { text: '2 skus', author: human, refs: [{ span: [0, 1] as const, commit: pick, claim: { measure: 'rows' as const, value: 2, table: 'stock' } }, { span: [2, 6] as const, commit: pick, claim: { measure: 'rows' as const, value: 8, table: 'data' } }] };
      expect((await noteRefs(s, note)).map((r) => r.check)).toEqual([{ status: 'holds', recorded: 2, at: pick }, { status: 'holds', recorded: 8, at: pick }]);
      // the same walk as a 3.x log wrote it: the commit names the first table's version only
      const old = s.log.records.map((r) => (r.data === undefined ? r : { ...r, data: Object.fromEntries(Object.entries(r.data).filter(([t]) => t !== 'stock')) }));
      const fresh = (await buildDashboardAsync(def, { analyses: allCalculations, sources: [fileSource] })).createSession();
      expect((await fresh.replay(JSON.stringify(old))).ok).toBe(true);
      expect((await noteRefs(fresh, note)).map((r) => r.check)).toEqual([{ status: 'not-checked', at: pick, reason: 'version-unknown' }, { status: 'holds', recorded: 8, at: pick }]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('row 13: a clause on a column an act computed is not rebuilt at an old position — computed', async () => {
    const s = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    expect((await s.declareAnalysis('clustering')).materialized).toEqual(['cluster_id']);
    const pick = await act(s, { verb: 'select', viewId: 'cluster', field: 'cluster_id', value: 0, cause: person('a cluster') });
    const refs = await noteRefs(s, { text: '10 in it', author: human, refs: [{ span: [0, 2], commit: pick, claim: { measure: 'rows', value: 10 } }] });
    expect(refs[0]!.check).toEqual({ status: 'not-checked', at: pick, reason: 'computed' });
  });
});

describe('row 13b: a table an act cut is held, and computed — not missing', () => {
  it('a claim on an aggregate\'s table is admitted while the table is on screen and read as computed, never as a table the dashboard does not hold', async () => {
    const def: DashboardDef = {
      data: { cells: { rows: [{ id: 'a', disease: 'flu', cases: 10 }, { id: 'b', disease: 'flu', cases: 20 }, { id: 'c', disease: 'measles', cases: 5 }], key: 'id' } },
      actors: { grid: { actor: 'user', label: 'The grid' } },
      analyses: { by_disease: { builtin: 'aggregate', table: 'cells', name: 'by_disease', ops: 1, groupBy: ['disease'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } }] } },
      defaultTable: 'cells',
    };
    const s = buildDashboard(def, { analyses: allCalculations }).createSession();
    const made = await s.declareAnalysis('by_disease', { cause: person('cut') });
    const at = made.commit!.id;
    expect(s.tablesAt()).toEqual(['cells', 'by_disease']);
    const refs = await noteRefs(s, { text: '2 diseases', author: human, refs: [{ span: [0, 1], commit: at, claim: { measure: 'rows', value: 2, table: 'by_disease' } }] });
    expect(refs[0]!.check).toEqual({ status: 'not-checked', at, reason: 'computed' });
  });
});

describe('row 15: one read counts at most CLAIMS_PER_READ claims, and names the rest', () => {
  it(`the first ${CLAIMS_PER_READ} are read; every one past them is not-checked with the reason limit, never left out`, async () => {
    const s = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    const pick = await pickFormal(s);
    const n = CLAIMS_PER_READ + 3;
    const text = '8 '.repeat(n);
    const refs = await noteRefs(s, { text, author: human, refs: Array.from({ length: n }, (_, i) => ({ span: [2 * i, 2 * i + 1] as const, commit: pick, claim: { measure: 'rows' as const, value: 8 } })) });
    expect(refs).toHaveLength(n);
    expect(refs.slice(0, CLAIMS_PER_READ).every((r) => r.check?.status === 'holds')).toBe(true);
    expect(refs.slice(CLAIMS_PER_READ).map((r) => r.check)).toEqual(Array.from({ length: 3 }, () => ({ status: 'not-checked', at: pick, reason: 'limit' })));
  });

  it('the limit picks claims by subject name, then slot, then ref order — the same ones after the cursor steps away and back', async () => {
    const s = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    const pick = await pickFormal(s);
    const many = (k: number): ProseRecord => ({ text: '8 '.repeat(k), author: human, refs: Array.from({ length: k }, (_, i) => ({ span: [2 * i, 2 * i + 1] as const, commit: pick, claim: { measure: 'rows' as const, value: 8 } })) });
    await noteRefs(s, many(CLAIMS_PER_READ), 'zz'); // written first, read last: it is named after the other
    const a = await noteRefs(s, many(1), 'aa');
    expect(a[0]!.check?.status).toBe('holds');
    const zz = (await s.overview()).notes.find((n) => n.id === 'zz')!.prose[0]!.refs;
    expect(zz.at(-1)!.check).toEqual({ status: 'not-checked', at: pick, reason: 'limit' });
    // reached again by stepping back and forward (the fold is rebuilt), the same claims are read
    const here = s.cursor()!;
    const before = (await s.overview()).notes;
    s.seek(pick);
    s.seek(here);
    expect((await s.overview()).notes).toEqual(before);
  });
});

describe('a read never moves the cursor and lands nothing', () => {
  it('cursor, log length, gap count and every part of the overview are equal before and after a read that checks claims elsewhere', async () => {
    const s = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
    const pick = await pickFormal(s);
    await act(s, { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90], cause: person('cheap') });
    await noteRefs(s, { text: '8 then', author: human, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 8 } }] });
    const cursor = s.cursor();
    const log = s.log.records.length;
    const gaps = s.gaps().length;
    const first = await s.overview();
    const second = await s.overview();
    expect(second).toEqual(first);
    expect(s.cursor()).toBe(cursor);
    expect(s.log.records.length).toBe(log);
    expect(s.gaps().length).toBe(gaps);
    expect(first.notes[0]!.prose[0]!.refs[0]!.check).toEqual({ status: 'holds', recorded: 8, at: pick });
  });
});

describe('words the definition declares stand at every position', () => {
  it('a declared claim is judged at build, and read against the cursor\'s lineage', async () => {
    const def = makeDashboardDef();
    const declared = (refs: unknown[]) => [{ viewId: 'dashboard', slots: { title: { text: '40 dresses', author: human, refs } } }] as DashboardDef['prose'];
    const s = buildDashboard({ ...def, prose: declared([{ span: [0, 2], commit: 's1', claim: { measure: 'rows', value: 40 } }]) }, { analyses: allCalculations }).createSession();
    expect((await s.overview()).dashboard.prose[0]!.refs[0]!.check).toEqual({ status: 'not-held' }); // no commit yet
    const root = await act(s, { verb: 'select', viewId: 'bar', field: 'category', value: null, cause: person('nothing') });
    expect(root).toBe('s1');
    expect((await s.overview()).dashboard.prose[0]!.refs[0]!.check).toEqual({ status: 'holds', recorded: SAMPLE_ROWS.length, at: root });
    expect(() => buildDashboard({ ...def, data: { ...def.data, more: { rows: [] } }, prose: declared([{ span: [0, 2], commit: 's1', claim: { measure: 'rows', value: 40 } }]) }, { analyses: allCalculations })).toThrow('claims a count of rows but names no table, and the dashboard holds 2 tables');
    // a def whose data is not a table map is refused for that; its claims are not judged against tables it does not have
    const problems = validateDashboardDef({ ...def, data: 'no tables' as never, prose: declared([{ span: [0, 2], commit: 's1', claim: { measure: 'rows', value: 40, table: 'x' } }]) });
    expect(problems).toContain('data must be an object mapping table name -> { rows | csv | source }');
    expect(problems.some((p) => p.includes('claim'))).toBe(false);
  });
});
