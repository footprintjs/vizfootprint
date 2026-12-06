/**
 * The story's data: GENERATED, from a fixed seed — never hand-written numbers,
 * and never presented as anything but example data.
 *
 * One row is one loan from a made-up tool library with three branches:
 * `id, tool, branch, out, day, days` — which tool, from which branch, the day
 * it went out (an ISO date in 2025, and the same day counted from 1 January as
 * `day`, the number the point chart stands it on) and how many days it was kept.
 *
 * What the generator PLANTS, said here so nobody mistakes it for a finding
 * about the world: most loans come back within about a week, a few drift past
 * the two-week limit at random, and ladders and tents lent by the Harbor branch
 * between mid-June and the end of August are often kept for weeks. One of those
 * ladders is kept 61 days (row L0801, written as itself). The story's research
 * arc finds what was planted — that is what example data is for.
 *
 * Deterministic: the same seed gives byte-identical CSV (mulberry32, the PRNG
 * the demo and the bench use).
 *
 * Pure: no file system, so the page bundles it beside the definition. The
 * script that writes `data/loans.csv` is `gen-data.mjs`.
 */
export const SEED = 20261206;
export const LOANS = 800;
export const TOOLS = ['Drill', 'Ladder', 'Mower', 'Sander', 'Saw', 'Tent'];
export const BRANCHES = ['Harbor', 'Hill', 'North'];
/** The loan limit the story asks about: a loan kept longer than this is late. */
export const LIMIT_DAYS = 14;
/** The planted season: loans that go out between these days (inclusive) at the planted branch. */
export const SEASON = { from: '2025-06-15', to: '2025-08-31' };
/** The one long loan the story's arrow points at — written as itself, not drawn from the seed. */
export const LONGEST = { id: 'L0801', tool: 'Ladder', branch: 'Harbor', out: '2025-07-19', day: 200, days: 61 };

/**
 * @typedef {object} Loan
 * @property {string} id
 * @property {string} tool
 * @property {string} branch
 * @property {string} out the ISO day it went out
 * @property {number} day the same day, counted from 1 January = 1
 * @property {number} days how many days it was kept
 */

/**
 * Deterministic PRNG (mulberry32).
 *
 * @param {number} seed
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY_MS = 86_400_000;
const YEAR_START = Date.UTC(2025, 0, 1);

/**
 * The ISO day `n` days after 1 January 2025.
 *
 * @param {number} n
 */
function isoDay(n) {
  return new Date(YEAR_START + n * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The day of 2025 an ISO date names, counted from 1 January = 1.
 *
 * @param {string} iso
 */
export function dayOfYear(iso) {
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - YEAR_START) / DAY_MS) + 1;
}

/**
 * Whether a loan sits in the planted pattern: a Harbor ladder or tent that went out in the season.
 *
 * @param {Loan} row
 */
export function planted(row) {
  return row.branch === 'Harbor' && (row.tool === 'Ladder' || row.tool === 'Tent') && row.out >= SEASON.from && row.out <= SEASON.to;
}

/**
 * The rows, in id order.
 *
 * @returns {Loan[]}
 */
export function generateRows() {
  const rand = mulberry32(SEED);
  /** @type {(list: readonly string[]) => string} */
  const pick = (list) => /** @type {string} */ (list[Math.floor(rand() * list.length)]);
  /** @type {Loan[]} */
  const rows = [];
  for (let i = 0; i < LOANS; i += 1) {
    const day = 1 + Math.floor(rand() * 365);
    const out = isoDay(day - 1);
    // Ladders and tents are lent more in the season at every branch, so summer is busy everywhere —
    // what differs at Harbor is how long they stay out, never only how many go.
    const summer = out >= SEASON.from && out <= SEASON.to;
    const tool = summer && rand() < 0.4 ? pick(['Ladder', 'Tent']) : pick(TOOLS);
    const row = { id: `L${String(i + 1).padStart(4, '0')}`, tool, branch: pick(BRANCHES), out, day, days: 0 };
    const roll = rand();
    if (planted(row) && roll < 0.75) row.days = 16 + Math.floor(rand() * 26); // 16–41 days
    else if (roll < 0.035) row.days = 15 + Math.floor(rand() * 12); // the random few: 15–26 days
    else row.days = 1 + Math.floor(rand() * rand() * 12); // most come back within about a week
    rows.push(row);
  }
  rows.push({ ...LONGEST });
  return rows;
}

/** @param {readonly Loan[]} rows */
export function toCsv(rows) {
  return `id,tool,branch,out,day,days\n${rows.map((r) => `${r.id},${r.tool},${r.branch},${r.out},${r.day},${r.days}`).join('\n')}\n`;
}

/** The CSV the seed gives — what `data/loans.csv` must hold. */
export function generatedCsv() {
  return toCsv(generateRows());
}
