/**
 * A DELTA NAMES THE ANSWER IT WAS MADE FROM, AND THE DOOR REBUILDS ONLY FROM THAT ANSWER.
 *
 * "Today" is main at cedc811: the door compared positions, and a position is not identity.
 *
 * | #  | case                                                             | today                               | after                                             |
 * |----|------------------------------------------------------------------|-------------------------------------|---------------------------------------------------|
 * | 1  | the answer at P, and the delta its port serves since P           | ok, the whole answer                | the same; the delta carries `since.madeFrom`      |
 * | q1 | two ports at one cursor, the delta made from the other answer    | ok, a stale part                    | refused; ok when the two answers are equal        |
 * | q2 | one port that forgot the cursor and came back to it (a fork, a   | ok, a stale part                    | refused; ok over an equal answer of another port  |
 * |    | new path, a discard, a path switch, a seek)                      |                                     |                                                   |
 * | q3 | two dashboards built from one definition                         | ok, the other dashboard's parts     | refused; ok when the two answers are equal        |
 * | u  | a delta with no `since.madeFrom`, or one that is not a name      | (the field did not exist)           | refused: the reply does not name its base         |
 * | v  | the answer at P with a part changed, added or taken out by hand  | ok, the edit kept or lost           | refused (a part the reply calls unchanged and the |
 * |    |                                                                  |                                     | held answer lacks keeps its own sentence, row j)  |
 * | w  | the answer at P with its keys in another order, or with delivery | ok                                  | ok: neither is content                            |
 * |    | keys on it (`since`, an empty `omitted`)                         |                                     |                                                   |
 * | r  | the budgeted form, a held complete answer with a part taken out  | ok, without the part                | refused, in that form's one sentence              |
 * | s  | `madeFrom` a getter; a held part that is a getter, throws, or is | (no such read)                      | a sentence, never a throw                         |
 * |    | nested 20,000 deep                                               |                                     | (`admitDelta.hostile.test.ts`)                    |
 * | x  | a whole answer, from any port                                    | served as it is                     | byte for byte the same: no field, nothing hashed  |
 * |    |                                                                  |                                     | (`answerName.test.ts`)                            |
 * | G1 | GENERATED: any held whole answer × any delta, both forms, every  | ok over the wrong answer            | ok only when the result is the whole answer the   |
 * |    | kind of port at once, two sessions, two dashboards               |                                     | delta's own port serves                           |
 * | G2 | GENERATED: one reader asking `since` from the answer it holds,   | always ok                           | always ok                                         |
 * |    | 14 in a row, each kind of port                                   |                                     |                                                   |
 *
 * Rows q1 to q3 are in `admitDelta.onePosition.test.ts`, row r in `overviewBudget/public.test.mjs`.
 *
 * The ports of G1 and G2: plain (two of them), plain with actors, read grant, read grant with actors, a byte budget
 * with room (with and without actors), a byte budget the first whole answer just fits. In G1 they stand on one
 * session; a second session of the same dashboard and a session of a second dashboard built from the same
 * definition are read beside it.
 */
import { describe, it, expect } from 'vitest';
import { buildDashboard, vizAsTools } from './index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { ACTS, applyAs, read, readersOf, seeded, tightBudget, type Form, type Reader, type Seen } from './admitDelta.generated.coverage.helpers.js';
import { answerName } from './answerName.js';
import { applySurfaceDelta } from './index.js';
import { auditWalk, here, text, type Answer } from './admitDelta.coverage.helpers.js';
import { quoted } from './quoted.js';

const ACT_NAMES = Object.keys(ACTS);
const ASKS = ['whole', 'since held', 'since held', 'since held', 'since earlier', 'since earlier', 'since held, of every part'] as const;
const FORMS: readonly Form[] = ['ordinary', 'budgeted'];

