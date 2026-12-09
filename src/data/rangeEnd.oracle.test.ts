/**
 * GENERATED: ONE ANSWER FOR A RANGE OF MOMENTS — in memory, in SQL on a real
 * DuckDB, and after a replay of the saved log.
 *
 * Seeded (a failing seed runs again by its number). Each seed draws instants
 * (whole days, half hours, milliseconds and microseconds; the first and last
 * years a spelling holds; a leap day) and SPELLS each one at random in a
 * documented form: a date alone (only at a UTC midnight), `T` or a space, with
 * or without seconds and a fraction, `Z`, `+00:00`, no zone, or an offset of
 * either sign. A few cells are text no documented spelling reads. The two ends
 * are drawn the same way, each kept or left out, one of them sometimes absent.
 *
 * THE ORACLE is the instants the cells were drawn from, never a reading of the
 * text: a cell is kept when its drawn instant lies inside the drawn instants of
 * the ends, by the ends' own comparisons. Unreadable text is kept by no range.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { serializeLog } from '../log/index.js';
import type { Cause } from '../cause/index.js';
import type { FilterRange } from '../session/types.js';
import { clauseMatcher, executablePredicateSQL } from './predicate.js';
import { duckdbConnection } from './duckdbConnection.js';
import type { IntervalClause } from './types.js';

function seeded(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

/** An instant as the oracle holds it: whole microseconds since 1970 UTC, exact as a bigint. */
type Micros = bigint;
const DAY = 86_400_000;
const pad = (n: number, width: number): string => String(n).padStart(width, '0');

/** A drawn instant, kept away from the ends of what a four-digit year spells (an offset must not push it past them). */
function drawInstant(pick: (n: number) => number): Micros {
  const edge = [Date.UTC(1, 0, 2), Date.UTC(9999, 11, 30, 12), Date.UTC(1900, 1, 28, 23, 30), Date.UTC(2024, 1, 29, 12)];
  const ms = pick(8) === 0 ? edge[pick(edge.length)]! : Date.UTC(2020, 0, 5) + (pick(5) - 2) * DAY + pick(48) * 1_800_000 + (pick(5) === 0 ? pick(1000) : 0);
  const us = pick(6) === 0 ? pick(1000) : 0;
  return BigInt(ms) * 1000n + BigInt(us);
}

/** One documented spelling of an instant, drawn at random. */
function spell(at: Micros, pick: (n: number) => number): string {
  const ms = Number(at / 1000n);
  const us = Number(at % 1000n);
  const offset = [0, 0, 60, -300, 330, -720, 840, -59][pick(8)]!;
  const wall = new Date(ms + offset * 60_000);
  const date = `${pad(wall.getUTCFullYear(), 4)}-${pad(wall.getUTCMonth() + 1, 2)}-${pad(wall.getUTCDate(), 2)}`;
  const [h, m, s, milli] = [wall.getUTCHours(), wall.getUTCMinutes(), wall.getUTCSeconds(), wall.getUTCMilliseconds()];
  if (offset === 0 && h === 0 && m === 0 && s === 0 && milli === 0 && us === 0 && pick(2) === 0) return date;
  const zone = offset === 0 ? ['Z', '', '+00:00'][pick(3)]! : `${offset < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(offset) / 60), 2)}:${pad(Math.abs(offset) % 60, 2)}`;
  const time = `${pad(h, 2)}:${pad(m, 2)}`;
  const seconds = s === 0 && milli === 0 && us === 0 && pick(2) === 0 ? '' : `:${pad(s, 2)}`;
  const fraction = milli === 0 && us === 0 ? (seconds !== '' && pick(4) === 0 ? '.0' : '') : `.${pad(milli * 1000 + us, 6).replace(/0+$/, '')}`;
  return `${date}${pick(2) === 0 ? 'T' : ' '}${time}${seconds}${fraction}${zone}`;
}

const UNREADABLE = ['Jan 5 2020', '2020-02-30', '1', '2020-1-5', '2020-01-05T24:00', '0000-01-01', '2020-01-05t10:00z', '2020-01-05T10:00:00.1234567Z'];

