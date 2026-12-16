/**
 * PROPERTY, seeded (a failing seed is run again by its number): WHERE EACH NOTE
 * IS TOLD, over made-up lineages.
 *
 * Each case is a main path of selects, bookmarks, note writes and note slots
 * taken away, with a side path forking off it. Bookmarks name positions on
 * either path (sometimes the position the last one named), and some are let go
 * after they were named. Note refs cite a commit on the main path, the act of
 * naming a bookmark, one on the side path, one the log does not hold, a
 * bookmark on the main path, one on the side path, one let go, a saved
 * selection held, one gone, or nothing.
 *
 * The oracle's rule, from the story's README: a note is told where its links
 * point, the latest of them — a bookmark it names, or whose naming act it cites,
 * is that bookmark's beat; any other commit is its position — else where the
 * note was last written, a slot taken away included. And a ref that cites the
 * writing of a note still standing lands where that note is told, whichever
 * stretch of the path the writing fell in.
 *
 * The oracle below is written apart from `toStory`: it walks the main path
 * once, keeping each note's slots by hand, and then says for every note still
 * standing at the tip the moment it is told at, the beat that tells it, the
 * order inside that beat, and, for every ref, whether it lands (and in which
 * beat) or why it is dropped.
 */
import { describe, expect, it } from 'vitest';
import { mapPollState } from '../adapter/sessionView.js';
import type { RawPollState } from '../adapter/sessionView.js';
import type { BookmarkView } from '../adapter/types.js';
import { toStory } from './index.js';
import type { StoryBookmark, StoryPost } from './index.js';

type Raw = RawPollState['records'][number];
type Ref = { span: [number, number]; commit?: string; bookmark?: string; saved?: string };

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

const NOTE_IDS = ['a', 'b', 'c', 'd'];
const AUTHORS = [{ kind: 'human' }, { kind: 'human', by: 'Ada' }, { kind: 'agent', model: 'm-1' }, { kind: 'agent' }, { kind: 'humanEdited', by: 'Bo', model: 'm-2' }];

interface Case {
  readonly raw: RawPollState;
  readonly main: readonly string[];
  readonly side: ReadonlySet<string>;
  /** The bookmarks the session still holds. */
  readonly held: readonly BookmarkView[];
}

function makeCase(seed: number): Case {
  const r = mulberry32(seed);
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  const records: Raw[] = [];
  const main: string[] = [];
  const side: string[] = [];
  const held: BookmarkView[] = [];
  const named: { id: string; at: string }[] = []; // every bookmark ever named, held or let go
  const namingActs: string[] = []; // the commits that named them
  let bookmarkNo = 0;
  const raw = (id: string, parent: string | null, viewId: string, field: string, value: unknown): Raw =>
    ({ id, parent, viewId, kind: 'point', field, value, cause: { requestedBy: 'user', intent: `act ${id}` } }) as Raw;
  const refOf = (): Ref => {
    const span: [number, number] = [0, 1];
    const choice = Math.floor(r() * 8);
    if (choice === 0 && main.length > 0) return { span, commit: pick(main) };
    if (choice === 1 && side.length > 0) return { span, commit: pick(side) };
    if (choice === 2) return { span, commit: 'zz' };
    if (choice === 3 && named.length > 0) return { span, bookmark: pick(named).id };
    if (choice === 4) return { span, bookmark: 'gone' };
    if (choice === 5) return { span, saved: 'p1' };
    if (choice === 6) return { span, saved: 'p9' };
    if (choice === 7 && namingActs.length > 0 && r() < 0.5) return { span, commit: pick(namingActs) }; // the act of naming a bookmark
    return { span, commit: main.length > 0 ? main[main.length - 1]! : 'zz' };
  };
  const length = 3 + Math.floor(r() * 22);
  // the side path forks off the first main commit, so its commits can be cited from early on
  for (let i = 0; i < length; i++) {
    const id = `m${i}`;
    const parent = i === 0 ? null : `m${i - 1}`;
    const roll = r();
    if (i > 0 && roll < 0.15) {
      // sometimes a second bookmark names the moment the last one named
      const target = named.length > 0 && r() < 0.2 ? named[named.length - 1]!.at : r() < 0.75 || side.length === 0 ? pick(main) : pick(side);
      const bookmark = `bk${bookmarkNo}`;
      records.push(raw(id, parent, `bookmark:${bookmarkNo}`, '__bookmark__', bookmark));
      named.push({ id: bookmark, at: target });
      namingActs.push(id);
      if (r() < 0.8) held.push({ id: bookmark, label: bookmark, commitId: id, at: target, ts: i, by: 'user', madeAt: '2026-01-01T00:00:00.000Z' });
      bookmarkNo += 1;
    } else if (roll < 0.5) {
      const refs = Array.from({ length: Math.floor(r() * 4) }, refOf);
      records.push(raw(id, parent, `prose:note:${pick(NOTE_IDS)}`, r() < 0.7 ? 'caption' : 'title', { text: `words ${id}`, author: pick(AUTHORS), ...(refs.length > 0 ? { refs } : {}) }));
    } else if (roll < 0.6) {
      records.push(raw(id, parent, `prose:note:${pick(NOTE_IDS)}`, r() < 0.7 ? 'caption' : 'title', null));
    } else {
      records.push(raw(id, parent, 'bar', 'category', `v${i}`));
    }
    main.push(id);
    if (i === 0 || r() < 0.3) {
      const sid = `s${side.length}`;
      records.push(raw(sid, side.length === 0 ? 'm0' : `s${side.length - 1}`, 'bar', 'category', 'side'));
      side.push(sid);
    }
  }
  const tip = main[main.length - 1]!;
  return {
    raw: {
      defaultTable: 'data',
      records,
      bookmarks: held,
      saved: [{ id: 'p1', name: 'coastal', conditions: [], by: 'user', at: '2026-09-01T00:00:00Z' }],
      head: tip,
      paths: { current: 'main', detachedAt: null, list: [{ name: 'main', tip, steps: main.length, lastTs: main.length, active: true }] },
    },
    main,
    side: new Set(side),
    held,
  };
}

