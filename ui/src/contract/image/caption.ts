/**
 * THE PICTURE'S PROVENANCE, in words: which bytes this panel draws — or tried
 * to draw and could not — and whether the dashboard has moved on from them
 * since.
 *
 * The version line uses the Sources tab's words for a source (`version … · read
 * …`), and the moved line uses the commit log's (`the data has moved since: …
 * was …, now …`), judged by the same rule (`compareSourceVersions`); a 3.x
 * stamp is said in the commit log's own sentence (`notJudgedWords`, its one
 * owner). A version the host cannot report proves nothing, so nothing is said
 * about it. The resource's name is the caller's, printed with the one quote.
 *
 * The version line is written for a reader, and loses nothing: a content hash
 * is shown by its first 8 hex digits (`resource-sha256:4faf1a2b…`, abbreviated
 * as Git abbreviates a commit) and kept whole beside it, and the read time is
 * shown in the reader's locale, to the minute, with its zone, and kept as
 * given (HTML's `<time datetime>`). So the line comes back as PIECES the panel
 * draws: words, the version, the read time.
 */
import { quote } from 'vizfootprint/def';
import { compareSourceVersions } from 'vizfootprint/source';
import { notJudgedWords } from '../../panels/reasonWords.js';
import type { RenderResource } from '../types.js';

/** One piece of the version line: words, the version (shown short, kept whole), or the read time (shown in the reader's words, kept as given). */
export type ProvenancePiece =
  | { readonly text: string }
  | { readonly version: string; readonly full: string }
  | { readonly time: string; readonly datetime: string };

/** A version ending in a run of 16 or more hex digits (a content hash) is shown by the first 8 of them, with `…` for the rest; any other version is shown whole. */
export function shortVersion(version: string): string {
  const hash = /^(.*?)([0-9a-f]{16,})$/i.exec(version);
  return hash === null ? version : `${hash[1]!}${hash[2]!.slice(0, 8)}…`;
}

/** The read time's words: the reader's locale, to the minute, with the zone it is said in. `locales` and `timeZone` are for a caller that must fix them (a test); absent, the reader's own. */
export function readerDates(locales?: string | readonly string[], timeZone?: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(locales as string | string[] | undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short', ...(timeZone === undefined ? {} : { timeZone }) });
}

/** An instant written in ISO 8601 with its zone (`2026-12-06T16:51:10.646Z`, `…+05:30`): the only read time said in other words, since anything else names no one instant. */
const ISO_INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-](\d{2}):(\d{2}))$/;

/**
 * The instant an ISO 8601 text with its zone names, or `undefined` when it names none. Every field must
 * be a real one (a 30 February or a 24:00 names no instant), because `Date.parse` would roll it over to
 * another day, and the words would then name a day the text does not.
 */
function isoInstant(text: string): number | undefined {
  const m = ISO_INSTANT.exec(text);
  if (m === null) return undefined;
  const [y, mo, d, h, mi, s = 0, zh = 0, zm = 0] = m.slice(1).map((part) => (part === undefined ? undefined : Number(part))) as number[];
  const day = new Date(0);
  day.setUTCFullYear(y!, mo! - 1, d!);
  day.setUTCHours(h!, mi!, s);
  const real = day.getUTCFullYear() === y && day.getUTCMonth() === mo! - 1 && day.getUTCDate() === d && day.getUTCHours() === h && day.getUTCMinutes() === mi && day.getUTCSeconds() === s;
  return real && zh <= 23 && zm <= 59 ? Date.parse(text) : undefined;
}

/** The read time as a piece: in the reader's words when it is an ISO instant, as given otherwise (never guessed). */
function readPiece(retrievedAt: string, dates: Intl.DateTimeFormat): ProvenancePiece {
  const at = isoInstant(retrievedAt);
  return at === undefined ? { text: retrievedAt } : { time: dates.format(at), datetime: retrievedAt };
}

/**
 * Which bytes the panel holds: the resource's name, the version the carrier
 * vouched for, and when it was read. `drawn: false` when they are not on the
 * screen — refused, or not decoded — so the line never reads as a picture's
 * credit for a picture nobody sees; the reason is the panel's own sentence,
 * above the caption. `dates` writes the read time (`readerDates()`, the
 * reader's locale, by default).
 */
export function provenanceWords(name: string, resource: RenderResource, drawn: boolean, dates: Intl.DateTimeFormat = readerDates()): readonly ProvenancePiece[] {
  const version: ProvenancePiece = { version: shortVersion(resource.version), full: resource.version };
  const read = readPiece(resource.retrievedAt, dates);
  return drawn
    ? [{ text: `resource ${quote(name)} · version ` }, version, { text: ' · read ' }, read]
    : [{ text: `resource ${quote(name)} · version ` }, version, { text: ' could not be drawn · read ' }, read, { text: ' — the reason is said above' }];
}

/** What the panel says when the version the dashboard holds now is not the one it holds; `undefined` when it is, or when nobody said. */
export function movedWords(name: string, held: string, now: string | undefined): string | undefined {
  if (now === undefined) return undefined;
  const verdict = compareSourceVersions(held, now);
  if (verdict === 'not-judged') return notJudgedWords('Resource', name);
  return verdict === 'different' ? `the resource has moved since: ${quote(name)} was ${held}, now ${now} — remount this view to draw it` : undefined;
}
