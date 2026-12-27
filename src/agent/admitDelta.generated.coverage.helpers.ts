/** Test helpers for the generated tests of the delta door. */
import { expect } from 'vitest';
import { applySurfaceDelta, buildDashboard, vizAsTools } from './index.js';
import type { ApplyResult, VizToolsPort } from './index.js';
import type { InteractionSession } from '../session/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { basisOf, here, text, type Answer } from './admitDelta.coverage.helpers.js';
import { allCalculations } from '../calculations/index.js';

/** A small seeded generator, so a failing walk can be run again from its seed. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── many ports at once ───────────────────────────────────────────────────────

/** Which form of the door reads a port's replies. */
export type Form = 'ordinary' | 'budgeted';
export const applyAs = (form: Form, held: Answer | undefined, reply: Answer): ApplyResult =>
  (form === 'budgeted' ? applySurfaceDelta(held, reply, { budgetedOverview: true }) : applySurfaceDelta(held as Answer, reply));

/** One reader: a port, the form that reads it, the answer it holds now, and every position it has held. */
export interface Reader {
  readonly kind: string;
  readonly port: VizToolsPort;
  readonly form: Form;
  /** A port of the same session and the same actors setting that is only ever asked for the whole answer. */
  readonly whole: VizToolsPort;
  held?: Answer;
  readonly positions: string[];
}

/** A delta some port served, and what the door must rebuild from it: the whole answer that port serves at the delta's position. */
export interface ServedDelta { readonly from: string; readonly form: Form; readonly reply: Answer; readonly truth: Answer }

export const positionOf = (answer: Answer): string => (basisOf(answer)['readPosition'] ?? answer['asOf']) as string;
const bytesOf = (value: unknown): number => new TextEncoder().encode(text(value)).byteLength;
const partsOf = (answer: Answer): string[] => Object.keys(answer).filter((key) => key !== 'ok' && key !== 'basis' && key !== 'overviewCoverage');

/** Every kind of port the door's replies come from, opened on one session. `tight` is a budget the first whole answer just fits. */
export function readersOf(session: InteractionSession, tight: number, tag = ''): Reader[] {
  const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true as const });
  const withActors = Object.freeze({ ...grant, selectionActors: true as const });
  const plain = vizAsTools(session);
  const actors = vizAsTools(session, { selectionActors: true });
  const reader = (kind: string, port: VizToolsPort, form: Form = 'ordinary', whole = plain): Reader => ({ kind: kind + tag, port, form, whole, positions: [] });
  return [
    reader('plain', vizAsTools(session)),
    reader('plain, a second port', vizAsTools(session)),
    reader('plain with actors', vizAsTools(session, { selectionActors: true }), 'ordinary', actors),
    reader('read grant', vizAsTools(session, { readPosition: () => grant })),
    reader('read grant with actors', vizAsTools(session, { selectionActors: true, readPosition: () => withActors }), 'ordinary', actors),
    reader('budget with room', vizAsTools(session, { overviewMaxBytes: 400_000, readPosition: () => grant }), 'budgeted'),
    reader('budget with room and actors', vizAsTools(session, { overviewMaxBytes: 400_000, selectionActors: true, readPosition: () => withActors }), 'budgeted', actors),
    reader('budget without room', vizAsTools(session, { overviewMaxBytes: tight, readPosition: () => grant }), 'budgeted'),
  ];
}

/** The size of the first complete reply a budgeted port serves on a fresh session of the fixture, plus a few bytes. */
export async function tightBudget(): Promise<number> {
  const session = buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession({ as: 'agent' });
  const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true as const });
  return bytesOf(await here(vizAsTools(session, { overviewMaxBytes: 400_000, readPosition: () => grant }))) + 8;
}

/**
 * The whole answer a reader's own port serves now. An ordinary port is asked. A budgeted port may have outgrown its
 * budget and serve no whole answer, so its whole answer is put together from what it stamps on one: the ordinary
 * answer of the same session and actors, the position the reply carries, and `overviewCoverage: 'complete'`.
 */
async function truthOf(reader: Reader, reply: Answer): Promise<Answer> {
  if (reader.form === 'ordinary') return here(reader.port);
  const whole = await here(reader.whole);
  return { ...whole, basis: { ...basisOf(whole), readPosition: basisOf(reply)['readPosition'] }, overviewCoverage: 'complete' };
}

export interface Seen { readonly helds: Answer[]; readonly deltas: ServedDelta[]; honest: number }

/**
 * One read by one reader. `ask` picks what it asks: the whole answer, what moved since the answer it holds (the honest
 * reader), what moved since any position it held before, or the same with every part named in `of`.
 * Every whole answer goes on `helds`; every delta goes on `deltas` with the truth at its position; a delta asked from
 * the held answer is applied, must be admitted, must equal the truth, and the rebuilt answer is held next.
 */