// ── the oracle, written apart ──────────────────────────────────────────────────

interface Expected {
  readonly id: string;
  /** The beat that tells it. */
  readonly beat: BeatId;
  readonly refs: readonly Ref[];
}

/** Which beat tells a position: the held bookmark (first by when it was named) whose position it is, else the notes' own. */
type BeatId = { readonly bookmarkCommit: string } | { readonly notesAt: string };

function oracle(c: Case): { readonly notes: readonly Expected[]; readonly landingOf: (ref: Ref) => { readonly section: BeatId | null } | { readonly reason: string } } {
  const index = new Map(c.main.map((id, i) => [id, i]));
  const byId = new Map(c.raw.records.map((x) => [x.id, x]));
  // the notes, slot by slot, walking the main path once; a slot taken away is a write too
  const slots = new Map<string, Map<string, { at: number; refs: readonly Ref[] }>>();
  const lastWrite = new Map<string, number>();
  const firstSeen: string[] = [];
  c.main.forEach((id, i) => {
    const x = byId.get(id)!;
    if (!x.viewId.startsWith('prose:note:')) return;
    const note = x.viewId.slice('prose:note:'.length);
    if (!firstSeen.includes(note)) firstSeen.push(note);
    const mine = slots.get(note) ?? new Map();
    if (x.value === null) mine.delete(x.field);
    else mine.set(x.field, { at: i, refs: ((x.value as { refs?: Ref[] }).refs ?? []) });
    slots.set(note, mine);
    lastWrite.set(note, i);
  });
  const heldOnMain = c.held.filter((b) => index.has(b.at as string)).sort((a, b) => index.get(a.at as string)! - index.get(b.at as string)! || a.ts - b.ts);
  const beatAt = (p: number): BeatId => {
    const bookmark = heldOnMain.find((b) => index.get(b.at as string) === p);
    return bookmark !== undefined ? { bookmarkCommit: bookmark.commitId as string } : { notesAt: c.main[p]! };
  };
  // a place on the spine, ordered by its position, then by the bookmark's order among those held on the main path
  type Place = { readonly p: number; readonly order: number; readonly beat: BeatId };
  const ofHeld = (b: BookmarkView): Place => ({ p: index.get(b.at as string)!, order: heldOnMain.indexOf(b), beat: { bookmarkCommit: b.commitId as string } });
  const atPosition = (p: number): Place => {
    const first = heldOnMain.find((b) => index.get(b.at as string) === p);
    return first !== undefined ? ofHeld(first) : { p, order: -1, beat: { notesAt: c.main[p]! } };
  };
  // where ONE ref points: a held bookmark on the main path it names, or whose naming act it cites, is that bookmark's
  // beat; any other commit on the main path is its position; anything else points nowhere on this path
  const pointsAt = (ref: Ref): Place | undefined => {
    if (ref.bookmark !== undefined) {
      const b = heldOnMain.find((x) => x.id === ref.bookmark);
      return b === undefined ? undefined : ofHeld(b);
    }
    if (ref.commit === undefined) return undefined;
    const namedBy = heldOnMain.find((x) => x.commitId === ref.commit);
    if (namedBy !== undefined) return ofHeld(namedBy);
    const p = index.get(ref.commit);
    return p === undefined ? undefined : atPosition(p);
  };
  const notes: Expected[] = [];
  for (const id of firstSeen) {
    const mine = slots.get(id)!;
    if (mine.size === 0) continue;
    const refs = [...mine.values()].flatMap((s) => s.refs);
    const places = refs.flatMap((ref) => pointsAt(ref) ?? []).sort((a, b) => b.p - a.p || b.order - a.order);
    notes.push({ id, beat: (places[0] ?? atPosition(lastWrite.get(id)!)).beat, refs });
  }
  const ownBeats = notes.flatMap((n) => ('notesAt' in n.beat ? [index.get(n.beat.notesAt)!] : []));
  const beats = [...new Set([...heldOnMain.map((b) => index.get(b.at as string)!), ...ownBeats])].sort((a, b) => a - b);
  const landingOf = (ref: Ref): { readonly section: BeatId | null } | { readonly reason: string } => {
    if (ref.saved !== undefined) return ref.saved === 'p1' ? { section: null } : { reason: 'not-held' };
    if (ref.bookmark !== undefined) {
      const b = c.held.find((x) => x.id === ref.bookmark);
      if (b === undefined) return { reason: 'not-held' };
      return index.has(b.at as string) ? { section: { bookmarkCommit: b.commitId as string } } : { reason: 'off-path' };
    }
    const p = index.get(ref.commit!);
    if (p === undefined) return { reason: c.side.has(ref.commit!) ? 'off-path' : 'not-held' };
    // the act of naming a held bookmark on this path lands on that bookmark; any other commit on the beat whose stretch holds it
    const naming = heldOnMain.find((b) => b.commitId === ref.commit);
    if (naming !== undefined) return { section: { bookmarkCommit: naming.commitId as string } };
    // a write of a note still standing (a slot taken away too) lands where the note is told
    const written = notes.find((n) => byId.get(ref.commit!)!.viewId === `prose:note:${n.id}`);
    if (written !== undefined) return { section: written.beat };
    const told = beats.find((b) => b >= p);
    return told === undefined ? { reason: 'untold' } : { section: beatAt(told) };
  };
  return { notes, landingOf };
}

