/**
 * THE THREE UNDIRECTED WALKS ANSWER BYTE FOR BYTE AS THEY DID IN 11.1.0.
 *
 * The scenarios below were run against 11.1.0 (`651b0a95`), before the walks
 * read their edges through `../network/`; each SHA-256 is of the answers there.
 * One hashes the walks over generated edge tables, key types mixed on purpose.
 * The other hashes what a dashboard that declares no direction lands, refuses
 * and tells a reader. To see the bytes behind a hash, print what is hashed.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Cause } from '../cause/index.js';
import { buildDashboard, layerAddress } from '../def/index.js';
import { NETWORK_RELATIONS, makeNetworkDef } from '../def/network.fixture.js';
import { makeRng } from '../fdr/index.js';
import type { Row, WalkAsk } from '../data/index.js';
import { walkNeighbourhood } from './neighbourhood.js';

const WALKS_SHA256 = '3675e29906f53973accd6368d150fa9fcd8346a8a5913f79f48ceb4cb475d810';
const SESSION_SHA256 = 'e5b05a02632e51d54e932295eef6b6d8403997e971272dc5ba3970c5b52b06cc';

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');

/** A value with its type, so `1` and `"1"`, `0` and `-0`, `null` and a missing end are different bytes. */
const spelled = (v: unknown): string => (Object.is(v, -0) ? 'number:-0' : `${typeof v}:${String(v)}`);

/** The keys a generated table draws from: the ordinary ones, the falsy ones, and pairs that read alike. */
const KEYS: readonly unknown[] = ['a', 'b', 'c', 'd', 'e', 1, '1', 2, '2', 0, -0, '', false, 'false', true, NaN, 'NaN'];
const ABSENT: readonly unknown[] = [null, undefined];

describe('the three undirected walks', () => {
  it('answer generated edge tables as 11.1.0 did', () => {
    const rng = makeRng(20261221);
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(rng.next() * list.length)]!;
    const said: string[] = [];
    for (let table = 0; table < 400; table++) {
      const keys = KEYS.slice(0, 2 + Math.floor(rng.next() * (KEYS.length - 1)));
      const end = (): unknown => (rng.next() < 0.08 ? pick(ABSENT) : pick(keys));
      const rows: Row[] = Array.from({ length: Math.floor(rng.next() * 24) }, () => ({ from: end(), to: end() }));
      const seed = pick(keys);
      const asks: readonly (WalkAsk | undefined)[] = [undefined, { derivation: 'ego', hops: 2 }, { derivation: 'component' }, { derivation: 'path', to: pick(keys) }];
      for (const ask of asks) {
        const walked = walkNeighbourhood(rows, ['from', 'to'], { ...ask, seed });
        if (!walked.ok) throw new Error(walked.rejected);
        const { ids, ...question } = walked.body;
        said.push(`${Object.entries(question).map(([slot, v]) => `${slot}=${spelled(v)}`).join(' ')} ids=${ids.map(spelled).join(',')}`);
      }
    }
    expect(said).toHaveLength(1600);
    expect(sha256(said.join('\n'))).toBe(WALKS_SHA256);
  });

  it('land the same records, the same refusals and the same overview on a dashboard that declares no direction', async () => {
    const cause: Cause = { requestedBy: 'user', computedBy: 'user' };
    const edges = layerAddress('net', 'edges');
    const dashboard = buildDashboard(
      makeNetworkDef(undefined, { relations: NETWORK_RELATIONS, capabilities: [{ viewId: 'net', canProbe: true, encodings: ['point', 'match', 'neighbourhood'] }] }),
    );
    const session = dashboard.createSession();
    const asks: readonly unknown[] = [undefined, { derivation: 'ego', hops: 2 }, { derivation: 'component' }, { derivation: 'path', to: 'strep' }, { derivation: 'path' }, { derivation: 'sideways' }, { derivation: 'component', hops: 1 }];
    const answers: unknown[] = [];
    for (const field of ['source', 'target', 'weight']) {
      for (const walk of asks) {
        const res = await session.dispatch({ verb: 'select', viewId: edges, field, seed: 'flu', ...(walk === undefined ? {} : { walk: walk as WalkAsk }), cause });
        answers.push(res.ok ? res.commit : res.rejection);
      }
    }
    const overview = await session.overview();
    expect(sha256(JSON.stringify([answers, session.log.records, overview.relations, overview.activeSelections, dashboard.revision]))).toBe(SESSION_SHA256);
  });
});