/** One act on a session through a port of its own, keeping the id of the commit it landed. */
async function perform(act: string, world: World, n: number, pick: () => number): Promise<void> {
  const result = (await ACTS[act]!(world.actor, world.session, n, world.commits, pick)) as { commit?: { id?: string } } | undefined;
  if (typeof result?.commit?.id === 'string') world.commits.push(result.commit.id);
}
interface World { readonly session: ReturnType<ReturnType<typeof buildDashboard>['createSession']>; readonly actor: ReturnType<typeof vizAsTools>; readonly commits: string[]; readonly readers: Reader[] }
function worldOf(session: World['session'], tight: number, tag: string, kinds?: readonly string[]): World {
  const readers = readersOf(session, tight, tag).filter((reader) => kinds === undefined || kinds.some((kind) => reader.kind === kind + tag));
  return { session, actor: vizAsTools(session), commits: [], readers };
}

describe('never a wrong ok: any held whole answer against any delta, every kind of port at once', () => {
  const totals = { pairs: 0, admitted: 0, named: 0, deltas: 0, helds: 0, honest: 0 };

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('seed %i: whenever the door answers ok, the answer is the whole answer the delta’s own port serves', async (seed) => {
    const pick = seeded(seed);
    const tight = await tightBudget();
    const dashboard = buildDashboard(makeDashboardDef());
    const main = worldOf(dashboard.createSession({ as: 'agent' }), tight, '');
    const sibling = worldOf(dashboard.createSession({ as: 'agent' }), tight, ', a second session', ['plain', 'read grant']);
    // a second dashboard built from the same definition: on odd seeds it is given every act of the first, so its answers can be equal
    const twin = worldOf(buildDashboard(makeDashboardDef()).createSession({ as: 'agent' }), tight, ', a second dashboard', ['plain', 'budget with room']);
    const mirrored = seed % 2 === 1 ? 1 : 0.6;
    const seen: Seen = { helds: [], deltas: [], honest: 0 };
    for (const world of [main, sibling, twin]) for (const reader of world.readers) await read(reader, 'whole', pick, seen);

    for (let n = 0; n < 34; n += 1) {
      const act = ACT_NAMES[Math.floor(pick() * ACT_NAMES.length)]!;
      // the twin's draws come from a generator of its own, seeded alike, so a mirrored act picks the same commit
      const [forMain, forTwin] = [seeded(seed * 1000 + n), seeded(seed * 1000 + n)];
      await perform(act, main, n, forMain);
      if (pick() < mirrored) await perform(act, twin, n, forTwin);
      if (pick() < 0.3) await perform(ACT_NAMES[Math.floor(pick() * 7)]!, sibling, n, pick);
      for (const world of [main, sibling, twin]) {
        for (const reader of world.readers) {
          if (pick() < 0.55) await read(reader, ASKS[Math.floor(pick() * ASKS.length)]!, pick, seen);
        }
      }
    }

    // EVERY held whole answer (served by any port at any position, or rebuilt by the door) against EVERY delta, through both forms
    expect(seen.deltas.length).toBeGreaterThan(40);
    for (const delta of seen.deltas) {
      for (const held of seen.helds) {
        for (const form of FORMS) {
          const result = applyAs(form, held, delta.reply);
          totals.pairs += 1;
          if (!result.ok) {
            if (result.detail.includes('its content gives another name')) totals.named += 1;
            continue;
          }
          totals.admitted += 1;
          expect({ seed, from: delta.from, form, answer: result.answer }).toEqual({ seed, from: delta.from, form, answer: delta.truth });
        }
      }
    }
    totals.deltas += seen.deltas.length;
    totals.helds += seen.helds.length;
    totals.honest += seen.honest;
  });

  it('the walks reached what they were written for: pairs admitted, and pairs that only the name could refuse', () => {
    // the numbers the pull request text quotes come from this line
    console.info('admitDelta.names: pairs', JSON.stringify(totals));
    expect(totals.pairs).toBeGreaterThan(400_000);
    expect(totals.admitted).toBeGreaterThan(1_000);
    // two answers at one position, the delta made from the other: before, each of these was a wrong `ok`
    expect(totals.named).toBeGreaterThan(100);
    expect(totals.honest).toBeGreaterThan(500);
  });
});

