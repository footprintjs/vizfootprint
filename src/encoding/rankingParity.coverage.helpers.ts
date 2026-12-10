/**
 * The ranking parity's two helpers, shared by the script that computed
 * `rankingParity.fixture.ts` from the main line and by `rankingParity.test.ts`:
 * the seeded table generator, and the one summary of an answer both compare.
 */
import type { ColumnRole, ColumnType } from '../data/types.js';
import type { Fit, FitColumn } from './index.js';

/** The chart kinds and channels the parity ranks: every rule speaks on at least one of them. */
export const RANKING_KINDS: readonly { readonly chartKind: string; readonly channels: readonly string[] }[] = [
  { chartKind: 'bar', channels: ['x', 'y', 'group'] },
  { chartKind: 'line', channels: ['x', 'y', 'color'] },
  { chartKind: 'scatter', channels: ['x', 'y', 'size', 'color', 'shape', 'facet'] },
  { chartKind: 'point', channels: ['x', 'y'] },
  { chartKind: 'heatmap', channels: ['x', 'y', 'color'] },
  { chartKind: 'boxplot', channels: ['x', 'y'] },
  { chartKind: 'histogram', channels: ['x', 'group'] },
  { chartKind: 'map', channels: ['region'] },
  { chartKind: 'network', channels: ['key'] },
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TYPES: readonly ColumnType[] = ['number', 'string', 'date', 'boolean'];
const ROLES: readonly (ColumnRole | undefined)[] = [undefined, undefined, 'dimension', 'measure', 'identifier', 'note'];
/** Names some channels carry (`CHANNEL_NAMES`), so the name rule speaks too. */
const NAMES: readonly string[] = ['week', 'value', 'state', 'color', 'count', 'region', 'size'];

/**
 * A random table that declares none of `better`, `origin`, `group`, and holds
 * no text column whose values are nearly all different: 2–7 columns, random
 * types, roles and counts (sometimes withheld).
 */
export function randomParityTable(seed: number): FitColumn[] {
  const r = mulberry32(seed);
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(r() * list.length)]!;
  const rows = 1 + Math.floor(r() * 400);
  const n = 2 + Math.floor(r() * 6);
  return Array.from({ length: n }, (_, i): FitColumn => {
    const type = pick(TYPES);
    const counted = r() < 0.8;
    const nonMissing = r() < 0.1 ? 0 : r() < 0.3 ? Math.floor(r() * (rows / 2)) : rows - Math.floor(r() * (rows / 4));
    const spread = 1 + Math.floor(r() * nonMissing);
    // text stays below the nearly-all-different line: that reading's own words are pinned elsewhere
    const cardinality = nonMissing === 0 ? 0 : type === 'string' && nonMissing >= 10 ? Math.min(spread, Math.floor(0.8 * nonMissing)) : spread;
    const role = pick(ROLES);
    const name = r() < 0.25 ? pick(NAMES) : `c${i}`;
    return {
      name,
      type,
      ...(role === undefined ? {} : { role }),
      ...(counted ? { nonMissing, cardinality, ...(r() < 0.85 ? { rows } : {}) } : {}),
    };
  }).filter((column, at, all) => all.findIndex((other) => other.name === column.name) === at);
}

/** A string's 53-bit hash (cyrb53), as hex: a short, exact stand-in for a long list of sentences. */
export function hashOf(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

/** One table's answer: per `kind.channel`, the order of the columns that fit, and a hash of every fit with its sentence. */
export interface RankingAnswer {
  readonly orders: Readonly<Record<string, string>>;
  readonly hash: string;
}

/** Rank one table over {@link RANKING_KINDS} with the caller's `whatFits`, and summarise it. */
export function answerOf(rank: (chartKind: string, channels: readonly string[]) => Readonly<Record<string, readonly Fit[]>>): RankingAnswer {
  const orders: Record<string, string> = {};
  const all: unknown[] = [];
  for (const { chartKind, channels } of RANKING_KINDS) {
    const fits = rank(chartKind, channels);
    for (const channel of channels) {
      orders[`${chartKind}.${channel}`] = fits[channel]!.filter((fit) => fit.ok).map((fit) => fit.field).join(',');
      all.push([chartKind, channel, fits[channel]]);
    }
  }
  return { orders, hash: hashOf(JSON.stringify(all)) };
}
