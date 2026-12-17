import type { BookmarkView, ProseRefView } from '../../adapter/types.js';
import type { LineageNote } from '../../adapter/notebook.js';
import { bookmarkTarget, bookmarkByRef } from '../../history/presentBookmark.js';
import { authorOf } from './spine.js';
import { noteAuthorName, type NoteAuthor } from '../../notes/byline.js';

/** One moment on the spine that the story tells: a bookmark's (with the notes that joined it), or the notes' own. */
interface Beat {
  /** Its position on the lineage (root = 0). */
  readonly at: number;
  readonly bookmark?: BookmarkView;
  readonly notes: LineageNote[];
}

/**
 * THE BEATS, in lineage order. Every bookmark is a beat, as before. A note is
 * told where its links point, at the LAST of them on the lineage, because by
 * then the record holds everything its words rest on:
 *  - a cited bookmark told here is that bookmark's beat;
 *  - a cited commit that is the ACT of naming a bookmark told here belongs to
 *    that bookmark's beat, as its link does (`spot`);
 *  - any other cited commit on the lineage is its moment: the first bookmark's
 *    beat at that moment, else the notes' own beat there.
 * The last is the latest by position on the lineage, and at one position by the
 * order of the bookmarks there. A note that cites no moment on this lineage (no
 * ref, refs off it, or only saved selections, which stand at no moment) is told
 * at the moment it was last written. The notes at a moment no bookmark names
 * make one beat of their own.
 */
export function beatsOf(bookmarks: readonly BookmarkView[], notes: readonly LineageNote[], position: ReadonlyMap<string, number>, held: readonly BookmarkView[]): readonly Beat[] {
  const beats: Beat[] = bookmarks.map((bookmark) => ({ at: position.get(bookmarkTarget(bookmark) as string)!, bookmark, notes: [] }));
  const ofBookmark = new Map(beats.map((beat) => [beat.bookmark!, beat] as const));
  const naming = new Map(beats.flatMap((beat) => (beat.bookmark!.commitId === null ? [] : [[beat.bookmark!.commitId, beat] as const])));
  /** Where a position is told: the first bookmark's beat there, else (undefined) a notes' own beat. */
  const at = (p: number): Beat | number => beats.find((b) => b.bookmark !== undefined && b.at === p) ?? p;
  /** A place's order: its position, then the bookmark's order there (a notes' own beat is alone at its position). */
  const rank = (place: Beat | number): readonly [number, number] => (typeof place === 'number' ? [place, -1] : [place.at, beats.indexOf(place)]);
  const later = (a: Beat | number, b: Beat | number): boolean => rank(a)[0] > rank(b)[0] || (rank(a)[0] === rank(b)[0] && rank(a)[1] > rank(b)[1]);
  for (const note of notes) {
    let place: Beat | number | undefined;
    for (const words of note.words) {
      for (const ref of words.refs ?? []) {
        const cited = placeOf(ref, { position, held, ofBookmark, naming, at });
        if (cited !== undefined && (place === undefined || later(cited, place))) place = cited;
      }
    }
    place ??= at(position.get(note.at)!);
    let beat = typeof place === 'number' ? beats.find((b) => b.bookmark === undefined && b.at === place) : place;
    if (beat === undefined) {
      beat = { at: place as number, notes: [] };
      beats.push(beat);
    }
    beat.notes.push(note);
  }
  return beats.sort((a, b) => a.at - b.at); // stable: bookmarks at one position keep their order, ahead of the notes' own beats
}

interface Places {
  readonly position: ReadonlyMap<string, number>;
  readonly held: readonly BookmarkView[];
  readonly ofBookmark: ReadonlyMap<BookmarkView, Beat>;
  readonly naming: ReadonlyMap<string, Beat>;
  readonly at: (p: number) => Beat | number;
}

/** Where ONE ref points on the spine: a bookmark's beat, a position, or nowhere on this lineage. */
function placeOf(ref: ProseRefView, places: Places): Beat | number | undefined {
  if (ref.commit !== undefined) {
    const named = places.naming.get(ref.commit); // the act of naming a bookmark belongs to that bookmark's beat
    if (named !== undefined) return named;
    const p = places.position.get(ref.commit);
    return p === undefined ? undefined : places.at(p);
  }
  if (ref.bookmark === undefined) return undefined; // a saved picture stands at no moment
  const found = bookmarkByRef(places.held, ref.bookmark); // the ONE ref→record lookup, as `land` uses
  return found === undefined ? undefined : places.ofBookmark.get(found);
}

/**
 * A notes' beat's heading: their titles; when none has one, who wrote them, from
 * the record's author (`A note by Sam`, `Notes by Sam and the analyst (model m-7)`).
 */
export function notesHeading(notes: readonly LineageNote[]): string {
  const titles = notes.flatMap((n) => n.words.filter((w) => w.slot === 'title').map((w) => w.text));
  if (titles.length > 0) return titles.join(' · ');
  const authors = notes.map(authorOf);
  if (authors.length === 1) return `A note by ${noteAuthorName(authors[0]!)}`;
  // a person who gave no name is not known to be one person, nor two: several such notes are counted by nobody
  const nameless = (a: NoteAuthor): boolean => a.kind === 'human' && a.by === undefined;
  const unnamed = authors.filter(nameless).length > 1;
  const names = [...new Set(authors.filter((a) => !(unnamed && nameless(a))).map(noteAuthorName))];
  if (names.length === 0) return 'Notes whose authors gave no name';
  const by = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}`;
  return unnamed ? `Notes by ${by}, and others whose authors gave no name` : `Notes by ${by}`;
}