describe('not stricter for the honest reader: one port, asking `since` from the answer it holds', () => {
  it.each([1, 2, 3])('seed %i: 14 in a row on each kind of port, a served answer first and then each rebuilt one, are all admitted', async (seed) => {
    const pick = seeded(seed);
    const world = worldOf(buildDashboard(makeDashboardDef()).createSession({ as: 'agent' }), await tightBudget(), '');
    const seen: Seen = { helds: [], deltas: [], honest: 0 };
    for (const reader of world.readers) await read(reader, 'whole', pick, seen);
    const first = new Map(world.readers.map((reader) => [reader.kind, reader.held]));
    const replies = new Map(world.readers.map((reader) => [reader.kind, [] as unknown[]]));
    for (let n = 0; n < 14; n += 1) {
      // small acts, so that the delta of the port without room fits its budget; one in three moves the answer and not the cursor
      await perform(['filter', 'select', 'bookmark', 'rebind', 'a gap row', 'filter'][Math.floor(pick() * 6)]!, world, n, pick);
      for (const reader of world.readers) {
        const before = seen.honest + seen.helds.length;
        await read(reader, 'since held', pick, seen);
        // every read gave this reader an answer: a delta it applied (checked against the truth in `read`), or a whole answer it took
        expect({ reader: reader.kind, n, moved: seen.honest + seen.helds.length > before }).toEqual({ reader: reader.kind, n, moved: true });
        replies.get(reader.kind)!.push(reader.held);
      }
    }
    for (const reader of world.readers) {
      expect(first.get(reader.kind)).toBeDefined();
      expect(replies.get(reader.kind)).toHaveLength(14);
      // and what each reader holds at the end is the whole answer its port serves
      if (reader.form === 'ordinary') expect(reader.held).toEqual(await here(reader.port));
    }
    // most of those reads were deltas: a port serves the whole answer only where a cursor carried two answers
    expect(seen.honest).toBeGreaterThan(8 * 14 * 0.6);
  });
});