export async function read(reader: Reader, ask: 'whole' | 'since held' | 'since earlier' | 'since held, of every part', pick: () => number, seen: Seen): Promise<void> {
  const held = reader.held;
  const wantsOf = ask === 'since held, of every part' && reader.form === 'ordinary';
  const since = ask === 'whole' || held === undefined ? undefined
    : ask === 'since earlier' ? reader.positions[Math.floor(pick() * reader.positions.length)]! : positionOf(held);
  const reply = await here(reader.port, { ...(since !== undefined && { since }), ...(wantsOf && held !== undefined && { of: partsOf(held) }) });
  if (reply['ok'] !== true) return; // a budgeted port that cannot fit a reply refuses
  const isDelta = (reply['since'] as { served?: string } | undefined)?.served === 'delta';
  if (!isDelta) {
    const taken = applyAs(reader.form, held, reply);
    if (!taken.ok) return; // a partial reply of a budgeted port: read as it is, never a base
    seen.helds.push(taken.answer, reply);
    reader.held = taken.answer;
    reader.positions.push(positionOf(taken.answer));
    return;
  }
  const whole = await truthOf(reader, reply);
  // A reply to `of` on a port with a read grant carries no `readPosition` (README, "What the door admits"), so neither does
  // the answer rebuilt from it; nothing else may differ. Such an answer names its cursor, which that port does not key by.
  const unpositioned = basisOf(reply)['readPosition'] === undefined && basisOf(whole)['readPosition'] !== undefined;
  const { readPosition: _position, ...noPosition } = basisOf(whole);
  const truth = unpositioned ? { ...whole, basis: noPosition } : whole;
  seen.deltas.push({ from: reader.kind, form: reader.form, reply, truth });
  const keep = (answer: Answer): void => {
    seen.helds.push(answer);
    reader.held = answer;
    reader.positions.push(positionOf(answer));
  };
  if (since === positionOf(held!)) {
    // THE HONEST READER: the delta was asked from the answer this reader holds
    const rebuilt = applyAs(reader.form, held, reply);
    expect({ reader: reader.kind, ask, result: rebuilt.ok ? 'ok' : rebuilt.detail }).toEqual({ reader: reader.kind, ask, result: 'ok' });
    if (!rebuilt.ok) return;
    expect({ reader: reader.kind, ask, answer: rebuilt.answer }).toEqual({ reader: reader.kind, ask, answer: truth });
    seen.honest += 1;
    if (!unpositioned) return keep(rebuilt.answer);
    seen.helds.push(rebuilt.answer);
  }
  // an ordinary port just served that whole answer, so a reader that did not rebuild one it can ask from keeps it instead
  if (reader.form === 'ordinary') keep(whole);
}

type Act = (port: VizToolsPort, session: InteractionSession, n: number, commits: readonly string[], pick: () => number) => Promise<unknown>;
const anyOf = <T>(items: readonly T[], pick: () => number): T | undefined => items[Math.floor(pick() * items.length)];
/** What can move an answer: acts that land a commit, acts beside the log, and every act that puts the cursor back on a commit. */
export const ACTS: Readonly<Record<string, Act>> = {
  filter: (port, _s, n) => port.call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [10 + n, 200 + n] }),
  select: (port, _s, n) => port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: n % 2 === 0 ? 'Formal' : `value ${n}` }),
  annotate: (port, _s, n) => port.call('viz.dispatch', { verb: 'annotate', target: 'bar', note: `note ${n}` }),
  rebind: (port, _s, n) => port.call('viz.dispatch', { verb: 'reencode', viewId: 'scatter', channel: 'x', field: n % 2 === 0 ? 'rating' : 'price' }),
  bookmark: (port, _s, n) => port.call('viz.bookmark', { label: `bookmark ${n}` }),
  'a gap row': (port) => port.call('viz.compare', { a: 'no such path', b: 'main' }),
  'a path event': (port) => port.call('viz.paths', { action: 'switch', name: 'main' }),
  fork: (port, _s, _n, commits, pick) => port.call('viz.fork', { fromCommitId: anyOf(commits, pick) ?? 'none' }),
  'a new path': (port, _s, n, commits, pick) => port.call('viz.paths', { action: 'new', commitId: anyOf(commits, pick) ?? 'none', name: `side ${n}` }),
  discard: (port, _s, _n, commits, pick) => port.call('viz.paths', { action: 'discard', commitId: anyOf(commits, pick) ?? 'none' }),
  'a path switch': (port, _s, n, _c, pick) => port.call('viz.paths', { action: 'switch', name: `side ${Math.floor(pick() * (n + 1))}` }),
  seek: async (_port, session, _n, commits, pick) => { try { session.seek(anyOf(commits, pick) ?? 'none'); } catch { /* no such commit on this session */ } },
};