interface Drawn {
  readonly rows: readonly { readonly id: string; readonly when: string; readonly at: Micros | null }[];
  readonly range: readonly [unknown, unknown];
  readonly keeps: readonly string[];
}

function draw(seed: number): Drawn {
  const pick = seeded(seed);
  const rows = Array.from({ length: 14 }, (_, i) => {
    if (pick(10) === 0) return { id: `r${i}`, when: UNREADABLE[pick(UNREADABLE.length)]!, at: null };
    const at = drawInstant(pick);
    return { id: `r${i}`, when: spell(at, pick), at };
  });
  const ends = [drawInstant(pick), drawInstant(pick)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const absent = pick(5) === 0 ? pick(2) : -1;
  const exclusive = [pick(3) === 0, pick(3) === 0];
  const end = (k: 0 | 1): unknown => (absent === k ? null : exclusive[k] ? { exclusive: spell(ends[k]!, pick) } : spell(ends[k]!, pick));
  const inside = (at: Micros): boolean =>
    (absent === 0 || (exclusive[0] ? at > ends[0]! : at >= ends[0]!)) && (absent === 1 || (exclusive[1] ? at < ends[1]! : at <= ends[1]!));
  return { rows, range: [end(0), end(1)], keeps: rows.filter((r) => r.at !== null && inside(r.at)).map((r) => r.id) };
}

const SEEDS = Array.from({ length: 60 }, (_, i) => 1 + i * 7919);
const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a range of moments' };

describe('a range of moments keeps the same rows in memory, in SQL and after a replay — an oracle over random instants and spellings', () => {
  it('the drawn cases reach every arm: kept rows, left-out rows, unreadable rows, open and left-out ends', () => {
    const drawn = SEEDS.map(draw);
    expect(drawn.some((d) => d.keeps.length > 0 && d.keeps.length < d.rows.length)).toBe(true);
    expect(drawn.some((d) => d.rows.some((r) => r.at === null))).toBe(true);
    expect(drawn.some((d) => d.range.includes(null))).toBe(true);
    expect(drawn.some((d) => d.range.some((e) => e !== null && typeof e === 'object'))).toBe(true);
  });

  it.each(SEEDS)('seed %i: memory and a real DuckDB keep the oracle\'s rows', async (seed) => {
    const { rows, range, keeps } = draw(seed);
    const clause: IntervalClause = { kind: 'interval', field: 'when', value: range as IntervalClause['value'] };
    const test = clauseMatcher(clause);
    expect(rows.filter((r) => test(r)).map((r) => r.id)).toEqual(keeps);
    const connection = await duckdbConnection({ host: 'node' })();
    try {
      const values = rows.map((r) => `('${r.id}', '${r.when}')`).join(', ');
      const got = await connection.query(`SELECT id FROM (VALUES ${values}) t(id, "when") WHERE ${executablePredicateSQL(clause)}`);
      expect(got.map((r) => r['id']).sort()).toEqual([...keeps].sort());
    } finally {
      await connection.close?.();
    }
  });

  it.each(SEEDS.slice(0, 15))('seed %i: the session keeps them, and a replay of its saved log keeps the same', async (seed) => {
    const { rows, range, keeps } = draw(seed);
    const def = {
      meta: { title: 'moments' },
      data: { t: { key: 'id', rows: rows.map(({ id, when }) => ({ id, when })), columns: { id: { role: 'identifier' as const }, when: { type: 'date' as const, role: 'dimension' as const } } } },
      actors: { view: { actor: 'user' as const } },
      defaultTable: 't',
    };
    const live = buildDashboard(def).createSession();
    expect((await live.dispatch({ verb: 'filter', viewId: 'view', field: 'when', range: range as unknown as FilterRange, cause })).ok).toBe(true);
    const ids = async (s: typeof live) => (await s.selectedRows()).map((r) => r['id']).sort();
    expect(await ids(live)).toEqual([...keeps].sort());
    const replayed = buildDashboard(def).createSession();
    expect((await replayed.replay(serializeLog(live.log.records))).ok).toBe(true);
    expect(await ids(replayed)).toEqual([...keeps].sort());
  });
});