describe('the name check, case by case', () => {
  const ASK_WHOLE = 'Nothing was applied. Ask again with no arguments and keep that whole answer.';
  const unnamed = (printed: string): string =>
    `The reply is a delta, and its \`since.madeFrom\` is ${printed}: not the name of the answer it was made from, ` +
    'which a port of this release puts there on every delta (`a-sha256:` and 64 lowercase hex). Without that name this door cannot tell which answer the reply applies to. ' +
    ASK_WHOLE;
  const another = (delta: Answer): string => {
    const since = delta['since'] as { requested: string; madeFrom: string };
    return `The reply holds what moved since position "${since.requested}" and names the answer it was made from, "${since.madeFrom}". ` +
      'The answer you hold names that position too, but its content gives another name, so it is not that answer. Nothing was applied. ' +
      'Apply the reply to the answer it was made from, or ask the port that made the reply again with no arguments and keep that whole answer.';
  };

  it('u · a delta that does not name its base is refused over anything, and the whole answer is the way out', async () => {
    const { port, a, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const { madeFrom, ...rest } = delta['since'] as { madeFrom: string; requested: string; served: string };
    expect(madeFrom).toBe(answerName(b));
    const NOT_NAMES: ReadonlyArray<readonly [unknown, string]> = [
      [7, 'a value that is not a string'], [null, 'a value that is not a string'], [{ name: madeFrom }, 'a value that is not a string'],
      ['', '""'], ['the answer I hold', '"the answer I hold"'],
      // a string that is not a name is untrusted text: printed as every sentence prints it, cut at 60 characters
      ...[madeFrom.toUpperCase(), ` ${madeFrom}`, `${madeFrom}\n`, madeFrom.slice(0, -1), `${madeFrom}0`, madeFrom.replace('a-', 'a-0'),
        madeFrom.replace('sha256', 'sha512'), madeFrom.replace('a-', 'r-'), 'a-sha256:', 'a-1-0000000', 'a-0-00000000']
        .map((value) => [value, quoted(value)] as const),
    ];
    for (const held of [b, a, undefined as unknown as Answer, { ok: false }]) {
      expect(applySurfaceDelta(held, { ...delta, since: rest })).toEqual({ ok: false, detail: unnamed('none') });
      for (const [value, printed] of NOT_NAMES) {
        expect(applySurfaceDelta(held, { ...delta, since: { ...rest, madeFrom: value } })).toEqual({ ok: false, detail: unnamed(printed) });
      }
    }
    // the advice, followed: the whole answer is admitted whatever is held
    const whole = await here(port);
    expect(applySurfaceDelta(b, whole)).toEqual({ ok: true, answer: whole });
    // and the same delta with its name on it is the whole answer too
    expect(text(applySurfaceDelta(b, delta))).toBe(text({ ok: true, answer: whole }));
  });

  it('v · the right position is not enough: an answer changed by hand is not the answer the reply names', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const truth = await here(port);
    const carried = Object.keys(delta).find((part) => !['ok', 'basis', 'since', 'omitted', 'asOf'].includes(part))!;
    const { [carried]: _taken, ...lessACarriedPart } = b;
    const views = b['views'] as Answer[];
    const edited: Readonly<Record<string, Answer>> = {
      'a part the reply calls unchanged, changed': { ...b, rules: [...(b['rules'] as unknown[]), 'one more rule'] },
      'a part the reply carries, changed': { ...b, [carried]: 'something else' },
      'a part the reply carries, taken out': lessACarriedPart,
      'a part added': { ...b, sample: 'a part no port served' },
      'one character, three levels down': { ...b, views: [{ ...views[0], label: `${String(views[0]!['label'])}.` }, ...views.slice(1)] },
      'two entries of a list, swapped': { ...b, views: [views[1], views[0], ...views.slice(2)] },
      '`ok` and `basis.data` are content too': { ...b, basis: { ...(b['basis'] as Answer), data: { data: 'another version' } } },
    };
    for (const [how, held] of Object.entries(edited)) {
      expect([how, applySurfaceDelta(held, delta)]).toEqual([how, { ok: false, detail: another(delta) }]);
      // each piece of the advice: the answer the reply was made from, and the port's whole answer
      expect(text(applySurfaceDelta(b, delta))).toBe(text({ ok: true, answer: truth }));
      expect(applySurfaceDelta(held, truth)).toEqual({ ok: true, answer: truth });
    }
    // a name that is well formed and names another answer is refused the same way, whatever is held
    const since = delta['since'] as { madeFrom: string };
    const other = { ...delta, since: { ...since, madeFrom: answerName({ ...b, sample: 'another answer' }) } };
    expect(applySurfaceDelta(b, other)).toEqual({ ok: false, detail: another(other) });
  });

  it('w · key order and delivery keys are not content: the same answer written another way is still the base', async () => {
    const { port, b } = await auditWalk();
    const delta = await here(port, { since: b['asOf'] });
    const truth = await here(port);
    const reversed = (value: unknown): unknown => (Array.isArray(value) ? value.map(reversed)
      : value !== null && typeof value === 'object' ? Object.fromEntries(Object.entries(value).reverse().map(([key, inner]) => [key, reversed(inner)])) : value);
    const same: Readonly<Record<string, Answer>> = {
      'its parsed JSON': JSON.parse(text(b)) as Answer,
      'every key at every depth in reverse order': reversed(b) as Answer,
      'a whole answer served on a miss, with its `since` still on it': { ...b, since: { requested: 'o-00000000', served: 'full', reason: 'not-held', detail: 'not held' } },
      'an empty `omitted`': { ...b, omitted: [] },
      'a key that is there and undefined': { ...b, sample: undefined },
    };
    for (const [how, held] of Object.entries(same)) {
      const rebuilt = applySurfaceDelta(held, delta);
      expect([how, rebuilt.ok, rebuilt.ok && rebuilt.answer]).toEqual([how, true, truth]);
    }
    // the byte-for-byte law holds for a held answer in the port's own key order
    expect(text(applySurfaceDelta(same['its parsed JSON']!, delta))).toBe(text({ ok: true, answer: truth }));
  });
});
