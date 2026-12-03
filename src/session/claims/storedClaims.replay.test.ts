/**
 * A STORED CLAIM IS NEVER TRUSTED. Release 3.1.0 stored a ref's `claim` as
 * given and never read it, so a log it wrote can hold anything there. The
 * fixture beside this file is five such logs, written by 3.1.0 (`43f6d6c`):
 * each selects Formal (8 rows) and lands a note "8 dresses" whose one ref
 * cites that commit with the claim below. Replaying one never throws, never
 * stops partway, and never serves a false status: a stored claim is judged
 * with the door's whole rule, the digit rule included; every later `overview()`
 * and `viz.whats_here` still answers.
 *
 * | log | stored `claim`                              | before this fix                         | after                                 |
 * |-----|---------------------------------------------|-----------------------------------------|---------------------------------------|
 * | a   | `{ measure: 'sum', value: 1 }`              | replay threw after landing both records; every read threw | `not-checked`, `claim-not-read` (judged before the position: no `at`) |
 * | b   | `5`                                         | the same                                | `not-checked`, `claim-not-read`       |
 * | c   | `{ measure: 'rows', value: 3 }` (well formed, but the span says 8) | `differs`, recorded 8 — the phrase "8" marked though the record holds 8 | `not-checked`, `claim-not-read` (the door's digit rule, applied to the stored span) |
 * | d   | `{ measure: 'rows', value: '8' }`           | `differs`, recorded 8 — though the words say 8 and the record holds 8 | `not-checked`, `claim-not-read` |
 * | e   | `{ measure: 'rows', value: 8, table: 'nope' }` | `not-checked`, `computed` (a false reason) | `not-checked`, `table-missing` |
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { buildDashboard } from '../../def/index.js';
import type { CommitRecord } from '../../log/index.js';
import { vizAsTools } from '../../agent/vizAsTools.js';
import { makeDashboardDef } from '../dashboard.fixture.js';

const FIXTURE = new URL('./storedBeforeClaims.test.json', import.meta.url);
/** 3.1.0's bytes, written at `43f6d6c` by the review's probe: a change here is a change of the evidence, made on purpose. */
const FIXTURE_SHA256 = 'b7f8260f012ee95d47d537f5d0bdad3bbf0657510f8af30393fd9260ba0254a8';
const LOGS = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Record<string, { readonly admitted: boolean; readonly records: readonly CommitRecord[] }>;

const EXPECTED: Record<string, unknown> = {
  a: { status: 'not-checked', reason: 'claim-not-read' },
  b: { status: 'not-checked', reason: 'claim-not-read' },
  c: { status: 'not-checked', reason: 'claim-not-read' },
  d: { status: 'not-checked', reason: 'claim-not-read' },
  e: { status: 'not-checked', at: 's1', reason: 'table-missing' },
};

describe('a 3.1.0 log whose refs hold odd claims replays, and every read after it answers', () => {
  it('the fixture is 3.1.0\'s bytes, unchanged', () => {
    expect(createHash('sha256').update(readFileSync(FIXTURE)).digest('hex')).toBe(FIXTURE_SHA256);
    expect(Object.keys(LOGS)).toEqual(Object.keys(EXPECTED));
    for (const { admitted } of Object.values(LOGS)) expect(admitted).toBe(true); // 3.1.0 admitted every one
  });

  it.each(Object.keys(EXPECTED))('log %s: replayed whole, then overview() and viz.whats_here serve the honest check', async (name) => {
    const { records } = LOGS[name]!;
    const s = buildDashboard(makeDashboardDef()).createSession();
    const replayed = await s.replay(JSON.stringify(records));
    expect(replayed.ok).toBe(true);
    expect(s.log.records).toHaveLength(records.length);
    const check = EXPECTED[name];
    expect((await s.overview()).notes[0]!.prose[0]!.refs.map((r) => r.check)).toEqual([check]);
    const here = (await vizAsTools(s, { as: 'agent' }).call('viz.whats_here')) as { notes: { prose: { refs: { check?: unknown }[] }[] }[] };
    expect(here.notes[0]!.prose[0]!.refs.map((r) => r.check)).toEqual([check]);
    expect((await s.overview()).notes[0]!.prose[0]!.refs.map((r) => r.check)).toEqual([check]); // and again: nothing was spent
  });
});