function sectionOf(post: StoryPost, beat: BeatId): StoryBookmark {
  const found = post.bookmarks.find((b) => ('bookmarkCommit' in beat ? b.kind === undefined && b.commitId === beat.bookmarkCommit : b.kind === 'notes' && b.at === beat.notesAt));
  expect(found, JSON.stringify(beat)).toBeDefined();
  return found!;
}

describe('toStory — where each note is told, against an oracle written apart', () => {
  for (let seed = 1; seed <= 300; seed++) {
    it(`seed ${seed}`, () => {
      const c = makeCase(seed);
      const post = toStory(mapPollState(c.raw));
      const { notes, landingOf } = oracle(c);
      // every note standing at the tip is told exactly once, and nothing else is
      const told = post.bookmarks.flatMap((b) => (b.notes ?? []).map((n) => n.id));
      expect([...told].sort()).toEqual(notes.map((n) => n.id).sort());
      expect(post.meta.noteCount).toBe(notes.length > 0 ? notes.length : undefined);
      for (const n of notes) {
        const beat = sectionOf(post, n.beat);
        expect(beat.notes!.map((x) => x.id), `note ${n.id}`).toContain(n.id);
        const storyNote = beat.notes!.find((x) => x.id === n.id)!;
        // every ref lands where the oracle says, or is dropped with its reason
        const landed = [...(storyNote.refs ?? []), ...(storyNote.dropped ?? [])];
        expect(landed).toHaveLength(n.refs.length);
        for (const ref of n.refs) {
          const want = landingOf(ref);
          const got = landed.find((x) => x.commit === ref.commit && x.bookmark === ref.bookmark && x.saved === ref.saved)!;
          if ('reason' in want) expect((got as { reason?: string }).reason, JSON.stringify(ref)).toBe(want.reason);
          else if (want.section === null) expect(got).not.toHaveProperty('at');
          else expect((got as { at?: { section: string } }).at?.section, JSON.stringify(ref)).toBe(sectionOf(post, want.section).key);
        }
      }
      // inside a beat, the notes keep the order the lineage first wrote them in
      const order = notes.map((n) => n.id);
      for (const b of post.bookmarks) if (b.notes !== undefined) expect(b.notes.map((n) => n.id)).toEqual(order.filter((id) => b.notes!.some((n) => n.id === id)));
      // a notes' beat exists only to tell notes, and the beats run root → tip
      for (const b of post.bookmarks) if (b.kind === 'notes') expect(b.notes!.length).toBeGreaterThan(0);
      const positions = post.bookmarks.map((b) => c.main.indexOf(b.at));
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
      expect(post.sections.map((s) => s.key)).toEqual(post.bookmarks.map((b) => b.key));
    });
  }
});
